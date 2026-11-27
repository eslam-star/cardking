document.getElementById("btnJoinRoom").onclick = async () => {
  if (!currentUser) return;
  const code = document.getElementById("inputRoomCode").value.trim();
  const errEl = document.getElementById("homeError");
  errEl.textContent = "";

  if (!/^\d{6}$/.test(code)) {
    errEl.textContent = "Enter a valid 6-digit room code.";
    return;
  }

  const metaSnap = await get(ref(db, `rooms/${code}/meta`));
  if (!metaSnap.exists()) {
    errEl.textContent = "Room not found!";
    return;
  }

  const meta = metaSnap.val();
  if (meta.p1 === currentUser.uid) {
    roomCode = code;
    myRole = "p1";
    oppRole = "p2";
  } else if (!meta.p2 || meta.p2 === currentUser.uid) {
    roomCode = code;
    myRole = "p2";
    oppRole = "p1";

    if (!meta.p2) {
      const p2Deck = generateDeck();
      const p2PublicSlots = p2Deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, revealedType: null }));
      await update(ref(db, `rooms/${code}/meta`), { p2: currentUser.uid, p2Connected: true });
      await set(ref(db, `rooms/${code}/private/p2`), p2Deck);
      await update(ref(db, `rooms/${code}/public`), { p2Slots: p2PublicSlots });
    }
  } else {
    errEl.textContent = "Room is full.";
    return;
  }

  setupPresence();
  listenToRoom();
  showScreen("lobby");
};

function setupPresence() {
  const connRef = ref(db, `rooms/${roomCode}/meta/${myRole}Connected`);
  const connectedInfoRef = ref(db, ".info/connected");

  onValue(connectedInfoRef, snap => {
    if (snap.val() === true) {
      set(connRef, true);
      onDisconnect(connRef).set(false);
    }
  });
}

document.getElementById("btnCopyCode").onclick = () => {
  navigator.clipboard.writeText(roomCode);
  document.getElementById("btnCopyCode").textContent = "Copied";
  setTimeout(() => document.getElementById("btnCopyCode").textContent = "Copy", 1500);
};

document.getElementById("btnStartMatch").onclick = async () => {
  if (myRole !== "p1") return;
  await update(ref(db, `rooms/${roomCode}/meta`), { status: "playing" });
  await update(ref(db, `rooms/${roomCode}/public`), {
    phase: "night",
    round: 1,
    nightEndTime: Date.now() + GAME_CONFIG.NIGHT_DURATION_SECONDS * 1000,
    p1Ready: false,
    p2Ready: false
  });
};

function listenToRoom() {
  onValue(ref(db, `rooms/${roomCode}/meta`), snap => {
    metaData = snap.val();
    if (!metaData) return;
    updateLobbyUI();
    updateConnectionUI();

    if (metaData.status === "playing" && !screens.game.classList.contains("active")) {
      showScreen("game");
    }
  });

  onValue(ref(db, `rooms/${roomCode}/private/${myRole}`), snap => {
    myPrivateCards = snap.val();
    renderGameBoard();
  });

  onValue(ref(db, `rooms/${roomCode}/spyReveals/${myRole}`), snap => {
    spyReveals = snap.val() || {};
    renderGameBoard();
  });

  onValue(ref(db, `rooms/${roomCode}/public`), snap => {
    publicData = snap.val();
    if (!publicData) return;

    if (publicData.winner) {
      showGameOver();
      return;
    }

    handlePhaseAndTimer();
    renderGameBoard();
  });
}

function updateLobbyUI() {
  document.getElementById("displayRoomCode").textContent = roomCode;
  document.getElementById("myRoleLabel").textContent = myRole === "p1" ? "Player 1 (Host)" : "Player 2";

  const oppConnected = metaData[`${oppRole}Connected`];
  const oppBadge = document.getElementById("oppConnBadge");
  if (metaData[oppRole]) {
    oppBadge.textContent = oppConnected ? "Online" : "Reconnecting...";
    oppBadge.className = "badge " + (oppConnected ? "online" : "offline");
  }

  const startBtn = document.getElementById("btnStartMatch");
  if (myRole === "p1") {
    startBtn.style.display = "block";
    startBtn.disabled = !(metaData.p1Connected && metaData.p2Connected);
    document.getElementById("lobbyHint").textContent = startBtn.disabled
      ? "Waiting for Player 2 to join..."
      : "Both players connected! Start the match.";
  } else {
    startBtn.style.display = "none";
    document.getElementById("lobbyHint").textContent = "Waiting for Host to start...";
  }
}

