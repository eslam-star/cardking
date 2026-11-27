const GAME_CONFIG = {
  firebaseConfig: {
    apiKey: "AIzaSyAI0C3dHxtipQHy5LGUwBEB8Yswp8lbHCQ",
       authDomain: "cardking1." + "firebaseapp.com",
    databaseURL: "https://" + "cardking1-default-rtdb." + "firebaseio.com",
    projectId: "cardking1",
    storageBucket: "cardking1.firebasestorage.app",
    messagingSenderId: "908947166230",
    appId: "1:908947166230:web:9e8c5f914ef543016ad137"
  },
  TOTAL_ROUNDS: 5,
  NIGHT_DURATION_SECONDS: 60,
  CARDS: {
    king:     { name: "King",     icon: "👑", hp: 120, dmg: 20 },
    minister: { name: "Minister", icon: "🛡️", hp: 100, dmg: 25 },
    spy:      { name: "Spy",      icon: "🕵️", hp: 60,  dmg: 15 },
    soldier:  { name: "Soldier",  icon: "⚔️", hp: 80,  dmg: 30 },
    knight:   { name: "Knight",   icon: "🐴", hp: 80,  dmg: 30 },
    bishop:   { name: "Bishop",   icon: "🐘", hp: 80,  dmg: 30 }
  }
};

firebase.initializeApp(GAME_CONFIG.firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

let soundEnabled = true;
function playTone(freq, type, duration) {
  if (!soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (duration || 0.15));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (duration || 0.15));
  } catch (e) {}
}

document.getElementById("soundToggle").onclick = function() {
  soundEnabled = !soundEnabled;
  this.textContent = soundEnabled ? "🔊" : "🔇";
};

let currentUser = null;
let roomCode = null;
let myRole = null;
let oppRole = null;
let metaData = null;
let publicData = null;
let myPrivateCards = null;
let spyReveals = {};
let selectedSlot = null;
let spyMode = false;
let isProcessingAction = false;
let nightTimerInterval = null;

function showScreen(name) {
  ["home", "lobby", "game", "gameover"].forEach(s => {
    document.getElementById("screen-" + s).classList.remove("active");
  });
  document.getElementById("screen-" + name).classList.add("active");
}

auth.signInAnonymously().catch(err => {
  document.getElementById("homeError").textContent = "خطأ اتصال: " + err.message;
});

auth.onAuthStateChanged(user => {
  if (user) {
    currentUser = user;
    document.getElementById("homeError").textContent = "";
  }
});

function generateDeck() {
  const combatPool = ["soldier", "knight", "bishop"];
  const deck = ["king", "minister", "spy"];
  for (let i = 0; i < 5; i++) {
    deck.push(combatPool[Math.floor(Math.random() * combatPool.length)]);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.map((type, idx) => ({
    slot: idx,
    type: type,
    hp: GAME_CONFIG.CARDS[type].hp,
    maxHp: GAME_CONFIG.CARDS[type].hp,
    dmg: GAME_CONFIG.CARDS[type].dmg,
    alive: true,
    isTransformedKing: false
  }));
}
document.getElementById("btnCreateRoom").onclick = async function() {
  const errEl = document.getElementById("homeError");
  if (!currentUser) {
    errEl.textContent = "جاري الاتصال بالخادم، انتظر ثانية واضغط مرة أخرى...";
    try {
      const res = await auth.signInAnonymously();
      currentUser = res.user;
    } catch (e) {
      errEl.textContent = "فشل الاتصال: " + e.message;
      return;
    }
  }
  try {
    errEl.textContent = "جاري إنشاء الغرفة...";
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    roomCode = code;
    myRole = "p1";
    oppRole = "p2";

    const p1Deck = generateDeck();
    const initialPublicSlots = p1Deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, revealedType: null }));

    await db.ref("rooms/" + code).set({
      meta: { p1: currentUser.uid, p2: null, status: "lobby", p1Connected: true, p2Connected: false },
      public: {
        phase: "night",
        round: 1,
        turn: Math.random() < 0.5 ? "p1" : "p2",
        nightEndTime: 0,
        p1Ready: false,
        p2Ready: false,
        p1AttacksLeft: GAME_CONFIG.TOTAL_ROUNDS,
        p2AttacksLeft: GAME_CONFIG.TOTAL_ROUNDS,
        p1SpyUsed: false,
        p2SpyUsed: false,
        p1Slots: initialPublicSlots,
        p2Slots: null,
        winner: null,
        winReason: ""
      },
      private: { p1: p1Deck }
    });

    errEl.textContent = "";
    setupPresence();
    listenToRoom();
    showScreen("lobby");
  } catch (err) {
    errEl.textContent = "خطأ في قاعدة البيانات: " + err.message;
  }
};

