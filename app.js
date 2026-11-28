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
  ATTACKS_PER_ROUND: 5,
  MAX_NIGHT_MOVES: 4,
  NIGHT_DURATION_SECONDS: 60,
  CARDS: {
    king:     { name: "الملك",   icon: "👑", hp: 500, dmg: 50, range: "all" },
    minister: { name: "الوزير",  icon: "🛡️", hp: 400, dmg: 50,  range: "all" },
    spy:      { name: "الجاسوس", icon: "🕵️", hp: 200, dmg: 50,  range: "all" },
    soldier:  { name: "جندي",    icon: "⚔️", hp: 300, dmg: 100, range: "column" },
    knight:   { name: "حصان",    icon: "🐴", hp: 300, dmg: 100, range: "front" },
    bishop:   { name: "فيل",     icon: "🐘", hp: 300, dmg: 100, range: "all" }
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
let listenersAttached = false;
let previousTurn = null;
let previousPhase = null;

function playMyTurnSound() {
  playTone(587.33, "sine", 0.15);
  setTimeout(() => playTone(880, "sine", 0.25), 140);
}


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
  const deck = new Array("king", "minister", "spy", "bishop", "knight", "knight", "soldier", "soldier");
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
    alive: true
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
    spyReveals = {};

    const p1Deck = generateDeck();
    const initialPublicSlots = p1Deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true }));

    await db.ref("rooms/" + code).set({
      meta: { p1: currentUser.uid, p2: null, status: "lobby", p1Connected: true, p2Connected: false },
      public: {
        phase: "day",
        round: 1,
        turn: Math.random() < 0.5 ? "p1" : "p2",
        nightEndTime: 0,
        p1Ready: false,
        p2Ready: false,
        p1NightMovedSlots: [],
        p2NightMovedSlots: [],
        p1AttacksLeft: GAME_CONFIG.ATTACKS_PER_ROUND,
        p2AttacksLeft: GAME_CONFIG.ATTACKS_PER_ROUND,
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
    spyReveals = {};
    if (meta.p1 === currentUser.uid) {
      roomCode = code; myRole = "p1"; oppRole = "p2";
    } else if (!meta.p2 || meta.p2 === currentUser.uid) {
      roomCode = code; myRole = "p2"; oppRole = "p1";
      if (!meta.p2) {
        const p2Deck = generateDeck();
        const p2PublicSlots = p2Deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true }));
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
    phase: "day",
    round: 1,
    p1AttacksLeft: GAME_CONFIG.ATTACKS_PER_ROUND,
    p2AttacksLeft: GAME_CONFIG.ATTACKS_PER_ROUND,
    p1Ready: false,
    p2Ready: false
  });
};