function updateConnectionUI() {
  const oppConnected = metaData[`${oppRole}Connected`];
  const dot = document.getElementById("gameOppStatus");
  dot.className = "dot " + (oppConnected ? "online" : "offline");
}
function handlePhaseAndTimer() {
  const isNight = publicData.phase === "night";
  document.body.className = isNight ? "night-theme" : "day-theme";
  document.getElementById("phaseBadge").textContent = isNight ? "Night Phase" : "Day Phase";
  document.getElementById("roundCounter").textContent = `Round ${publicData.round} / ${GAME_CONFIG.TOTAL_ROUNDS}`;
  document.getElementById("myAttacksLeft").textContent = publicData[`${myRole}AttacksLeft`];

  const nightCtrl = document.getElementById("nightControls");
  const dayCtrl = document.getElementById("dayControls");

  if (isNight) {
    spyMode = false;
    nightCtrl.classList.remove("hidden");
    dayCtrl.classList.add("hidden");

    const amIReady = publicData[`${myRole}Ready`];
    const isOppReady = publicData[`${oppRole}Ready`];

    document.getElementById("btnReady").disabled = amIReady;
    document.getElementById("oppReadyStatus").textContent = isOppReady ? "Opponent: Ready" : "Opponent: Arranging...";
    document.getElementById("turnBanner").textContent = "Tap two cards to swap positions";

    if (amIReady && isOppReady && myRole === "p1") {
      switchToDayPhase();
    }

    clearInterval(nightTimerInterval);
    nightTimerInterval = setInterval(() => {
      const left = Math.max(0, Math.ceil((publicData.nightEndTime - Date.now()) / 1000));
      document.getElementById("timerDisplay").textContent = `${left}s`;
      if (left <= 0) {
        clearInterval(nightTimerInterval);
        if (myRole === "p1" && publicData.phase === "night") {
          switchToDayPhase();
        }
      }
    }, 500);
  } else {
    clearInterval(nightTimerInterval);
    nightCtrl.classList.add("hidden");
    dayCtrl.classList.remove("hidden");

    const isMyTurn = publicData.turn === myRole;
    document.getElementById("turnBanner").textContent = isMyTurn
      ? (spyMode ? "Select an opponent card to reveal" : "Your Turn! Select your card then target enemy")
      : "Opponent's Turn... Wait";

    const mySpyAlive = myPrivateCards && myPrivateCards.some(c => c.type === "spy" && c.alive);
    const spyUsed = publicData[`${myRole}SpyUsed`];
    const spyBtn = document.getElementById("btnUseSpy");
    spyBtn.disabled = !isMyTurn || !mySpyAlive || spyUsed;
    spyBtn.textContent = spyUsed ? "Spy Used" : "Use Spy";
  }
}

async function switchToDayPhase() {
  selectedSlot = null;
  await update(ref(db, `rooms/${roomCode}/public`), {
    phase: "day",
    p1Ready: false,
    p2Ready: false
  });
  playTone(520, "triangle", 0.25);
}

document.getElementById("btnReady").onclick = async () => {
  selectedSlot = null;
  await update(ref(db, `rooms/${roomCode}/public`), {
    [`${myRole}Ready`]: true
  });
  playTone(440, "sine", 0.15);
};

document.getElementById("btnUseSpy").onclick = () => {
  if (publicData.turn !== myRole || publicData[`${myRole}SpyUsed`]) return;
  spyMode = !spyMode;
  selectedSlot = null;
  handlePhaseAndTimer();
  renderGameBoard();
};