document.getElementById("btnJoinRoom").onclick = async function() {
  const errEl = document.getElementById("homeError");
  if (!currentUser) {
    errEl.textContent = "جاري الاتصال بالخادم...";
    return;
  }
  const code = document.getElementById("inputRoomCode").value.trim();
  errEl.textContent = "";

  if (!/^\d{6}$/.test(code)) {
    errEl.textContent = "أدخل كود صحيح مكون من 6 أرقام.";
    return;
  }

  try {
    const metaSnap = await db.ref("rooms/" + code + "/meta").get();
    if (!metaSnap.exists()) {
      errEl.textContent = "الغرفة غير موجودة!";
      return;
    }

    const meta = metaSnap.val();
    if (meta.p1 === currentUser.uid) {
      roomCode = code; myRole = "p1"; oppRole = "p2";
    } else if (!meta.p2 || meta.p2 === currentUser.uid) {
      roomCode = code; myRole = "p2"; oppRole = "p1";
      if (!meta.p2) {
        const p2Deck = generateDeck();
        const p2PublicSlots = p2Deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, revealedType: null }));
        await db.ref("rooms/" + code + "/meta").update({ p2: currentUser.uid, p2Connected: true });
        await db.ref("rooms/" + code + "/private/p2").set(p2Deck);
        await db.ref("rooms/" + code + "/public").update({ p2Slots: p2PublicSlots });
      }
    } else {
      errEl.textContent = "الغرفة ممتلئة.";
      return;
    }

    setupPresence();
    listenToRoom();
    showScreen("lobby");
  } catch (err) {
    errEl.textContent = "خطأ في الانضمام: " + err.message;
  }
};

function setupPresence() {
  const connRef = db.ref("rooms/" + roomCode + "/meta/" + myRole + "Connected");
  db.ref(".info/connected").on("value", snap => {
    if (snap.val() === true) {
      connRef.set(true);
      connRef.onDisconnect().set(false);
    }
  });
}

document.getElementById("btnCopyCode").onclick = function() {
  navigator.clipboard.writeText(roomCode);
  this.textContent = "تم النسخ";
  setTimeout(() => this.textContent = "نسخ", 1500);
};

document.getElementById("btnStartMatch").onclick = async function() {
  if (myRole !== "p1") return;
  await db.ref("rooms/" + roomCode + "/meta").update({ status: "playing" });
  await db.ref("rooms/" + roomCode + "/public").update({
    phase: "night",
    round: 1,
    nightEndTime: Date.now() + GAME_CONFIG.NIGHT_DURATION_SECONDS * 1000,
    p1Ready: false,
    p2Ready: false
  });
};

function listenToRoom() {
  db.ref("rooms/" + roomCode + "/meta").on("value", snap => {
    metaData = snap.val();
    if (!metaData) return;
    updateLobbyUI();
    updateConnectionUI();
    if (metaData.status === "playing" && !document.getElementById("screen-game").classList.contains("active")) {
      showScreen("game");
    }
  });

  db.ref("rooms/" + roomCode + "/private/" + myRole).on("value", snap => {
    myPrivateCards = snap.val();
    renderGameBoard();
  });

  db.ref("rooms/" + roomCode + "/spyReveals/" + myRole).on("value", snap => {
    spyReveals = snap.val() || {};
    renderGameBoard();
  });

  db.ref("rooms/" + roomCode + "/public").on("value", snap => {
    publicData = snap.val();
    if (!publicData) return;
    if (publicData.winner) { showGameOver(); return; }
    handlePhaseAndTimer();
    renderGameBoard();
  });
}

function updateLobbyUI() {
  document.getElementById("displayRoomCode").textContent = roomCode;
  document.getElementById("myRoleLabel").textContent = myRole === "p1" ? "اللاعب 1 (المضيف)" : "اللاعب 2";
  const oppConnected = metaData[oppRole + "Connected"];
  const oppBadge = document.getElementById("oppConnBadge");
  if (metaData[oppRole]) {
    oppBadge.textContent = oppConnected ? "متصل" : "منقطع مؤقتاً...";
    oppBadge.className = "badge " + (oppConnected ? "online" : "offline");
  }
  const startBtn = document.getElementById("btnStartMatch");
  if (myRole === "p1") {
    startBtn.style.display = "block";
    startBtn.disabled = !(metaData.p1Connected && metaData.p2Connected);
    document.getElementById("lobbyHint").textContent = startBtn.disabled ? "في انتظار دخول اللاعب الثاني..." : "اللاعبان متصلان! اضغط لبدء المعركة.";
  } else {
    startBtn.style.display = "none";
    document.getElementById("lobbyHint").textContent = "في انتظار بدء المضيف...";
  }
}