function listenToRoom() {
  if (listenersAttached) return;
  listenersAttached = true;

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
        if (publicData.phase === "day" && publicData.turn === myRole) {
      if (previousTurn === oppRole || previousPhase === "night") {
        playMyTurnSound();
      }
    }
    previousTurn = publicData.turn;
    previousPhase = publicData.phase;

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
const ENDGAME_MESSAGES = {
  win: new Array(
    "سقط ملك الخصم تحت أقدام جيشك! المجد لعرشك الجديد.",
    "ضربة قاضية أطاحت بتاج العدو! النصر حليفك اليوم.",
    "بذكاء القادة وشجاعة الفرسان، حسمت المعركة وأسقطت الملك!",
    "انهارت دفاعات الخصم وسقط ملكه صريعاً في ساحة القتال!"
  ),
  lose: new Array(
    "لقد سقط ملكك في المعركة! انتهت مملكتك اليوم.",
    "اخترق العدو صفوفك وأطاح بملكك... حظاً أوفر في المعركة القادمة.",
    "تلقى ملكك ضربة قاتلة! خيم الحزن على أرجاء المملكة.",
    "لم تصمد دفاعاتك أمام هجوم الخصم وسقط التاج!"
  ),
  bothKingsDraw: new Array(
    "لقد قضيت على ملك الخصم، لكن التكلفة كانت التضحية بملكك... سيغضب الشعب منك كثيراً!",
    "سقط الملكان في نفس اللحظة! نصرٌ بطعم الهزيمة لن يغفره لك التاريخ.",
    "تبادلتما الضربات القاضية وسقط العرشان معاً! نهاية مأساوية للمملكة.",
    "دمرت ملك العدو، لكن شعبك الآن بلا ملك يقوده... تعادلٌ دامٍ!"
  )
};

function pickRandomMsg(list) {
  return list[Math.floor(Math.random() * list.length)];
}

let mySuddenChoice = null;

function getValidTargetsForCard(attackerIdx, attackerCard) {
  const oppSlots = publicData[oppRole + "Slots"] || new Array();
  const range = GAME_CONFIG.CARDS[attackerCard.type].range;

  if (range === "all") {
    return oppSlots.map((s, i) => (s && s.alive) ? i : -1).filter(i => i !== -1);
  }

  if (range === "front") {
    const frontIndices = new Array(0, 1, 2, 3);
    const backIndices = new Array(4, 5, 6, 7);
    const frontAlive = frontIndices.filter(i => oppSlots[i] && oppSlots[i].alive);
    if (frontAlive.length > 0) return frontAlive;
    return backIndices.filter(i => oppSlots[i] && oppSlots[i].alive);
  }

   if (range === "column") {
    const myCol = attackerIdx % 4;
    const oppCol = 3 - myCol;
    const oppFrontIdx = oppCol;
    const oppBackIdx = oppCol + 4;
    if (oppSlots[oppFrontIdx] && oppSlots[oppFrontIdx].alive) return new Array(oppFrontIdx);
    if (oppSlots[oppBackIdx] && oppSlots[oppBackIdx].alive) return new Array(oppBackIdx);
    return new Array();
  }
  return new Array();
}

function handlePhaseAndTimer() {
  const isNight = publicData.phase === "night";
  const isSudden = publicData.phase === "sudden_death";
  document.body.className = isNight ? "night-theme" : "day-theme";

  const nightCtrl = document.getElementById("nightControls");
  const dayCtrl = document.getElementById("dayControls");

  if (isSudden) {
    clearInterval(nightTimerInterval);
    spyMode = false;
    nightCtrl.classList.add("hidden");
    dayCtrl.classList.remove("hidden");

    document.getElementById("phaseBadge").textContent = "⚡ جولة حاسمة";
    document.getElementById("roundCounter").textContent = "ضربة الموت المفاجئ";
    document.getElementById("myAttacksLeft").textContent = "∞";

    const myLocked = publicData[myRole + "SuddenChoice"] !== undefined && publicData[myRole + "SuddenChoice"] !== null && publicData[myRole + "SuddenChoice"] !== -1;
    const oppLocked = publicData[oppRole + "SuddenChoice"] !== undefined && publicData[oppRole + "SuddenChoice"] !== null && publicData[oppRole + "SuddenChoice"] !== -1;

    const spyBtn = document.getElementById("btnUseSpy");
    spyBtn.disabled = myLocked || mySuddenChoice === null;
    spyBtn.textContent = myLocked ? "⏳ تم التأكيد... بانتظار الخصم" : "⚡ تأكيد الاختيار القاتل";

    const eventNote = publicData.lastEventMsg ? " (" + publicData.lastEventMsg + ")" : "";
    if (myLocked) {
      document.getElementById("turnBanner").textContent = "تم تثبيت هدفك! في انتظار تأكيد الخصم...";
    } else if (oppLocked) {
      document.getElementById("turnBanner").textContent = "⚡ الخصم جاهز! اختر كارتاً للخصم واضغط تأكيد" + eventNote;
    } else {
      document.getElementById("turnBanner").textContent = "⚡ الجولة الحاسمة: اختر كارتاً من الخصم لتدميره فوراً" + eventNote;
    }
    return;
  }

  document.getElementById("phaseBadge").textContent = isNight ? "🌙 الليل" : "☀️ النهار";

  const totalAttacksInRound = GAME_CONFIG.ATTACKS_PER_ROUND * 2;
  const attacksDone = totalAttacksInRound - ((publicData.p1AttacksLeft || 0) + (publicData.p2AttacksLeft || 0));
  const currentAttackNum = isNight ? totalAttacksInRound : Math.min(totalAttacksInRound, attacksDone + 1);

  document.getElementById("roundCounter").textContent =
    "جولة " + publicData.round + "/" + GAME_CONFIG.TOTAL_ROUNDS + " | هجمة " + currentAttackNum + "/" + totalAttacksInRound;
  document.getElementById("myAttacksLeft").textContent = publicData[myRole + "AttacksLeft"];

  if (isNight) {
    spyMode = false;
    nightCtrl.classList.remove("hidden");
    dayCtrl.classList.add("hidden");

    const amIReady = publicData[myRole + "Ready"];
    const isOppReady = publicData[oppRole + "Ready"];
    const movedList = publicData[myRole + "NightMovedSlots"] || new Array();
    const remainingSwaps = Math.max(0, GAME_CONFIG.MAX_NIGHT_MOVES - movedList.length);

    const readyBtn = document.getElementById("btnReady");
    readyBtn.disabled = false;
    readyBtn.textContent = amIReady ? "إلغاء الاستعداد ❌" : "جاهز (Ready) ✓";
    readyBtn.className = amIReady ? "btn secondary" : "btn success";

    document.getElementById("oppReadyStatus").textContent = isOppReady ? "الخصم: جاهز ✓" : "الخصم: يرتب...";
    document.getElementById("turnBanner").textContent = "الليل: يمكنك تبديل " + remainingSwaps + " بطاقات متبقية";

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
    const eventNote = publicData.lastEventMsg ? " (" + publicData.lastEventMsg + ")" : "";
    document.getElementById("turnBanner").textContent = isMyTurn
      ? (spyMode ? "🕵️ اختر ورقة للخصم لكشفها (يستهلك هجمة)" : "⚔️ دورك!" + eventNote)
      : "⏳ دور الخصم... انتظر" + eventNote;

    const mySpyAlive = myPrivateCards && myPrivateCards.some(c => c.type === "spy" && c.alive);
    const spyUsed = publicData[myRole + "SpyUsed"];
    const spyBtn = document.getElementById("btnUseSpy");
    spyBtn.disabled = !isMyTurn || !mySpyAlive || spyUsed || publicData[myRole + "AttacksLeft"] <= 0;
    spyBtn.textContent = spyUsed ? "🕵️ استُخدم الجاسوس" : "🕵️ الجاسوس (مرة بالمباراة)";
  }
}
async function switchToDayPhase() {
  selectedSlot = null;
  await db.ref("rooms/" + roomCode + "/public").update({
    phase: "day",
    p1Ready: false,
    p2Ready: false,
    p1NightMovedSlots: new Array(),
    p2NightMovedSlots: new Array(),
    p1SpiedTarget: -1,
    p2SpiedTarget: -1,
    lastEventMsg: "",
    p1AttacksLeft: GAME_CONFIG.ATTACKS_PER_ROUND,
    p2AttacksLeft: GAME_CONFIG.ATTACKS_PER_ROUND
  });
  playTone(520, "triangle", 0.25);
}

document.getElementById("btnReady").onclick = async function() {
  selectedSlot = null;
  const currentReady = publicData[myRole + "Ready"];
  await db.ref("rooms/" + roomCode + "/public").update({ [myRole + "Ready"]: !currentReady });
  playTone(currentReady ? 300 : 440, "sine", 0.15);
};

document.getElementById("btnUseSpy").onclick = async function() {
  if (publicData.phase === "sudden_death") {
    await confirmSuddenDeathChoice();
    return;
  }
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

  const oppPublicSlots = publicData[oppRole + "Slots"] || new Array();
  const isNight = publicData.phase === "night";
  const isSudden = publicData.phase === "sudden_death";
  const isMyTurn = publicData.turn === myRole;

  let validTargets = new Array();
  if (!isNight && !isSudden && isMyTurn && selectedSlot !== null && !spyMode) {
    validTargets = getValidTargetsForCard(selectedSlot, myPrivateCards[selectedSlot]);
  }

  const myLockedSudden = isSudden && publicData[myRole + "SuddenChoice"] !== undefined && publicData[myRole + "SuddenChoice"] !== null && publicData[myRole + "SuddenChoice"] !== -1;

  const oppDisplayOrder = new Array(7, 6, 5, 4, 3, 2, 1, 0);
  oppDisplayOrder.forEach((idx) => {
    const slotData = oppPublicSlots[idx];
    if (!slotData) return;

    const cardEl = document.createElement("div");
    cardEl.className = "card-slot";
    if (!slotData.alive) cardEl.classList.add("dead");

    const knownType = (!isNight && !isSudden && spyReveals && spyReveals[idx]) ? spyReveals[idx] : null;

    if (!slotData.alive) {
      const deadInfo = (slotData.deadType && GAME_CONFIG.CARDS[slotData.deadType]) ? GAME_CONFIG.CARDS[slotData.deadType] : null;
      if (deadInfo) {
        cardEl.innerHTML = '<div class="card-icon">' + deadInfo.icon + '</div><div class="card-name">' + deadInfo.name + ' (مات)</div>';
      } else {
        cardEl.innerHTML = '<div class="card-icon">💀</div><div class="card-name">مدمرة</div>';
      }
    } else if (knownType && GAME_CONFIG.CARDS[knownType]) {
      const info = GAME_CONFIG.CARDS[knownType];
      const hpPct = Math.max(0, (slotData.hp / slotData.maxHp) * 100);
      cardEl.innerHTML = '<div class="card-icon">' + info.icon + '</div><div class="card-name">' + info.name + '</div><div class="card-stats">❤️' + slotData.hp + '</div><div class="hp-bar-bg"><div class="hp-bar-fill" style="width:' + hpPct + '%"></div></div>';
    } else {
      cardEl.classList.add("back");
      cardEl.innerHTML = "";
    }

    if (slotData.alive) {
      if (isSudden && !myLockedSudden) {
        cardEl.classList.add("targetable");
        if (mySuddenChoice === idx) cardEl.classList.add("selected");
        cardEl.onclick = () => {
          mySuddenChoice = (mySuddenChoice === idx) ? null : idx;
          playTone(350, "sine", 0.08);
          handlePhaseAndTimer();
          renderGameBoard();
        };
      } else if (!isNight && !isSudden && isMyTurn) {
        if (spyMode) {
          cardEl.classList.add("spy-target");
          cardEl.onclick = () => executeSpyReveal(idx);
        } else if (selectedSlot !== null && validTargets.includes(idx)) {
          cardEl.classList.add("targetable");
          cardEl.onclick = () => executeAttack(selectedSlot, idx);
        }
      }
    }
    oppGrid.appendChild(cardEl);
  });

  const oppSpiedMySlot = (!isNight && !isSudden && typeof publicData[oppRole + "SpiedTarget"] === "number") ? publicData[oppRole + "SpiedTarget"] : -1;

  myPrivateCards.forEach((card, idx) => {
    const cardEl = document.createElement("div");
    cardEl.className = "card-slot";
    if (!card.alive) cardEl.classList.add("dead");
    if (!isSudden && selectedSlot === idx) cardEl.classList.add("selected");
    if (oppSpiedMySlot === idx && card.alive) cardEl.classList.add("spied-on-me");

    const info = GAME_CONFIG.CARDS[card.type];
    const hpPct = Math.max(0, (card.hp / card.maxHp) * 100);
    const spyTag = (oppSpiedMySlot === idx && card.alive) ? " 🕵️" : "";

    cardEl.innerHTML = '<div class="card-icon">' + info.icon + '</div><div class="card-name">' + info.name + spyTag + '</div><div class="card-stats">⚔️' + card.dmg + ' | ❤️' + card.hp + '</div><div class="hp-bar-bg"><div class="hp-bar-fill" style="width:' + hpPct + '%"></div></div>';

    cardEl.onclick = () => {
      if (!card.alive || isProcessingAction || isSudden) return;
      if (isNight) {
        if (publicData[myRole + "Ready"]) return;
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
async function confirmSuddenDeathChoice() {
  if (isProcessingAction || mySuddenChoice === null) return;
  isProcessingAction = true;

  const chosenIdx = mySuddenChoice;
  await db.ref("rooms/" + roomCode + "/public").update({
    [myRole + "SuddenChoice"]: chosenIdx
  });
  playTone(500, "triangle", 0.15);

  const pubSnap = await db.ref("rooms/" + roomCode + "/public").get();
  const pub = pubSnap.val();
  const p1Choice = pub.p1SuddenChoice;
  const p2Choice = pub.p2SuddenChoice;

  if (p1Choice !== undefined && p1Choice !== null && p1Choice !== -1 &&
      p2Choice !== undefined && p2Choice !== null && p2Choice !== -1) {
    await resolveSuddenDeathSimultaneous(p1Choice, p2Choice);
  }
  isProcessingAction = false;
}

async function resolveSuddenDeathSimultaneous(p1TargetIdx, p2TargetIdx) {
  const p1Snap = await db.ref("rooms/" + roomCode + "/private/p1").get();
  const p2Snap = await db.ref("rooms/" + roomCode + "/private/p2").get();
  const p1Deck = p1Snap.val();
  const p2Deck = p2Snap.val();

  const p2CardHit = p2Deck[p1TargetIdx];
  const p1CardHit = p1Deck[p2TargetIdx];

  let p2KingKilled = false;
  let p1KingKilled = false;
  let killedNames = new Array();

  if (p2CardHit && p2CardHit.alive) {
    p2CardHit.hp = 0;
    p2CardHit.alive = false;
    killedNames.push(GAME_CONFIG.CARDS[p2CardHit.type].name);
    if (p2CardHit.type === "king") p2KingKilled = true;
  }

  if (p1CardHit && p1CardHit.alive) {
    p1CardHit.hp = 0;
    p1CardHit.alive = false;
    killedNames.push(GAME_CONFIG.CARDS[p1CardHit.type].name);
    if (p1CardHit.type === "king") p1KingKilled = true;
  }

  await db.ref("rooms/" + roomCode + "/private/p1").set(p1Deck);
  await db.ref("rooms/" + roomCode + "/private/p2").set(p2Deck);

  const p1PubSlots = p1Deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
  const p2PubSlots = p2Deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));

  let winner = null;
  let winReason = "";

  if (p1KingKilled && p2KingKilled) {
    winner = "both_kings_draw";
    winReason = pickRandomMsg(ENDGAME_MESSAGES.bothKingsDraw);
  } else if (p2KingKilled) {
    winner = "p1";
    winReason = "";
  } else if (p1KingKilled) {
    winner = "p2";
    winReason = "";
  }

  mySuddenChoice = null;
  await db.ref("rooms/" + roomCode + "/public").update({
    p1Slots: p1PubSlots,
    p2Slots: p2PubSlots,
    p1SuddenChoice: -1,
    p2SuddenChoice: -1,
    lastEventMsg: killedNames.length > 0 ? "سقط: " + killedNames.join(" و ") : "",
    winner: winner,
    winReason: winReason
  });
  playTone(180, "sawtooth", 0.3);
}

async function swapMyCards(idx1, idx2) {
  const movedList = publicData[myRole + "NightMovedSlots"] || new Array();
  const newMovedSet = new Set(movedList);
  newMovedSet.add(idx1);
  newMovedSet.add(idx2);

  if (newMovedSet.size > GAME_CONFIG.MAX_NIGHT_MOVES) {
    alert("الحد الأقصى هو تبديل 4 بطاقات فقط في الليلة الواحدة!");
    selectedSlot = null;
    renderGameBoard();
    return;
  }

  isProcessingAction = true;
  const updatedDeck = [...myPrivateCards];
  [updatedDeck[idx1], updatedDeck[idx2]] = [updatedDeck[idx2], updatedDeck[idx1]];
  updatedDeck.forEach((c, i) => c.slot = i);
  const updatedPublicSlots = updatedDeck.map(c => ({
    hp: c.hp,
    maxHp: c.maxHp,
    alive: c.alive,
    deadType: c.alive ? null : c.type
  }));

  selectedSlot = null;
  await db.ref("rooms/" + roomCode + "/private/" + myRole).set(updatedDeck);
  await db.ref("rooms/" + roomCode + "/public").update({
    [myRole + "Slots"]: updatedPublicSlots,
    [myRole + "NightMovedSlots"]: Array.from(newMovedSet)
  });
  playTone(420, "triangle", 0.12);
  isProcessingAction = false;
}

async function executeSpyReveal(targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole || publicData[myRole + "SpyUsed"]) return;
  isProcessingAction = true;

  const targetSnap = await db.ref("rooms/" + roomCode + "/private/" + oppRole + "/" + targetIdx).get();
  const targetCard = targetSnap.val();

  let roundEnded = false;
  if (targetCard && targetCard.alive) {
    await db.ref("rooms/" + roomCode + "/spyReveals/" + myRole).update({ [targetIdx]: targetCard.type });
    await db.ref("rooms/" + roomCode + "/public").transaction(currentPub => {
      if (!currentPub || currentPub.turn !== myRole) return;
      currentPub[myRole + "SpyUsed"] = true;
      currentPub[myRole + "SpiedTarget"] = targetIdx;
      currentPub.lastEventMsg = "تم استخدام الجاسوس!";
      currentPub[myRole + "AttacksLeft"] -= 1;
      if (currentPub.p1AttacksLeft === 0 && currentPub.p2AttacksLeft === 0 && currentPub.round < GAME_CONFIG.TOTAL_ROUNDS) {
        roundEnded = true;
      }
      return advanceTurnOrRound(currentPub);
    });
    playTone(650, "sine", 0.3);
  }

  if (roundEnded) {
    await clearSpyRevealsForNewRound();
    await healKingsAfterRound();
  }

  spyMode = false;
  isProcessingAction = false;
  handlePhaseAndTimer();
  renderGameBoard();
}

async function executeAttack(attackerIdx, targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole) return;
  const attacker = myPrivateCards[attackerIdx];
  if (!attacker || !attacker.alive) return;

  const validTargets = getValidTargetsForCard(attackerIdx, attacker);
  if (!validTargets.includes(targetIdx)) return;

  isProcessingAction = true;
  const oppDeckSnap = await db.ref("rooms/" + roomCode + "/private/" + oppRole).get();
  const oppDeck = oppDeckSnap.val();
  const target = oppDeck[targetIdx];
  if (!target || !target.alive) { isProcessingAction = false; return; }

  target.hp = Math.max(0, target.hp - attacker.dmg);
  let winner = null;
  let eventMsg = "";

  if (target.hp === 0) {
    target.alive = false;
    const killedName = GAME_CONFIG.CARDS[target.type].name;
    eventMsg = "تم تدمير: " + killedName;
    if (target.type === "king") {
      winner = myRole;
    }
  }

  const updatedOppPublicSlots = oppDeck.map(c => ({
    hp: c.hp,
    maxHp: c.maxHp,
    alive: c.alive,
    deadType: c.alive ? null : c.type
  }));
  await db.ref("rooms/" + roomCode + "/private/" + oppRole).set(oppDeck);

  let roundEnded = false;
  await db.ref("rooms/" + roomCode + "/public").transaction(currentPub => {
    if (!currentPub || currentPub.turn !== myRole) return;
    currentPub[oppRole + "Slots"] = updatedOppPublicSlots;
    currentPub[myRole + "AttacksLeft"] -= 1;
    currentPub.lastEventMsg = eventMsg;
    if (winner) {
      currentPub.winner = winner;
      return currentPub;
    }
    if (currentPub.p1AttacksLeft === 0 && currentPub.p2AttacksLeft === 0 && currentPub.round < GAME_CONFIG.TOTAL_ROUNDS) {
      roundEnded = true;
    }
    return advanceTurnOrRound(currentPub);
  });

  if (roundEnded && !winner) {
    await clearSpyRevealsForNewRound();
    await healKingsAfterRound();
  }

  selectedSlot = null;
  playTone(180, "sawtooth", 0.25);
  isProcessingAction = false;
}

function advanceTurnOrRound(currentPub) {
  if (currentPub.p1AttacksLeft === 0 && currentPub.p2AttacksLeft === 0) {
    if (currentPub.round >= GAME_CONFIG.TOTAL_ROUNDS) {
      currentPub.phase = "sudden_death";
      currentPub.p1SuddenChoice = -1;
      currentPub.p2SuddenChoice = -1;
      currentPub.lastEventMsg = "";
      return currentPub;
    }
    currentPub.round += 1;
    currentPub.phase = "night";
    currentPub.nightEndTime = Date.now() + GAME_CONFIG.NIGHT_DURATION_SECONDS * 1000;
    currentPub.p1Ready = false;
    currentPub.p2Ready = false;
    currentPub.p1NightMovedSlots = new Array();
    currentPub.p2NightMovedSlots = new Array();
    currentPub.p1SpiedTarget = -1;
    currentPub.p2SpiedTarget = -1;
    currentPub.lastEventMsg = "";
  }
  currentPub.turn = oppRole;
  return currentPub;
}

async function clearSpyRevealsForNewRound() {
  spyReveals = {};
  await db.ref("rooms/" + roomCode + "/spyReveals").set(null);
}

async function healKingsAfterRound() {
  for (const roleKey of new Array("p1", "p2")) {
    const snap = await db.ref("rooms/" + roomCode + "/private/" + roleKey).get();
    const deck = snap.val();
    if (!deck) continue;
    let changed = false;
    deck.forEach(c => {
      if (c.type === "king" && c.alive && c.hp < 500) {
        c.hp = Math.min(500, c.hp + 100);
        changed = true;
      }
    });
    if (changed) {
      await db.ref("rooms/" + roomCode + "/private/" + roleKey).set(deck);
      const pubSlots = deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
      await db.ref("rooms/" + roomCode + "/public").update({ [roleKey + "Slots"]: pubSlots });
    }
  }
}

function showGameOver() {
  clearInterval(nightTimerInterval);
  showScreen("gameover");
  const iconEl = document.getElementById("resultIcon");
  const titleEl = document.getElementById("resultTitle");
  const reasonEl = document.getElementById("resultReason");

  if (publicData.winner === "both_kings_draw") {
    iconEl.textContent = "⚖️👑";
    titleEl.textContent = "تعادل ملحمي!";
    reasonEl.textContent = publicData.winReason || pickRandomMsg(ENDGAME_MESSAGES.bothKingsDraw);
  } else if (publicData.winner === myRole) {
    iconEl.textContent = "🏆";
    titleEl.textContent = "لقد فزت بالمباراة!";
    reasonEl.textContent = pickRandomMsg(ENDGAME_MESSAGES.win);
  } else {
    iconEl.textContent = "💀";
    titleEl.textContent = "لقد خسرت المباراة!";
    reasonEl.textContent = pickRandomMsg(ENDGAME_MESSAGES.lose);
  }
}

document.getElementById("btnRematch").onclick = async function() {
  const newDeck = generateDeck();
  const newPublicSlots = newDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, deadType: null }));
  spyReveals = {};
  previousTurn = null;
  previousPhase = null;
  mySuddenChoice = null;
  await db.ref("rooms/" + roomCode + "/private/" + myRole).set(newDeck);
  await db.ref("rooms/" + roomCode + "/spyReveals").set(null);
  if (myRole === "p1") {
    await db.ref("rooms/" + roomCode + "/public").update({
      phase: "day", round: 1, turn: Math.random() < 0.5 ? "p1" : "p2",
      nightEndTime: 0, p1Ready: false, p2Ready: false,
      p1NightMovedSlots: new Array(), p2NightMovedSlots: new Array(),
      p1AttacksLeft: GAME_CONFIG.ATTACKS_PER_ROUND, p2AttacksLeft: GAME_CONFIG.ATTACKS_PER_ROUND,
      p1SpyUsed: false, p2SpyUsed: false, p1SpiedTarget: -1, p2SpiedTarget: -1,
      p1SuddenChoice: -1, p2SuddenChoice: -1,
      lastEventMsg: "", p1Slots: newPublicSlots, winner: null, winReason: ""
    });
  } else {
    await db.ref("rooms/" + roomCode + "/public").update({ p2Slots: newPublicSlots, winner: null, winReason: "" });
  }
  showScreen("game");
};