function renderGameBoard() {
  if (!publicData || !myPrivateCards) return;

  const myGrid = document.getElementById("myGrid");
  const oppGrid = document.getElementById("oppGrid");
  myGrid.innerHTML = "";
  oppGrid.innerHTML = "";

  const oppPublicSlots = publicData[`${oppRole}Slots`] || [];
  const isNight = publicData.phase === "night";
  const isMyTurn = publicData.turn === myRole;

  oppPublicSlots.forEach((slotData, idx) => {
    const cardEl = document.createElement("div");
    cardEl.className = "card-slot";
    if (!slotData.alive) cardEl.classList.add("dead");

    const knownType = spyReveals[idx] || slotData.revealedType;

    if (!slotData.alive) {
      cardEl.innerHTML = `<div class="card-icon">X</div><div class="card-name">Dead</div>`;
    } else if (knownType) {
      const info = GAME_CONFIG.CARDS[knownType];
      const hpPct = Math.max(0, (slotData.hp / slotData.maxHp) * 100);
      cardEl.innerHTML = `
        <div class="card-icon">${info.icon}</div>
        <div class="card-name">${info.name}</div>
        <div class="hp-bar-bg"><div class="hp-bar-fill" style="width:${hpPct}%"></div></div>
      `;
    } else {
      cardEl.classList.add("back");
      cardEl.innerHTML = `<div style="font-size:22px; opacity:0.6;">?</div>`;
    }

    if (!isNight && isMyTurn && slotData.alive) {
      if (spyMode) {
        cardEl.classList.add("spy-target");
        cardEl.onclick = () => executeSpyReveal(idx);
      } else if (selectedSlot !== null) {
        cardEl.classList.add("targetable");
        cardEl.onclick = () => executeAttack(selectedSlot, idx);
      }
    }
    oppGrid.appendChild(cardEl);
  });

  myPrivateCards.forEach((card, idx) => {
    const cardEl = document.createElement("div");
    cardEl.className = "card-slot";
    if (!card.alive) cardEl.classList.add("dead");
    if (selectedSlot === idx) cardEl.classList.add("selected");

    const info = GAME_CONFIG.CARDS[card.type];
    const title = card.isTransformedKing ? "King (Minister)" : info.name;
    const hpPct = Math.max(0, (card.hp / card.maxHp) * 100);

    cardEl.innerHTML = `
      <div class="card-icon">${card.isTransformedKing ? "K" : info.icon}</div>
      <div class="card-name">${title}</div>
      <div class="card-stats">ATK:${card.dmg} | HP:${card.hp}</div>
      <div class="hp-bar-bg"><div class="hp-bar-fill" style="width:${hpPct}%"></div></div>
    `;

    cardEl.onclick = () => {
      if (!card.alive || isProcessingAction) return;

      if (isNight) {
        if (publicData[`${myRole}Ready`]) return;
        if (selectedSlot === null) {
          selectedSlot = idx;
          playTone(300, "sine", 0.08);
          renderGameBoard();
        } else if (selectedSlot === idx) {
          selectedSlot = null;
          renderGameBoard();
        } else {
          swapMyCards(selectedSlot, idx);
        }
      } else if (isMyTurn && !spyMode) {
        selectedSlot = (selectedSlot === idx) ? null : idx;
        playTone(350, "sine", 0.08);
        renderGameBoard();
      }
    };
    myGrid.appendChild(cardEl);
  });
}

async function swapMyCards(idx1, idx2) {
  isProcessingAction = true;
  const updatedDeck = [...myPrivateCards];
  [updatedDeck[idx1], updatedDeck[idx2]] = [updatedDeck[idx2], updatedDeck[idx1]];
  updatedDeck.forEach((c, i) => c.slot = i);

  const updatedPublicSlots = updatedDeck.map(c => ({
    hp: c.hp,
    maxHp: c.maxHp,
    alive: c.alive,
    revealedType: c.isTransformedKing ? "king" : null
  }));

  selectedSlot = null;
  await set(ref(db, `rooms/${roomCode}/private/${myRole}`), updatedDeck);
  await update(ref(db, `rooms/${roomCode}/public`), {
    [`${myRole}Slots`]: updatedPublicSlots
  });
  playTone(420, "triangle", 0.12);
  isProcessingAction = false;
}