function updateConnectionUI() {
  const oppConnected = metaData[oppRole + "Connected"];
  document.getElementById("gameOppStatus").className = "dot " + (oppConnected ? "online" : "offline");
}
function handlePhaseAndTimer() {
  const isNight = publicData.phase === "night";
  document.body.className = isNight ? "night-theme" : "day-theme";
  document.getElementById("phaseBadge").textContent = isNight ? "Night" : "Day";
  document.getElementById("roundCounter").textContent = publicData.round + " / " + GAME_CONFIG.TOTAL_ROUNDS;
  document.getElementById("myAttacksLeft").textContent = publicData[myRole + "AttacksLeft"];

  const nightCtrl = document.getElementById("nightControls");
  const dayCtrl = document.getElementById("dayControls");

  if (isNight) {
    spyMode = false;
    nightCtrl.classList.remove("hidden");
    dayCtrl.classList.add("hidden");
    const amIReady = publicData[myRole + "Ready"];
    const isOppReady = publicData[oppRole + "Ready"];
    document.getElementById("btnReady").disabled = amIReady;
    document.getElementById("oppReadyStatus").textContent = isOppReady ? "الخصم: جاهز" : "الخصم: يرتب...";
    document.getElementById("turnBanner").textContent = "اضغط على بطاقتين لتبديل مكانهما";

    if (amIReady && isOppReady && myRole === "p1") switchToDayPhase();

    clearInterval(nightTimerInterval);
    nightTimerInterval = setInterval(() => {
      const left = Math.max(0, Math.ceil((publicData.nightEndTime - Date.now()) / 1000));
      document.getElementById("timerDisplay").textContent = left + "s";
      if (left <= 0) {
        clearInterval(nightTimerInterval);
        if (myRole === "p1" && publicData.phase === "night") switchToDayPhase();
      }
    }, 500);
  } else {
    clearInterval(nightTimerInterval);
    nightCtrl.classList.add("hidden");
    dayCtrl.classList.remove("hidden");
    const isMyTurn = publicData.turn === myRole;
    document.getElementById("turnBanner").textContent = isMyTurn
      ? (spyMode ? "اختر بطاقة للخصم لكشفها" : "دورك! اختر بطاقتك ثم اختر هدفاً")
      : "دور الخصم... انتظر";

    const mySpyAlive = myPrivateCards && myPrivateCards.some(c => c.type === "spy" && c.alive);
    const spyUsed = publicData[myRole + "SpyUsed"];
    const spyBtn = document.getElementById("btnUseSpy");
    spyBtn.disabled = !isMyTurn || !mySpyAlive || spyUsed;
    spyBtn.textContent = spyUsed ? "تم استخدام الجاسوس" : "🕵️ الجاسوس";
  }
}

async function switchToDayPhase() {
  selectedSlot = null;
  await db.ref("rooms/" + roomCode + "/public").update({ phase: "day", p1Ready: false, p2Ready: false });
  playTone(520, "triangle", 0.25);
}

document.getElementById("btnReady").onclick = async function() {
  selectedSlot = null;
  await db.ref("rooms/" + roomCode + "/public").update({ [myRole + "Ready"]: true });
  playTone(440, "sine", 0.15);
};