async function executeSpyReveal(targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole || publicData[`${myRole}SpyUsed`]) return;
  isProcessingAction = true;

  const targetSnap = await get(ref(db, `rooms/${roomCode}/private/${oppRole}/${targetIdx}`));
  const targetCard = targetSnap.val();

  if (targetCard && targetCard.alive) {
    await update(ref(db, `rooms/${roomCode}/spyReveals/${myRole}`), {
      [targetIdx]: targetCard.type
    });
    await update(ref(db, `rooms/${roomCode}/public`), {
      [`${myRole}SpyUsed`]: true
    });
    playTone(650, "sine", 0.3);
  }

  spyMode = false;
  isProcessingAction = false;
  handlePhaseAndTimer();
  renderGameBoard();
}

async function executeAttack(attackerIdx, targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole) return;
  isProcessingAction = true;

  const attacker = myPrivateCards[attackerIdx];
  if (!attacker || !attacker.alive) {
    isProcessingAction = false;
    return;
  }

  const oppDeckSnap = await get(ref(db, `rooms/${roomCode}/private/${oppRole}`));
  const oppDeck = oppDeckSnap.val();
  const target = oppDeck[targetIdx];

  if (!target || !target.alive) {
    isProcessingAction = false;
    return;
  }

  target.hp = Math.max(0, target.hp - attacker.dmg);
  let winner = null;
  let winReason = "";

  if (target.hp === 0) {
    target.alive = false;

    if (target.type === "king" || target.isTransformedKing) {
      const ministerIdx = oppDeck.findIndex(c => c.type === "minister" && c.alive && !c.isTransformedKing);
      if (ministerIdx !== -1 && !target.isTransformedKing) {
        oppDeck[ministerIdx].isTransformedKing = true;
      } else {
        winner = myRole;
        winReason = "Enemy King Defeated!";
      }
    }
  }

  const updatedOppPublicSlots = oppDeck.map(c => ({
    hp: c.hp,
    maxHp: c.maxHp,
    alive: c.alive,
    revealedType: c.isTransformedKing ? "king" : null
  }));

  await set(ref(db, `rooms/${roomCode}/private/${oppRole}`), oppDeck);

  await runTransaction(ref(db, `rooms/${roomCode}/public`), currentPub => {
    if (!currentPub || currentPub.turn !== myRole) return;

    currentPub[`${oppRole}Slots`] = updatedOppPublicSlots;
    currentPub[`${myRole}AttacksLeft`] -= 1;

    if (winner) {
      currentPub.winner = winner;
      currentPub.winReason = winReason;
      return currentPub;
    }

    if (currentPub.p1AttacksLeft === 0 && currentPub.p2AttacksLeft === 0) {
      currentPub.winner = "draw";
      currentPub.winReason = "5 Rounds finished with both Kings alive!";
      return currentPub;
    }

    currentPub.turn = oppRole;
    const totalAttacksDone = (GAME_CONFIG.TOTAL_ROUNDS * 2) - (currentPub.p1AttacksLeft + currentPub.p2AttacksLeft);
    
    if (totalAttacksDone % 2 === 0 && totalAttacksDone < GAME_CONFIG.TOTAL_ROUNDS * 2) {
      currentPub.round += 1;
      currentPub.phase = "night";
      currentPub.nightEndTime = Date.now() + GAME_CONFIG.NIGHT_DURATION_SECONDS * 1000;
      currentPub.p1Ready = false;
      currentPub.p2Ready = false;
    }

    return currentPub;
  });

  selectedSlot = null;
  playTone(180, "sawtooth", 0.25);
  isProcessingAction = false;
}