document.getElementById("btnUseSpy").onclick = function() {
  if (publicData.turn !== myRole || publicData[myRole + "SpyUsed"]) return;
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

  const oppPublicSlots = publicData[oppRole + "Slots"] || [];
  const isNight = publicData.phase === "night";
  const isMyTurn = publicData.turn === myRole;

  oppPublicSlots.forEach((slotData, idx) => {
    const cardEl = document.createElement("div");
    cardEl.className = "card-slot";
    if (!slotData.alive) cardEl.classList.add("dead");
    const knownType = spyReveals[idx] || slotData.revealedType;

    if (!slotData.alive) {
      cardEl.innerHTML = '<div class="card-icon">💀</div><div class="card-name">Dead</div>';
    } else if (knownType) {
      const info = GAME_CONFIG.CARDS[knownType];
      const hpPct = Math.max(0, (slotData.hp / slotData.maxHp) * 100);
      cardEl.innerHTML = '<div class="card-icon">' + info.icon + '</div><div class="card-name">' + info.name + '</div><div class="hp-bar-bg"><div class="hp-bar-fill" style="width:' + hpPct + '%"></div></div>';
    } else {
      cardEl.classList.add("back");
      cardEl.innerHTML = '<div style="font-size:22px; opacity:0.6;">❓</div>';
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
    const icon = card.isTransformedKing ? "👑" : info.icon;
    const hpPct = Math.max(0, (card.hp / card.maxHp) * 100);

    cardEl.innerHTML = '<div class="card-icon">' + icon + '</div><div class="card-name">' + title + '</div><div class="card-stats">⚔️' + card.dmg + ' | ❤️' + card.hp + '</div><div class="hp-bar-bg"><div class="hp-bar-fill" style="width:' + hpPct + '%"></div></div>';

    cardEl.onclick = () => {
      if (!card.alive || isProcessingAction) return;
      if (isNight) {
        if (publicData[myRole + "Ready"]) return;
        if (selectedSlot === null) { selectedSlot = idx; playTone(300, "sine", 0.08); renderGameBoard(); }
        else if (selectedSlot === idx) { selectedSlot = null; renderGameBoard(); }
        else { swapMyCards(selectedSlot, idx); }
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
  const updatedPublicSlots = updatedDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, revealedType: c.isTransformedKing ? "king" : null }));
  selectedSlot = null;
  await db.ref("rooms/" + roomCode + "/private/" + myRole).set(updatedDeck);
  await db.ref("rooms/" + roomCode + "/public").update({ [myRole + "Slots"]: updatedPublicSlots });
  playTone(420, "triangle", 0.12);
  isProcessingAction = false;
}

async function executeSpyReveal(targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole || publicData[myRole + "SpyUsed"]) return;
  isProcessingAction = true;
  const targetSnap = await db.ref("rooms/" + roomCode + "/private/" + oppRole + "/" + targetIdx).get();
  const targetCard = targetSnap.val();
  if (targetCard && targetCard.alive) {
    await db.ref("rooms/" + roomCode + "/spyReveals/" + myRole).update({ [targetIdx]: targetCard.type });
    await db.ref("rooms/" + roomCode + "/public").update({ [myRole + "SpyUsed"]: true });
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
  if (!attacker || !attacker.alive) { isProcessingAction = false; return; }

  const oppDeckSnap = await db.ref("rooms/" + roomCode + "/private/" + oppRole).get();
  const oppDeck = oppDeckSnap.val();
  const target = oppDeck[targetIdx];
  if (!target || !target.alive) { isProcessingAction = false; return; }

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
        winReason = "تم القضاء على ملك الخصم!";
      }
    }
  }

  const updatedOppPublicSlots = oppDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, revealedType: c.isTransformedKing ? "king" : null }));
  await db.ref("rooms/" + roomCode + "/private/" + oppRole).set(oppDeck);

  await db.ref("rooms/" + roomCode + "/public").transaction(currentPub => {
    if (!currentPub || currentPub.turn !== myRole) return;
    currentPub[oppRole + "Slots"] = updatedOppPublicSlots;
    currentPub[myRole + "AttacksLeft"] -= 1;
    if (winner) { currentPub.winner = winner; currentPub.winReason = winReason; return currentPub; }
    if (currentPub.p1AttacksLeft === 0 && currentPub.p2AttacksLeft === 0) {
      currentPub.winner = "draw"; currentPub.winReason = "انتهت الجولات الخمس بالتعادل!"; return currentPub;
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
  document.getElementById("resultIcon").textContent = publicData.winner === "draw" ? "🤝" : (publicData.winner === myRole ? "🏆" : "💀");
  document.getElementById("resultTitle").textContent = publicData.winner === "draw" ? "تعادل!" : (publicData.winner === myRole ? "لقد فزت!" : "لقد خسرت!");
  document.getElementById("resultReason").textContent = publicData.winReason;
}

document.getElementById("btnRematch").onclick = async function() {
  const newDeck = generateDeck();
  const newPublicSlots = newDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, revealedType: null }));
  await db.ref("rooms/" + roomCode + "/private/" + myRole).set(newDeck);
  await db.ref("rooms/" + roomCode + "/spyReveals/" + myRole).set(null);
  if (myRole === "p1") {
    await db.ref("rooms/" + roomCode + "/public").update({
      phase: "night", round: 1, turn: Math.random() < 0.5 ? "p1" : "p2",
      nightEndTime: Date.now() + GAME_CONFIG.NIGHT_DURATION_SECONDS * 1000,
      p1Ready: false, p2Ready: false, p1AttacksLeft: GAME_CONFIG.TOTAL_ROUNDS, p2AttacksLeft: GAME_CONFIG.TOTAL_ROUNDS,
      p1SpyUsed: false, p2SpyUsed: false, p1Slots: newPublicSlots, winner: null, winReason: ""
    });
  } else {
    await db.ref("rooms/" + roomCode + "/public").update({ p2Slots: newPublicSlots, winner: null, winReason: "" });
  }
  showScreen("game");
};