function showGameOver() {
  clearInterval(nightTimerInterval);
        <div class="card-icon">${info.icon}</div>
        <div class="card-name">${info.name}</div>
        <div class="hp-bar-bg"><div class="hp-bar-fill" style="width:${hpPct}%"></div></div>
      `;
    } else {
      cardEl.classList.add("back");
      cardEl.innerHTML = `<div style="font-size:22px; opacity:0.6;">?</div>`;
    }

    if (!isNight && isMyTurn && slotData.alive) {
      if (spyMode) {
        cardEl.classList.add("spy-target");
        cardEl.onclick = () => executeSpyReveal(idx);
      } else if (selectedSlot !== null) {
        cardEl.classList.add("targetable");
        cardEl.onclick = () => executeAttack(selectedSlot, idx);
      }
    }
    oppGrid.appendChild(cardEl);
  });

  myPrivateCards.forEach((card, idx) => {
    const cardEl = document.createElement("div");
    cardEl.className = "card-slot";
    if (!card.alive) cardEl.classList.add("dead");
    if (selectedSlot === idx) cardEl.classList.add("selected");

    const info = GAME_CONFIG.CARDS[card.type];
    const title = card.isTransformedKing ? "King (Minister)" : info.name;
    const hpPct = Math.max(0, (card.hp / card.maxHp) * 100);

    cardEl.innerHTML = `
      <div class="card-icon">${card.isTransformedKing ? "K" : info.icon}</div>
      <div class="card-name">${title}</div>
      <div class="card-stats">ATK:${card.dmg} | HP:${card.hp}</div>
      <div class="hp-bar-bg"><div class="hp-bar-fill" style="width:${hpPct}%"></div></div>
    `;

    cardEl.onclick = () => {
      if (!card.alive || isProcessingAction) return;

      if (isNight) {
        if (publicData[`${myRole}Ready`]) return;
        if (selectedSlot === null) {
          selectedSlot = idx;
          playTone(300, "sine", 0.08);
          renderGameBoard();
        } else if (selectedSlot === idx) {
          selectedSlot = null;
          renderGameBoard();
        } else {
          swapMyCards(selectedSlot, idx);
        }
      } else if (isMyTurn && !spyMode) {
        selectedSlot = (selectedSlot === idx) ? null : idx;
        playTone(350, "sine", 0.08);
        renderGameBoard();
      }
    };
    myGrid.appendChild(cardEl);
  });
}

async function swapMyCards(idx1, idx2) {
  isProcessingAction = true;
  const updatedDeck = [...myPrivateCards];
  [updatedDeck[idx1], updatedDeck[idx2]] = [updatedDeck[idx2], updatedDeck[idx1]];
  updatedDeck.forEach((c, i) => c.slot = i);

  const updatedPublicSlots = updatedDeck.map(c => ({
    hp: c.hp,
    maxHp: c.maxHp,
    alive: c.alive,
    revealedType: c.isTransformedKing ? "king" : null
  }));

  selectedSlot = null;
  await set(ref(db, `rooms/${roomCode}/private/${myRole}`), updatedDeck);
  await update(ref(db, `rooms/${roomCode}/public`), {
    [`${myRole}Slots`]: updatedPublicSlots
  });
  playTone(420, "triangle", 0.12);
  isProcessingAction = false;
}
async function executeSpyReveal(targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole || publicData[myRole + "SpyUsed"]) return;
  isProcessingAction = true;

  const targetSnap = await get(ref(db, "rooms/" + roomCode + "/private/" + oppRole + "/" + targetIdx));
  const targetCard = targetSnap.val();

  if (targetCard && targetCard.alive) {
    await update(ref(db, "rooms/" + roomCode + "/spyReveals/" + myRole), {
      [targetIdx]: targetCard.type
    });
    await update(ref(db, "rooms/" + roomCode + "/public"), {
      [myRole + "SpyUsed"]: true
    });
    playTone(650, "sine", 0.3);
  }

  spyMode = false;
  isProcessingAction = false;
  handlePhaseAndTimer();
  renderGameBoard();
}

async function executeAttack(attackerIdx, targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole) return;
  isProcessingAction = true;

  const attacker = myPrivateCards[attackerIdx];
  if (!attacker || !attacker.alive) {
    isProcessingAction = false;
    return;
  }

  const oppDeckSnap = await get(ref(db, "rooms/" + roomCode + "/private/" + oppRole));
  const oppDeck = oppDeckSnap.val();
  const target = oppDeck[targetIdx];

  if (!target || !target.alive) {
    isProcessingAction = false;
    return;
  }

  target.hp = Math.max(0, target.hp - attacker.dmg);
  let winner = null;
  let winReason = "";

  if (target.hp === 0) {
    target.alive = false;
    if (target.type === "king" || target.isTransformedKing) {
      const ministerIdx = oppDeck.findIndex(c => c.type === "minister" && c.alive && !c.isTransformedKing);
      if (ministerIdx !== -1 && !target.isTransformedKing) {
        oppDeck[ministerIdx].isTransformedKing = true;
      } else {
        winner = myRole;
        winReason = "Enemy King Defeated!";
      }
    }
  }

  const updatedOppPublicSlots = oppDeck.map(c => ({
    hp: c.hp,
    maxHp: c.maxHp,
    alive: c.alive,
    revealedType: c.isTransformedKing ? "king" : null
  }));

  await set(ref(db, "rooms/" + roomCode + "/private/" + oppRole), oppDeck);

  await runTransaction(ref(db, "rooms/" + roomCode + "/public"), currentPub => {
    if (!currentPub || currentPub.turn !== myRole) return;

    currentPub[oppRole + "Slots"] = updatedOppPublicSlots;
    currentPub[myRole + "AttacksLeft"] -= 1;

    if (winner) {
      currentPub.winner = winner;
      currentPub.winReason = winReason;
      return currentPub;
    }

    if (currentPub.p1AttacksLeft === 0 && currentPub.p2AttacksLeft === 0) {
      currentPub.winner = "draw";
      currentPub.winReason = "5 Rounds finished with both Kings alive!";
      return currentPub;
    }

    currentPub.turn = oppRole;
    const totalAttacksDone = (GAME_CONFIG.TOTAL_ROUNDS * 2) - (currentPub.p1AttacksLeft + currentPub.p2AttacksLeft);
    
    if (totalAttacksDone % 2 === 0 && totalAttacksDone < GAME_CONFIG.TOTAL_ROUNDS * 2) {
      currentPub.round += 1;
      currentPub.phase = "night";
      currentPub.nightEndTime = Date.now() + GAME_CONFIG.NIGHT_DURATION_SECONDS * 1000;
      currentPub.p1Ready = false;
      currentPub.p2Ready = false;
    }
    return currentPub;
  });

  selectedSlot = null;
  playTone(180, "sawtooth", 0.25);
  isProcessingAction = false;
}

function showGameOver() {
  clearInterval(nightTimerInterval);
  showScreen("gameover");
  const iconEl = document.getElementById("resultIcon");
  const titleEl = document.getElementById("resultTitle");
  const reasonEl = document.getElementById("resultReason");

  if (publicData.winner === "draw") {
    iconEl.textContent = "=";
    titleEl.textContent = "Draw!";
  } else if (publicData.winner === myRole) {
    iconEl.textContent = "WIN";
    titleEl.textContent = "You Won!";
  } else {
    iconEl.textContent = "LOSE";
    titleEl.textContent = "You Lost!";
  }
  reasonEl.textContent = publicData.winReason;
}

document.getElementById("btnRematch").onclick = async () => {
  const newDeck = generateDeck();
  const newPublicSlots = newDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, revealedType: null }));

  await set(ref(db, "rooms/" + roomCode + "/private/" + myRole), newDeck);
  await set(ref(db, "rooms/" + roomCode + "/spyReveals/" + myRole), null);

  if (myRole === "p1") {
    await update(ref(db, "rooms/" + roomCode + "/public"), {
      phase: "night",
      round: 1,
      turn: Math.random() < 0.5 ? "p1" : "p2",
      nightEndTime: Date.now() + GAME_CONFIG.NIGHT_DURATION_SECONDS * 1000,
      p1Ready: false,
      p2Ready: false,
      p1AttacksLeft: GAME_CONFIG.TOTAL_ROUNDS,
      p2AttacksLeft: GAME_CONFIG.TOTAL_ROUNDS,
      p1SpyUsed: false,
      p2SpyUsed: false,
      p1Slots: newPublicSlots,
      winner: null,
      winReason: ""
    });
  } else {
    await update(ref(db, "rooms/" + roomCode + "/public"), {
      p2Slots: newPublicSlots,
      winner: null,
      winReason: ""
    });
  }
  showScreen("game");
};
