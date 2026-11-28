if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister()));
}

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
    king:     { name: "الملك",   icon: "👑", hp: 500, dmg: 50,  range: "all" },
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

const ACHIEVEMENTS_DEF = new Array(
  { id: "first_blood",  icon: "🩸", title: "أول انتصار",     desc: "تحقيق أول فوز في ساحة المعركة" },
  { id: "king_sniper",  icon: "🎯", title: "قناص الملوك",    desc: "الفوز بالمباراة قبل نهاية الجولة الثانية" },
  { id: "last_survivor",icon: "⚡", title: "الناجي الأخير",  desc: "الفوز في الجولة الحاسمة (الموت المفاجئ)" },
  { id: "master_spy",   icon: "🕵️", title: "المخادع الماكر", desc: "استخدام الجاسوس وكشف ملك الخصم بنجاح" },
  { id: "shadow_slayer",icon: "🤖", title: "قاهر الظلال",    desc: "هزيمة ملك الظل (الذكاء الاصطناعي)" }
);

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

const SURRENDER_CONFIRM_QUOTES = new Array(
  "هل ستفر كالجبان من المعركة وتترك جنودك لمصيرهم؟",
  "رفع الراية البيضاء سيلطخ اسمك بالعار في جميع الممالك... هل أنت متأكد؟",
  "التاج لا يليق بالهاربين! هل ستنسحب حقاً من ساحة القتال؟",
  "خصمك لم يوجه ضربته الأخيرة بعد... هل ستستسلم بهذه السهولة؟"
);

const SURRENDER_RESULT_STORIES = new Array(
  "لقد استطعت الهروب خلسة في الليل، لكن تم القضاء على جيشك والاستيلاء على مملكتك... هل ستنتقم؟",
  "لقد فشلت في الهروب وتم القبض عليك وأنت تحاول الفرار في عربة الماعز!",
  "خلعت تاجك وتنكرت في ثياب فلاح لتهرب من البوابة الخلفية، بينما احتفل خصمك فوق عرشك!",
  "ركضت نحو الغابة المظلمة تاركاً خلفك جيشاً بلا قائد... سيخلد التاريخ هذا الانسحاب المخزي!",
  "نجوت بحياتك بأعجوبة عبر نفق سري، لكن خزائن مملكتك وأرضك أصبحت ملكاً لعدوك!"
);

const GAME_TIPS = new Array(
  "تتغير رتبتك تلقائياً حسب نسبة فوزك من الملك المجنون (أقل من 10%) وحتى ملك الممالك السبع (فوق 90%)!",
  "الجاسوس يمكن استخدامه لمرة واحدة فقط طوال الجيم، ويكشف بطاقة واحدة لجولة واحدة فقط... استخدمه بحكمة!",
  "الجندي يهاجم الورقة المقابلة له في نفس العمود فقط، بينما الحصان يهاجم الصف الأمامي، والفيل والوزير يهاجمان أي مكان!",
  "إذا صمد ملكك طوال الجولة (5 هجمات لكل طرف) دون أن يموت، يستعيد +100 نقطة صحة تلقائياً في سريّة تامة!",
  "اضغط على اسم خصمك أثناء المعركة لفتح ملفه الشخصي ورؤية رتبته وسمعته وأوسمته!",
  "سمعتك تتحدد بناءً على نسبة هزائمك إلى انسحاباتك... الهروب المتكرر يمنحك لقب القائد الهارب!"
);

function pickRandomMsg(list) {
  return list[Math.floor(Math.random() * list.length)];
}

let tipIndex = 0;
function rotateGameTip() {
  const tipEl = document.getElementById("dynamicTipText");
  if (!tipEl) return;
  tipIndex = (tipIndex + 1) % GAME_TIPS.length;
  tipEl.textContent = GAME_TIPS[tipIndex];
}
setInterval(rotateGameTip, 6000);

const PROFILE_STORAGE_KEY = "cardwar_player_profile_v3";
let playerProfile = null;

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      playerProfile = JSON.parse(raw);
      if (typeof playerProfile.surrenders !== "number") playerProfile.surrenders = 0;
      if (!Array.isArray(playerProfile.achievements)) playerProfile.achievements = new Array();
    }
  } catch (e) {}
}

function saveProfileData() {
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(playerProfile));
  renderProfileBanner();
}

function unlockAchievement(achId) {
  if (!playerProfile) return;
  if (!Array.isArray(playerProfile.achievements)) playerProfile.achievements = new Array();
  if (playerProfile.achievements.includes(achId)) return;

  playerProfile.achievements.push(achId);
  saveProfileData();
  const def = ACHIEVEMENTS_DEF.find(a => a.id === achId);
  if (def) {
    const toast = document.getElementById("achievementToast");
    document.getElementById("toastAchName").textContent = def.icon + " " + def.title;
    toast.classList.remove("hidden");
    playTone(784, "triangle", 0.35);
    setTimeout(() => toast.classList.add("hidden"), 3500);
  }
}

function renderAchievementsStrip(containerId, unlockedIds) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = "";
  const list = Array.isArray(unlockedIds) ? unlockedIds : new Array();
  ACHIEVEMENTS_DEF.forEach(a => {
    const unlocked = list.includes(a.id);
    const span = document.createElement("span");
    span.className = "ach-badge" + (unlocked ? "" : " locked");
    span.title = a.desc;
    span.textContent = a.icon + " " + a.title;
    el.appendChild(span);
  });
}

function getGotRank(profile) {
  const total = (profile.wins || 0) + (profile.losses || 0) + (profile.draws || 0);
  const isFemale = profile.gender === "female";
  if (total === 0) return isFemale ? "أميرة مبتدئة 🗡️" : "فارس متدرب 🗡️";
  const rate = Math.round(((profile.wins || 0) / total) * 100);

  if (rate >= 90) return isFemale ? "ملكة الممالك السبع 👑🐉" : "ملك الممالك السبع 👑🐉";
  if (rate >= 80) return isFemale ? "ملكة الشمال 🐺❄️" : "ملك الشمال 🐺❄️";
  if (rate >= 70) return isFemale ? "أم التنانين 🔥🐉" : "فاتح الممالك 🔥🐉";
  if (rate >= 60) return isFemale ? "سيدة وينترفيل 🏰" : "سيد وينترفيل 🏰";
  if (rate >= 50) return isFemale ? "ساعد الملكة 🛡️" : "ساعد الملك 🛡️";
  if (rate >= 40) return isFemale ? "قائدة الحرس الملكي ⚔️" : "قائد الحرس الملكي ⚔️";
  if (rate >= 30) return isFemale ? "فارسة الجدار ❄️" : "فارس الجدار ❄️";
  if (rate >= 20) return isFemale ? "حارسة القلعة السوداء 🐦‍⬛" : "حارس القلعة السوداء 🐦‍⬛";
  if (rate > 10)  return isFemale ? "منفية خارج الأسوار 🌪️" : "منفي خارج الأسوار 🌪️";
  return isFemale ? "الملكة المجنونة 🔥💀" : "الملك المجنون 🔥💀";
}

function getReputationInfo(profile) {
  const surrenders = profile.surrenders || 0;
  const totalDefeats = (profile.losses || 0) + surrenders;
  const totalWars = (profile.wins || 0) + (profile.losses || 0) + (profile.draws || 0);
  const isFemale = profile.gender === "female";

  if (totalWars === 0) {
    return {
      title: isFemale ? "بطلة مغوارة 🦁🔥" : "بطل مغوار 🦁🔥",
      desc: "سجل ناصع البياض! لم ترفع الراية البيضاء يوماً، وتنتظر الممالك أولى بطولاتك في الميدان."
    };
  }

  const surrenderRatio = totalDefeats === 0 ? 0 : Math.round((surrenders / totalDefeats) * 100);

  if (surrenderRatio > 60 && surrenders >= 2) {
    return {
      title: isFemale ? "القائدة الهاربة 🏳️" : "القائد الهارب 🏳️",
      desc: "رغم معاركه العديدة، إلا أنه معروف بالهرب من المواجهة معظم الوقت كلما شعر بالهزيمة، فأصبح معروفاً بين الشعوب بالقائد الهارب."
    };
  }
  if (surrenderRatio > 40) {
    return {
      title: isFemale ? "المتراجعة الحذرة 🏃" : "المتراجع الحذر 🏃",
      desc: "يفضل الانسحاب التكتيكي وحفظ حياته عندما تشتد وطأة المعركة، مما أثار همسات الشك بين جنوده."
    };
  }
  if (surrenderRatio > 20) {
    return {
      title: isFemale ? "المقاتلة الواقعية ⚖️" : "المقاتل الواقعي ⚖️",
      desc: "يقاتل بشراسة في أغلب حروبه، لكنه لا يتردد في الانسحاب أحياناً لتقليل الخسائر عندما يرى الهزيمة محققة."
    };
  }
  if (surrenderRatio > 5) {
    return {
      title: isFemale ? "القائدة الصامدة 🛡️" : "القائد الصامد 🛡️",
      desc: "قائد صلب يثبت في أرض المعركة حتى الرمق الأخير ونادراً ما يرفع الراية البيضاء مهما كانت الظروف."
    };
  }
  return {
    title: isFemale ? "بطلة مغوارة 🦁🔥" : "بطل مغوار 🦁🔥",
    desc: "أسطورة في الشجاعة والثبات! يخوض حروبه حتى النهاية دون خوف أو تراجع، ويضرب به المثل في البطولة."
  };
}

function renderProfileBanner() {
  if (!playerProfile) return;
  const total = (playerProfile.wins || 0) + (playerProfile.losses || 0) + (playerProfile.draws || 0);
  const rate = total === 0 ? 0 : Math.round(((playerProfile.wins || 0) / total) * 100);
  const rep = getReputationInfo(playerProfile);

  document.getElementById("profNameDisplay").textContent = playerProfile.name;
  document.getElementById("profRankDisplay").textContent = getGotRank(playerProfile);
  document.getElementById("profRepTitle").textContent = rep.title;
  document.getElementById("profRepDesc").textContent = rep.desc;
  document.getElementById("profTotalWars").textContent = total;
  document.getElementById("profWins").textContent = playerProfile.wins || 0;
  document.getElementById("profLosses").textContent = playerProfile.losses || 0;
  document.getElementById("profSurrenders").textContent = playerProfile.surrenders || 0;
  document.getElementById("profWinRate").textContent = rate + "%";
  renderAchievementsStrip("homeAchievementsStrip", playerProfile.achievements);
}

function showScreen(name) {
  ["profile-setup", "home", "lobby", "game", "gameover", "surrender"].forEach(s => {
    const el = document.getElementById("screen-" + s);
    if (el) el.classList.remove("active");
  });
  document.getElementById("screen-" + name).classList.add("active");

  const flagBtn = document.getElementById("btnSurrenderFlag");
  if (flagBtn) {
    if (name === "game") flagBtn.classList.remove("hidden");
    else flagBtn.classList.add("hidden");
  }
}

loadProfile();
if (!playerProfile) {
  showScreen("profile-setup");
} else {
  renderProfileBanner();
  showScreen("home");
}
document.getElementById("btnSaveProfile").onclick = function() {
  const nameVal = document.getElementById("inputPlayerName").value.trim();
  const genderEl = document.querySelector('input[name="playerGender"]:checked');
  const errEl = document.getElementById("profileSetupError");
  if (!nameVal) { errEl.textContent = "يرجى كتابة اسمك أولاً."; return; }
  errEl.textContent = "";
  if (!playerProfile) {
    playerProfile = { name: nameVal, gender: genderEl.value, wins: 0, losses: 0, draws: 0, surrenders: 0, achievements: new Array() };
  } else {
    playerProfile.name = nameVal;
    playerProfile.gender = genderEl.value;
  }
  saveProfileData();
  showScreen("home");
};

document.getElementById("btnEditProfile").onclick = function() {
  if (playerProfile) {
    document.getElementById("inputPlayerName").value = playerProfile.name;
    const radio = document.querySelector('input[name="playerGender"][value="' + playerProfile.gender + '"]');
    if (radio) radio.checked = true;
  }
  showScreen("profile-setup");
};

document.getElementById("btnResetProfile").onclick = function() {
  const total = (playerProfile.wins || 0) + (playerProfile.losses || 0) + (playerProfile.draws || 0);
  const rate = total === 0 ? 0 : Math.round(((playerProfile.wins || 0) / total) * 100);
  const msgEl = document.getElementById("resetModalMsg");

  if (total >= 1 && total <= 3) {
    msgEl.textContent = "لا زلت في بداية طريقك ونتائجك الحالية لا تعبر عنك؛ من الحكمة أن تعطي نفسك الفرصة الكاملة لتظهر لشعبك مدى جديتك وحبك لهم.";
  } else if (total > 3 && rate >= 70) {
    msgEl.textContent = "الأغلبية من سكان مملكتك راضون عنك! هل ستتخلى عنهم لإرضاء النسبة القليلة؟";
  } else if (total > 3 && rate <= 30) {
    msgEl.textContent = "هل حان وقت الهروب بعد أن دمرت سمعتك ومملكتك وخسرت معظم حروبك؟";
  } else {
    msgEl.textContent = "هل أنت متأكد من رغبتك في مسح سجل انتصاراتك وهزائمك والبدء من الصفر؟";
  }
  document.getElementById("resetModal").classList.remove("hidden");
};

document.getElementById("btnCancelReset").onclick = () => document.getElementById("resetModal").classList.add("hidden");
document.getElementById("btnConfirmReset").onclick = function() {
  playerProfile.wins = 0;
  playerProfile.losses = 0;
  playerProfile.draws = 0;
  playerProfile.surrenders = 0;
  playerProfile.achievements = new Array();
  saveProfileData();
  document.getElementById("resetModal").classList.add("hidden");
};

document.getElementById("selectMaxPlayers").onchange = function() {
  const wrap = document.getElementById("teamModeWrapper");
  if (this.value === "4") wrap.classList.remove("hidden");
  else wrap.classList.add("hidden");
};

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
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (duration || 0.15));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (duration || 0.15));
  } catch (e) {}
}

function playMyTurnSound() {
  playTone(587.33, "sine", 0.15);
  setTimeout(() => playTone(880, "sine", 0.25), 140);
}

document.getElementById("soundToggle").onclick = function() {
  soundEnabled = !soundEnabled;
  this.textContent = soundEnabled ? "🔊" : "🔇";
};

let currentUser = null;
let isSoloBotMode = false;
let botPrivateDeck = null;
let botTimeoutHandle = null;
let roomCode = null;
let myRole = null;
let viewedOppRole = null;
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
let mySuddenChoice = null;
let matchStatRecorded = false;
let hasSurrenderedThisMatch = false;
let lastMatchResultForMe = "draw";
let lastProcessedHitId = null;
let lastProcessedEmoteId = null;

auth.signInAnonymously().catch(err => {
  document.getElementById("homeError").textContent = "خطأ اتصال: " + err.message;
});

auth.onAuthStateChanged(user => {
  if (user) {
    currentUser = user;
    document.getElementById("homeError").textContent = "";
        tryResumeSessionOnLoad();
  }
});
function buildMyPlayerMeta(connectedState, rematchState) {
  const total = (playerProfile.wins || 0) + (playerProfile.losses || 0) + (playerProfile.draws || 0);
  const rep = getReputationInfo(playerProfile);
  return {
    uid: currentUser ? currentUser.uid : "local",
    name: playerProfile.name,
    rank: getGotRank(playerProfile),
    repTitle: rep.title,
    repDesc: rep.desc,
    wars: total,
    wins: playerProfile.wins || 0,
    losses: playerProfile.losses || 0,
    surrenders: playerProfile.surrenders || 0,
    achievements: playerProfile.achievements || new Array(),
    connected: connectedState,
    rematchStatus: rematchState
  };
}

function openInspectModal(playerObj) {
  if (!playerObj) return;
  document.getElementById("inspectName").textContent = playerObj.name || "قائد";
  document.getElementById("inspectRank").textContent = playerObj.rank || "فارس متدرب";
  document.getElementById("inspectRepTitle").textContent = playerObj.repTitle || "بطل مغوار 🦁🔥";
  document.getElementById("inspectRepDesc").textContent = playerObj.repDesc || "";
  document.getElementById("inspectWars").textContent = playerObj.wars ?? 0;
  document.getElementById("inspectWins").textContent = playerObj.wins ?? 0;
  document.getElementById("inspectLosses").textContent = playerObj.losses ?? 0;
  document.getElementById("inspectSurrenders").textContent = playerObj.surrenders ?? 0;
  renderAchievementsStrip("inspectAchievementsList", playerObj.achievements);
  document.getElementById("inspectProfileModal").classList.remove("hidden");
}

document.getElementById("btnCloseInspectModal").onclick = () => document.getElementById("inspectProfileModal").classList.add("hidden");
document.getElementById("btnViewOppProfile").onclick = () => {
  if (metaData?.players?.[viewedOppRole]) openInspectModal(metaData.players[viewedOppRole]);
};
document.getElementById("myInGameTitle").onclick = () => {
  if (metaData?.players?.[myRole]) openInspectModal(metaData.players[myRole]);
};

const CARD_SHORT_GUIDES = {
  king:     "يضرب أي خانة (+100❤️ نهاية الجولة)",
  minister: "درع قوي يضرب أي خانة",
  spy:      "يكشف ورقة للخصم مرة بالجيم",
  bishop:   "يضرب أي خانة في الميدان",
  knight:   "يهاجم الصف الأمامي للخصم فقط",
  soldier:  "يهاجم الورقة المقابلة بعموده فقط"
};

function isFirstMatchEver() {
  if (!playerProfile) return true;
  const total = (playerProfile.wins || 0) + (playerProfile.losses || 0) + (playerProfile.draws || 0);
  return total === 0;
}

function generateMatchTemplate(forceStandard) {
  if (forceStandard) {
    return {
      types: new Array("king", "minister", "spy", "bishop", "knight", "knight", "soldier", "soldier"),
      intel: null
    };
  }

  const pool = new Array("minister", "spy", "bishop", "knight", "soldier");
  const chosen = new Array("king");
  for (let i = 0; i < 7; i++) {
    chosen.push(pool[Math.floor(Math.random() * pool.length)]);
  }

  const countOf = t => chosen.filter(x => x === t).length;
  const nMin = countOf("minister");
  const nSpy = countOf("spy");
  const nBish = countOf("bishop");
  const nKni = countOf("knight");
  const nSol = countOf("soldier");

  const goodNews = new Array();
  const badNews = new Array();

  if (nMin === 0) badNews.push("توفي الوزير بسكتة قلبية صباح المعركة في قصره (أو اختُطف في الطريق)");
  else if (nMin > 1) goodNews.push("انضم " + nMin + " وزراء لحماية عرشك بصلابة");

  if (nSpy === 0) badNews.push("لم يعد الجاسوس من آخر مهمة له يا مولاي، ربما كُشف أمره");
  else if (nSpy > 1) goodNews.push("تجنّد لديك " + nSpy + " جواسيس لكشف أسرار العدو");

  if (nKni === 0 && nSol > 2) badNews.push("فرسانك سُرقت خيولهم وهم نائمون فتحولوا إلى مشاة");
  else if (nKni > 2) goodNews.push("تمت ترقية فرقة من جنودك ومنحهم خيولاً أصيلة ليكونوا أكثر بطشاً");

  if (nBish > 1) goodNews.push("وصلت تعزيزات من الفيلة المدرعة لدك حصون الخصم");
  else if (nBish === 0) badNews.push("تأخرت فيلة الحرب عن الوصول إلى ساحة القتال");

  let intel = null;
  if (goodNews.length > 0 || badNews.length > 0) {
    let type = "mixed";
    let title = "⚡ أخبار عاجلة";
    if (goodNews.length > 0 && badNews.length === 0) {
      type = "good";
      title = "🟢 أخبار سارة يا مولاي";
    } else if (badNews.length > 0 && goodNews.length === 0) {
      type = "bad";
      title = "🔴 أخبار سيئة يا مولاي";
    }
    const combined = goodNews.concat(badNews).join("، كما أن ") + ".";
    intel = { type: type, title: title, text: combined };
  }

  return { types: chosen, intel: intel };
}

function buildDeckFromTemplate(typesArray) {
  const copy = [...typesArray];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.map((type, idx) => ({
    slot: idx,
    type: type,
    hp: GAME_CONFIG.CARDS[type].hp,
    maxHp: GAME_CONFIG.CARDS[type].hp,
    dmg: GAME_CONFIG.CARDS[type].dmg,
    alive: true
  }));
}

function generateDeck() {
  return buildDeckFromTemplate(generateMatchTemplate(isFirstMatchEver()).types);
}

let shownIntelKey = null;
function showArmyIntelIfAny(intelObj, matchKey) {
  if (!intelObj || shownIntelKey === matchKey) return;
  shownIntelKey = matchKey;
  const modal = document.getElementById("armyIntelModal");
  const box = document.getElementById("armyIntelBox");
  const badge = document.getElementById("armyIntelBadge");
  const txt = document.getElementById("armyIntelText");
  if (!modal || !box) return;

  box.className = "modal-box intel-modal-box " + intelObj.type;
  badge.className = "intel-badge " + intelObj.type;
  badge.textContent = intelObj.title;
  txt.textContent = intelObj.text;
  modal.classList.remove("hidden");
}

document.getElementById("btnCloseIntelModal").onclick = () => {
  document.getElementById("armyIntelModal").classList.add("hidden");
};


function getAllRolesInRoom() {
  const maxP = (metaData && metaData.maxPlayers) ? metaData.maxPlayers : 2;
  return new Array("p1", "p2", "p3", "p4").slice(0, maxP);
}

function areTeammates(r1, r2) {
  if (!metaData || metaData.gameMode !== "2v2") return false;
  const teamA = new Array("p1", "p3");
  const teamB = new Array("p2", "p4");
  return (teamA.includes(r1) && teamA.includes(r2)) || (teamB.includes(r1) && teamB.includes(r2));
}

function isPlayerEliminated(roleKey) {
  return Boolean(publicData && publicData.eliminated && publicData.eliminated[roleKey]);
}

function getNextActiveRole(currentTurnRole) {
  const roles = getAllRolesInRoom();
  const startIdx = roles.indexOf(currentTurnRole);
  for (let offset = 1; offset <= roles.length; offset++) {
    const candidate = roles[(startIdx + offset) % roles.length];
    if (!isPlayerEliminated(candidate)) return candidate;
  }
  return currentTurnRole;
}

document.getElementById("btnPlaySoloBot").onclick = function() {
  isSoloBotMode = true;
  roomCode = "SOLO_BOT";
  myRole = "p1";
  viewedOppRole = "p2";
  spyReveals = {};
  previousTurn = null;
  previousPhase = null;
  matchStatRecorded = false;
  hasSurrenderedThisMatch = false;
  lastProcessedHitId = null;

    const tpl = generateMatchTemplate(isFirstMatchEver());
  myPrivateCards = buildDeckFromTemplate(tpl.types);
  botPrivateDeck = buildDeckFromTemplate(tpl.types);


  metaData = {
    maxPlayers: 2,
    gameMode: "ffa",
    status: "playing",
    players: {
      p1: buildMyPlayerMeta(true, "none"),
      p2: {
        name: "ملك الظل 🤖",
        rank: "سيد الذكاء الاصطناعي 🧠",
        repTitle: "خصم لا يرحم ⚔️",
        repDesc: "كيان رقمي ذكي يحلل تحركاتك ويستهدف نقاط ضعفك في كل جولة.",
        wars: 999, wins: 750, losses: 249, surrenders: 0,
        achievements: new Array("king_sniper", "last_survivor", "master_spy"),
        connected: true,
        rematchStatus: "ready"
      }
    }
  };

  publicData = {
    phase: "day",
    round: 1,
    turn: Math.random() < 0.5 ? "p1" : "p2",
    nightEndTime: 0,
    ready: { p1: false, p2: false },
    nightMoved: { p1: new Array(), p2: new Array() },
    attacksLeft: { p1: GAME_CONFIG.ATTACKS_PER_ROUND, p2: GAME_CONFIG.ATTACKS_PER_ROUND },
    spyUsed: { p1: false, p2: false },
    spiedTarget: { p1: -1, p2: -1 },
    suddenChoice: { p1: -1, p2: -1 },
    eliminated: { p1: false, p2: false },
    slots: {
      p1: myPrivateCards.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, deadType: null })),
      p2: botPrivateDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, deadType: null }))
    },
    lastEventMsg: "",
    winner: null,
    winReason: ""
  };

  showScreen("game");
  syncSoloState();
};
function syncSoloState() {
  if (hasSurrenderedThisMatch) return;
  if (publicData.winner) { showGameOver(); return; }

  renderOpponentsTabs();
  handlePhaseAndTimer();
  renderGameBoard();

  if (publicData.lastHit && publicData.lastHit.id !== lastProcessedHitId) {
    lastProcessedHitId = publicData.lastHit.id;
    const hit = publicData.lastHit;
    setTimeout(() => {
      if (hit.targetRole === myRole) {
        triggerHitAnimationOnCard("myGrid", hit.targetIdx, hit.dmg, hit.killed);
        playTone(130, "sawtooth", 0.25);
      } else {
        triggerHitAnimationOnCard("oppGrid", hit.targetIdx, hit.dmg, hit.killed);
      }
    }, 60);
  }

  clearTimeout(botTimeoutHandle);
  if (publicData.phase === "day" && publicData.turn === "p2" && !publicData.winner) {
    botTimeoutHandle = setTimeout(executeBotTurn, 1100);
  } else if (publicData.phase === "night" && !publicData.ready.p2) {
    botTimeoutHandle = setTimeout(() => {
      const aliveIdxs = botPrivateDeck.map((c, i) => c.alive ? i : -1).filter(i => i !== -1);
      if (aliveIdxs.length >= 2) {
const a = aliveIdxs.at(0), b = aliveIdxs.at(-1);
        [botPrivateDeck[a], botPrivateDeck[b]] = [botPrivateDeck[b], botPrivateDeck[a]];
        publicData.slots.p2 = botPrivateDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
      }
      publicData.ready.p2 = true;
      if (publicData.ready.p1) switchToDayPhase();
      else syncSoloState();
    }, 1500);
  }
}

function executeBotTurn() {
  if (!isSoloBotMode || publicData.turn !== "p2" || publicData.winner) return;
  const aliveBotCards = botPrivateDeck.map((c, idx) => ({ card: c, idx })).filter(x => x.card.alive);
  if (aliveBotCards.length === 0) return;

  let chosenMove = null;
  for (const item of aliveBotCards) {
    const range = GAME_CONFIG.CARDS[item.card.type].range;
    let targets = new Array();
    if (range === "all") targets = myPrivateCards.map((c, i) => c.alive ? i : -1).filter(i => i !== -1);
    else if (range === "front") {
      const f = new Array(0, 1, 2, 3).filter(i => myPrivateCards[i].alive);
      targets = f.length > 0 ? f : new Array(4, 5, 6, 7).filter(i => myPrivateCards[i].alive);
    } else if (range === "column") {
      const col = item.idx % 4;
      const oppFront = 3 - col, oppBack = 7 - col;
      if (myPrivateCards[oppFront].alive) targets = Array.of(oppFront);
      else if (myPrivateCards[oppBack].alive) targets = Array.of(oppBack);
    }
    if (targets.length > 0) {
      targets.sort((a, b) => myPrivateCards[a].hp - myPrivateCards[b].hp);
      chosenMove = { attackerIdx: item.idx, attacker: item.card, targetIdx: targets.at(0) };
      break;
    }
  }

  if (chosenMove) {
    const target = myPrivateCards[chosenMove.targetIdx];
    target.hp = Math.max(0, target.hp - chosenMove.attacker.dmg);
    let killed = false;
    let msg = "";
    if (target.hp === 0) {
      target.alive = false;
      killed = true;
      msg = "ملك الظل دمر: " + GAME_CONFIG.CARDS[target.type].name;
      if (target.type === "king") {
        publicData.eliminated.p1 = true;
        publicData.winner = "p2";
      }
    }
    publicData.slots.p1 = myPrivateCards.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
    publicData.attacksLeft.p2 = Math.max(0, publicData.attacksLeft.p2 - 1);
    publicData.lastEventMsg = msg;
    publicData.lastHit = {
      id: Date.now() + "_" + Math.random(),
      targetRole: "p1",
      targetIdx: chosenMove.targetIdx,
      dmg: chosenMove.attacker.dmg,
      killed: killed
    };
  } else {
    publicData.attacksLeft.p2 = Math.max(0, publicData.attacksLeft.p2 - 1);
  }

  if (!publicData.winner) {
    const roundEnded = checkIfRoundEnded(publicData);
    advanceTurnOrRound(publicData);
    if (roundEnded) {
      spyReveals = {};
      healKingsSolo();
    }
  }
  syncSoloState();
}

function healKingsSolo() {
  let myKingHealedSlot = -1;
  myPrivateCards.forEach((c, i) => {
    if (c.type === "king" && c.alive && c.hp < 500) {
      c.hp = Math.min(500, c.hp + 100);
      myKingHealedSlot = i;
    }
  });
  botPrivateDeck.forEach(c => {
    if (c.type === "king" && c.alive && c.hp < 500) c.hp = Math.min(500, c.hp + 100);
  });
  publicData.slots.p1 = myPrivateCards.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
  publicData.slots.p2 = botPrivateDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
  if (myKingHealedSlot !== -1) {
    setTimeout(() => triggerHealAnimationOnMyKing(myKingHealedSlot), 150);
  }
}
document.getElementById("btnCreateRoom").onclick = async function() {
  isSoloBotMode = false;
  const errEl = document.getElementById("homeError");
  if (!currentUser) { errEl.textContent = "جاري الاتصال بالخادم، انتظر ثانية..."; return; }
  try {
    errEl.textContent = "جاري إنشاء الغرفة...";
    const maxPlayers = parseInt(document.getElementById("selectMaxPlayers").value, 10) || 2;
    const gameMode = maxPlayers === 4 ? document.getElementById("selectGameMode").value : "ffa";
    const code = Math.floor(100000 + Math.random() * 900000).toString();

    roomCode = code;
    myRole = "p1";
    viewedOppRole = "p2";
    spyReveals = {};
    previousTurn = null;
    previousPhase = null;
    matchStatRecorded = false;
    hasSurrenderedThisMatch = false;

    const tpl = generateMatchTemplate(isFirstMatchEver());
    const p1Deck = buildDeckFromTemplate(tpl.types);
    const p1Slots = p1Deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, deadType: null }));

    await db.ref("rooms/" + code).set({
      meta: {
        maxPlayers: maxPlayers,
        gameMode: gameMode,
        status: "lobby",
        players: { p1: buildMyPlayerMeta(true, "none") }
      },
      public: {
        phase: "day",
        round: 1,
        turn: "p1",
        nightEndTime: 0,
        ready: { p1: false },
        nightMoved: { p1: new Array() },
        attacksLeft: { p1: GAME_CONFIG.ATTACKS_PER_ROUND },
        spyUsed: { p1: false },
        spiedTarget: { p1: -1 },
        suddenChoice: { p1: -1 },
        eliminated: { p1: false },
        slots: { p1: p1Slots },
                deckTemplate: tpl.types,
        armyIntel: tpl.intel,
        lastEventMsg: "",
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
  isSoloBotMode = false;
  const errEl = document.getElementById("homeError");
  if (!currentUser) { errEl.textContent = "جاري الاتصال بالخادم..."; return; }
  const code = document.getElementById("inputRoomCode").value.trim();
  errEl.textContent = "";
  if (!/^\d{6}$/.test(code)) { errEl.textContent = "أدخل كود صحيح مكون من 6 أرقام."; return; }

  try {
    const metaSnap = await db.ref("rooms/" + code + "/meta").get();
    if (!metaSnap.exists()) { errEl.textContent = "الغرفة غير موجودة!"; return; }

    const meta = metaSnap.val();
    const players = meta.players || {};
    const maxP = meta.maxPlayers || 2;
    const allSlots = new Array("p1", "p2", "p3", "p4").slice(0, maxP);

    let assignedRole = null;
    for (const r of allSlots) {
      if (players[r] && players[r].uid === currentUser.uid) { assignedRole = r; break; }
    }
    if (!assignedRole) {
      for (const r of allSlots) {
        if (!players[r]) { assignedRole = r; break; }
      }
    }
    if (!assignedRole) { errEl.textContent = "الغرفة ممتلئة بالكامل."; return; }

    roomCode = code;
    myRole = assignedRole;
    viewedOppRole = allSlots.find(r => r !== myRole && !areTeammates(myRole, r)) || "p1";
    spyReveals = {};
    previousTurn = null;
    previousPhase = null;
    matchStatRecorded = false;
    hasSurrenderedThisMatch = false;

    if (!players[myRole]) {
      const pubSnap = await db.ref("rooms/" + code + "/public").get();
      const pubVal = pubSnap.val() || {};
      const sharedTypes = Array.isArray(pubVal.deckTemplate) ? pubVal.deckTemplate : generateMatchTemplate(false).types;
      const deck = buildDeckFromTemplate(sharedTypes);
      const pubSlots = deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, deadType: null }));
      await db.ref("rooms/" + code + "/meta/players/" + myRole).set(buildMyPlayerMeta(true, "none"));
      await db.ref("rooms/" + code + "/private/" + myRole).set(deck);
      await db.ref("rooms/" + code + "/public/slots/" + myRole).set(pubSlots);
      await db.ref("rooms/" + code + "/public/ready/" + myRole).set(false);
      await db.ref("rooms/" + code + "/public/attacksLeft/" + myRole).set(GAME_CONFIG.ATTACKS_PER_ROUND);
      await db.ref("rooms/" + code + "/public/spyUsed/" + myRole).set(false);
      await db.ref("rooms/" + code + "/public/spiedTarget/" + myRole).set(-1);
      await db.ref("rooms/" + code + "/public/suddenChoice/" + myRole).set(-1);
      await db.ref("rooms/" + code + "/public/eliminated/" + myRole).set(false);
    }

    setupPresence();
    listenToRoom();
    showScreen("lobby");
  } catch (err) {
    errEl.textContent = "خطأ في الانضمام: " + err.message;
  }
};

function setupPresence() {
  if (isSoloBotMode) return;
  const connRef = db.ref("rooms/" + roomCode + "/meta/players/" + myRole + "/connected");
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

async function leaveRoomToHome(markDeclined) {
  clearActiveSession();
  const savedCode = roomCode;
  const savedRole = myRole;
  roomCode = null;
  myRole = null;

  if (!isSoloBotMode && savedCode && savedRole) {
    try {
      await db.ref("rooms/" + savedCode + "/meta/players/" + savedRole).update({
        connected: false,
        rematchStatus: markDeclined ? "left" : "none"
      });
    } catch (e) {}
  }
  location.replace(location.pathname);
}


document.getElementById("btnLeaveLobby").onclick = () => leaveRoomToHome(false);
document.getElementById("btnBackHomeFromSurrender").onclick = () => leaveRoomToHome(true);
document.getElementById("btnBackHomeFromOver").onclick = function() {
  if (!isSoloBotMode) {
    const oppInfo = metaData?.players?.[viewedOppRole];
    const oppName = oppInfo ? (oppInfo.rank + " " + oppInfo.name) : "خصمك";
    const refuseMsgs = new Array(
      "رفضت تحدي " + oppName + " وعدت إلى قلعتك لتعيد ترتيب صفوفك!",
      "قررت الانسحاب بكرامة من الساحة وترك " + oppName + " ينتظر في الفراغ!",
      "أغلقت أبواب مملكتك في وجه " + oppName + " وعدت للقائمة الرئيسية."
    );
    alert(pickRandomMsg(refuseMsgs));
  }
  leaveRoomToHome(true);
};

document.getElementById("btnStartMatch").onclick = async function() {
  if (myRole !== "p1") return;
  const roles = getAllRolesInRoom();
  const attacksInit = {}, readyInit = {};
  roles.forEach(r => { attacksInit[r] = GAME_CONFIG.ATTACKS_PER_ROUND; readyInit[r] = false; });

  await db.ref("rooms/" + roomCode + "/meta").update({ status: "playing" });
  await db.ref("rooms/" + roomCode + "/public").update({
    phase: "day",
    round: 1,
    turn: roles[Math.floor(Math.random() * roles.length)],
    attacksLeft: attacksInit,
    ready: readyInit,
    lastEventMsg: ""
  });
};
function listenToRoom() {
  if (listenersAttached) return;
  listenersAttached = true;

    db.ref("rooms/" + roomCode + "/meta").on("value", snap => {
    metaData = snap.val();
    if (!metaData) return;
    updateLobbyUI();
    updateRematchLivePanel();

    const oppObj = metaData.players?.[viewedOppRole];
    if (oppObj && metaData.status === "playing" && !publicData?.winner) {
      const oppDot = document.getElementById("gameOppStatus");
      if (oppDot) {
        oppDot.classList.toggle("online", Boolean(oppObj.connected));
        oppDot.classList.toggle("offline", !oppObj.connected);
      }
      if (lastOppConnectedState && !oppObj.connected) {
        showPigeonAlert(pickRandomMsg(OPP_DISCONNECT_MSGS), false, 4500);
      } else if (!lastOppConnectedState && oppObj.connected) {
        showPigeonAlert("🕊️ عاد الحمام الزاجل للخصم! " + oppObj.name + " متصل الآن.", true, 3000);
      }
      lastOppConnectedState = Boolean(oppObj.connected);
    }


    const players = metaData.players || {};
    const roles = getAllRolesInRoom();
    const activeConnectedRoles = roles.filter(r => players[r] && players[r].connected && players[r].rematchStatus !== "left");
    const allWantRematch = activeConnectedRoles.length >= 2 && activeConnectedRoles.every(r => players[r].rematchStatus === "ready");

    if (allWantRematch && myRole === "p1" && publicData?.winner) resetRoomForNewMatch();

    if (metaData.status === "playing" && !publicData?.winner && !hasSurrenderedThisMatch) {
      if (!document.getElementById("screen-game").classList.contains("active")) showScreen("game");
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

    if (hasSurrenderedThisMatch) return;
    if (publicData.winner) { showGameOver(); return; }

    if (publicData.phase === "day" && publicData.turn === myRole) {
      if (previousTurn !== myRole || previousPhase === "night") playMyTurnSound();
    }
    previousTurn = publicData.turn;
    previousPhase = publicData.phase;

    renderOpponentsTabs();
    handlePhaseAndTimer();
    renderGameBoard();

    if (publicData.lastHit && publicData.lastHit.id !== lastProcessedHitId) {
      lastProcessedHitId = publicData.lastHit.id;
      const hit = publicData.lastHit;
      setTimeout(() => {
        if (hit.targetRole === myRole) {
          triggerHitAnimationOnCard("myGrid", hit.targetIdx, hit.dmg, hit.killed);
          playTone(130, "sawtooth", 0.25);
        } else if (hit.targetRole === viewedOppRole) {
          triggerHitAnimationOnCard("oppGrid", hit.targetIdx, hit.dmg, hit.killed);
        }
      }, 60);
    }

    if (metaData?.status === "playing" && publicData.armyIntel) {
      showArmyIntelIfAny(publicData.armyIntel, roomCode + "_" + (publicData.matchSeed || 1));
    }

    if (publicData.lastEmote && publicData.lastEmote.id !== lastProcessedEmoteId) {
      lastProcessedEmoteId = publicData.lastEmote.id;
      const em = publicData.lastEmote;
      if (em.senderRole !== myRole) showIncomingEmote(em.senderName + ": " + em.text);
    }
  });
}


function showIncomingEmote(fullText) {
  const bubble = document.getElementById("incomingEmoteBubble");
  if (!bubble) return;
  bubble.textContent = fullText;
  bubble.classList.remove("hidden");
  playTone(700, "sine", 0.12);
  setTimeout(() => bubble.classList.add("hidden"), 3000);
}

document.querySelectorAll(".emote-btn").forEach(btn => {
  btn.onclick = async function() {
    const txt = this.getAttribute("data-emote");
    if (!txt) return;
    showIncomingEmote("أنت: " + txt);
    if (!isSoloBotMode && roomCode && myRole) {
      await db.ref("rooms/" + roomCode + "/public/lastEmote").set({
        id: Date.now() + "_" + Math.random(),
        senderRole: myRole,
        senderName: playerProfile.name,
        text: txt
      });
    } else if (isSoloBotMode) {
      setTimeout(() => {
        const botReplies = new Array(
          "لن ينقذك الكلام في الميدان! ⚔️",
          "ملكي محصّن خلف جيش لا يُقهر! 👑",
          "فخك مكشوف لعيني الرقمية يا بشري! 🤖",
          "سأحول مملكتك إلى رماد في الجولة القادمة! 🔥",
          "سأدفنك هنا ⚰️",
          "اوعى السلاح يطول منك ⚔️",
          "دنا هفرمك 🔥",
          "اللي يلعب بالنار تلسوعه 🔥😈",
          "كلامك كتير وهري عالفاضي وأنا جاي أمحيلك الماضي 💀",
          "احنا ملوك في مكاننا واللي يجي علينا يشوف جنانا 👑"
        );
        showIncomingEmote("ملك الظل 🤖: " + pickRandomMsg(botReplies));
      }, 900);
    }
  };
});

function updateLobbyUI() {
  document.getElementById("displayRoomCode").textContent = roomCode;
  const maxP = metaData.maxPlayers || 2;
  const modeText = metaData.gameMode === "2v2" ? "4 لاعبين (فرق 2 ضد 2)" : (maxP + " لاعبين (كل لاعب لنفسه)");
  document.getElementById("lobbyModeTag").textContent = modeText;

  const listEl = document.getElementById("lobbyPlayersList");
  listEl.innerHTML = "";
  const roles = getAllRolesInRoom();
  const players = metaData.players || {};
  let connectedCount = 0;

  roles.forEach((r, i) => {
    const p = players[r];
    const teamTag = metaData.gameMode === "2v2" ? ((r === "p1" || r === "p3") ? " [فريق أ]" : " [فريق ب]") : "";
    const box = document.createElement("div");
    box.className = "player-box";
    if (p) {
      if (p.connected) connectedCount++;
      box.innerHTML = '<span class="clickable-player">' + p.name + teamTag + ' 👤</span>' +
                      '<span class="badge ' + (p.connected ? 'online' : 'offline') + '">' + (p.connected ? 'متصل' : 'منقطع') + '</span>';
      box.onclick = () => openInspectModal(p);
    } else {
      box.innerHTML = '<span>اللاعب ' + (i + 1) + teamTag + '</span><span class="badge offline">في انتظار الانضمام...</span>';
    }
    listEl.appendChild(box);
  });

  const startBtn = document.getElementById("btnStartMatch");
  if (myRole === "p1") {
    startBtn.style.display = "block";
    startBtn.disabled = connectedCount < maxP;
    document.getElementById("lobbyHint").textContent = startBtn.disabled
      ? ("في انتظار اكتمال اللاعبين (" + connectedCount + "/" + maxP + ")...")
      : "اكتمل العدد! اضغط لبدء المعركة.";
  } else {
    startBtn.style.display = "none";
    document.getElementById("lobbyHint").textContent = "في انتظار بدء المضيف...";
  }
}

function renderOpponentsTabs() {
  const tabsEl = document.getElementById("opponentsTabs");
  const roles = getAllRolesInRoom();
  if (roles.length <= 2) {
    tabsEl.classList.add("hidden");
    viewedOppRole = myRole === "p1" ? "p2" : "p1";
    const oppInfo = metaData?.players?.[viewedOppRole];
    document.getElementById("activeTargetLabel").textContent = oppInfo ? oppInfo.name : "الخصم";
    return;
  }

  tabsEl.classList.remove("hidden");
  tabsEl.innerHTML = "";
  const players = metaData?.players || {};

  if (!viewedOppRole || viewedOppRole === myRole) {
    viewedOppRole = roles.find(r => r !== myRole && !areTeammates(myRole, r)) || roles.find(r => r !== myRole);
  }

  roles.forEach(r => {
    if (r === myRole) return;
    const p = players[r];
    const isAlly = areTeammates(myRole, r);
    const deadPlayer = isPlayerEliminated(r);
    const btn = document.createElement("button");
    btn.className = "opp-tab-btn" + (viewedOppRole === r ? " active" : "") + (isAlly ? " ally" : "") + (deadPlayer ? " eliminated" : "");
    btn.textContent = (p ? p.name : r) + (isAlly ? " (حليفك)" : (deadPlayer ? " (خرج)" : ""));
    btn.onclick = () => { viewedOppRole = r; renderOpponentsTabs(); renderGameBoard(); };
    tabsEl.appendChild(btn);
  });

  const currentTarget = players[viewedOppRole];
  document.getElementById("activeTargetLabel").textContent = currentTarget ? currentTarget.name : "الخصم";
}

function getValidTargetsForCard(attackerIdx, attackerCard) {
  if (areTeammates(myRole, viewedOppRole) || isPlayerEliminated(viewedOppRole)) return new Array();
  const oppSlots = (publicData.slots && publicData.slots[viewedOppRole]) ? publicData.slots[viewedOppRole] : new Array();
  const range = GAME_CONFIG.CARDS[attackerCard.type].range;

  if (range === "all") return oppSlots.map((s, i) => (s && s.alive) ? i : -1).filter(i => i !== -1);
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
    if (oppSlots[oppFrontIdx] && oppSlots[oppFrontIdx].alive) return Array.of(oppFrontIdx);
    if (oppSlots[oppBackIdx] && oppSlots[oppBackIdx].alive) return Array.of(oppBackIdx);
    return new Array();
  }
  return new Array();
}
function handlePhaseAndTimer() {
    if (!metaData || metaData.status !== "playing") return;
  const isNight = publicData.phase === "night";
  const isSudden = publicData.phase === "sudden_death";
  document.body.className = isNight ? "night-theme" : "day-theme";
  if (isNight || publicData.phase === "day") {
  playCinematicTransition(publicData.phase, publicData.round);
}

  const nightCtrl = document.getElementById("nightControls");
  const dayCtrl = document.getElementById("dayControls");
  const roles = getAllRolesInRoom();
  const activeRoles = roles.filter(r => !isPlayerEliminated(r));

  if (isSudden) {
    clearInterval(nightTimerInterval);
    spyMode = false;
    nightCtrl.classList.add("hidden");
    dayCtrl.classList.remove("hidden");

    document.getElementById("phaseBadge").textContent = "⚡ جولة حاسمة";
    document.getElementById("roundCounter").textContent = "ضربة الموت المفاجئ";
    document.getElementById("myAttacksLeft").textContent = "∞";

    const myChoiceVal = publicData.suddenChoice ? publicData.suddenChoice[myRole] : -1;
    const myLocked = myChoiceVal !== undefined && myChoiceVal !== null && myChoiceVal !== -1;

    const spyBtn = document.getElementById("btnUseSpy");
    spyBtn.disabled = myLocked || mySuddenChoice === null || isPlayerEliminated(myRole);
    spyBtn.textContent = myLocked ? "⏳ تم التأكيد... بانتظار البقية" : "⚡ تأكيد الاختيار القاتل";
    document.getElementById("turnBanner").textContent = myLocked
      ? "تم تثبيت هدفك! في انتظار تأكيد باقي اللاعبين..."
      : "⚡ الجولة الحاسمة: اختر كرتاً من الخصم لتدميره فوراً";
    return;
  }

  document.getElementById("phaseBadge").textContent = isNight ? "🌙 الليل" : "☀️ النهار";
  const totalAttacksInRound = activeRoles.length * GAME_CONFIG.ATTACKS_PER_ROUND;
  let remainingSum = 0;
  activeRoles.forEach(r => { remainingSum += (publicData.attacksLeft?.[r] || 0); });
  const attacksDone = totalAttacksInRound - remainingSum;
  const currentAttackNum = isNight ? totalAttacksInRound : Math.min(totalAttacksInRound, attacksDone + 1);

  document.getElementById("roundCounter").textContent =
    "جولة " + publicData.round + "/" + GAME_CONFIG.TOTAL_ROUNDS + " | هجمة " + currentAttackNum + "/" + totalAttacksInRound;
  document.getElementById("myAttacksLeft").textContent = publicData.attacksLeft?.[myRole] ?? 0;

  if (isNight) {
    spyMode = false;
    nightCtrl.classList.remove("hidden");
    dayCtrl.classList.add("hidden");

    const amIReady = Boolean(publicData.ready?.[myRole]);
    const allReady = activeRoles.every(r => Boolean(publicData.ready?.[r]));
    const movedList = publicData.nightMoved?.[myRole] || new Array();
    const remainingSwaps = Math.max(0, GAME_CONFIG.MAX_NIGHT_MOVES - movedList.length);

    const readyBtn = document.getElementById("btnReady");
    readyBtn.disabled = isPlayerEliminated(myRole);
    readyBtn.textContent = amIReady ? "إلغاء الاستعداد ❌" : "جاهز (Ready) ✓";
    readyBtn.className = amIReady ? "btn secondary" : "btn success";

    const readyCount = activeRoles.filter(r => Boolean(publicData.ready?.[r])).length;
    document.getElementById("oppReadyStatus").textContent = "الجاهزون: " + readyCount + "/" + activeRoles.length;
    document.getElementById("turnBanner").textContent = "الليل: يمكنك تبديل " + remainingSwaps + " بطاقات متبقية";

    if (allReady && myRole === "p1") switchToDayPhase();

    clearInterval(nightTimerInterval);
    nightTimerInterval = setInterval(() => {
           const left = Math.max(0, Math.ceil((publicData.nightEndTime - Date.now()) / 1000));
      const timerEl = document.getElementById("timerDisplay");
      timerEl.textContent = left + "s";
      if (left <= 10 && left > 0) {
        timerEl.classList.add("urgent-pulse");
        playTone(880, "sine", 0.05);
      } else {
        timerEl.classList.remove("urgent-pulse");
      }

      if (left <= 0) {
        clearInterval(nightTimerInterval);
        if (myRole === "p1" && publicData.phase === "night") switchToDayPhase();
      }
    }, 500);
  } else {
    clearInterval(nightTimerInterval);
    nightCtrl.classList.add("hidden");
    dayCtrl.classList.remove("hidden");

    const isMyTurn = publicData.turn === myRole && !isPlayerEliminated(myRole);
    const turnPlayerName = metaData?.players?.[publicData.turn]?.name || publicData.turn;
    const eventNote = publicData.lastEventMsg ? " (" + publicData.lastEventMsg + ")" : "";
    document.getElementById("turnBanner").textContent = isMyTurn
      ? (spyMode ? "🕵️ اختر ورقة للخصم لكشفها (يستهلك هجمة)" : "⚔️ دورك!" + eventNote)
      : ("⏳ دور " + turnPlayerName + "..." + eventNote);

    const mySpyAlive = myPrivateCards && myPrivateCards.some(c => c.type === "spy" && c.alive);
    const spyUsed = Boolean(publicData.spyUsed?.[myRole]);
    const spyBtn = document.getElementById("btnUseSpy");
    spyBtn.disabled = !isMyTurn || !mySpyAlive || spyUsed || (publicData.attacksLeft?.[myRole] || 0) <= 0;
    spyBtn.textContent = spyUsed ? "🕵️ استُخدم الجاسوس" : "🕵️ الجاسوس (مرة بالمباراة)";
  }
}

async function switchToDayPhase() {
  selectedSlot = null;
  const roles = getAllRolesInRoom();
  if (isSoloBotMode) {
    publicData.phase = "day";
    publicData.ready = { p1: false, p2: false };
    publicData.nightMoved = { p1: new Array(), p2: new Array() };
    publicData.spiedTarget = { p1: -1, p2: -1 };
    publicData.attacksLeft = { p1: GAME_CONFIG.ATTACKS_PER_ROUND, p2: GAME_CONFIG.ATTACKS_PER_ROUND };
    publicData.lastEventMsg = "";
    playTone(520, "triangle", 0.25);
    syncSoloState();
    return;
  }

  const readyInit = {}, movedInit = {}, spiedInit = {}, attacksInit = {};
  roles.forEach(r => {
    readyInit[r] = false;
    movedInit[r] = new Array();
    spiedInit[r] = -1;
    attacksInit[r] = isPlayerEliminated(r) ? 0 : GAME_CONFIG.ATTACKS_PER_ROUND;
  });

  await db.ref("rooms/" + roomCode + "/public").update({
    phase: "day",
    ready: readyInit,
    nightMoved: movedInit,
    spiedTarget: spiedInit,
    attacksLeft: attacksInit,
    lastEventMsg: ""
  });
  playTone(520, "triangle", 0.25);
}

document.getElementById("btnReady").onclick = async function() {
  selectedSlot = null;
  const currentReady = Boolean(publicData.ready?.[myRole]);
  if (isSoloBotMode) {
    publicData.ready[myRole] = !currentReady;
    playTone(currentReady ? 300 : 440, "sine", 0.15);
    syncSoloState();
    return;
  }
  await db.ref("rooms/" + roomCode + "/public/ready/" + myRole).set(!currentReady);
  playTone(currentReady ? 300 : 440, "sine", 0.15);
};

document.getElementById("btnUseSpy").onclick = async function() {
  if (publicData.phase === "sudden_death") {
    await confirmSuddenDeathChoice();
    return;
  }
  if (publicData.turn !== myRole || publicData.spyUsed?.[myRole]) return;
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

  const myTitleEl = document.getElementById("myInGameTitle");
  if (myTitleEl && playerProfile) myTitleEl.textContent = playerProfile.name + " 👤";

  const oppPublicSlots = (publicData.slots && publicData.slots[viewedOppRole]) ? publicData.slots[viewedOppRole] : new Array();
  const isNight = publicData.phase === "night";
  const isSudden = publicData.phase === "sudden_death";
  const isMyTurn = publicData.turn === myRole && !isPlayerEliminated(myRole);
  const isAllyBoard = areTeammates(myRole, viewedOppRole);

  let validTargets = new Array();
  if (!isNight && !isSudden && isMyTurn && selectedSlot !== null && !spyMode && !isAllyBoard) {
    validTargets = getValidTargetsForCard(selectedSlot, myPrivateCards[selectedSlot]);
  }

  const myChoiceVal = publicData.suddenChoice ? publicData.suddenChoice[myRole] : -1;
  const myLockedSudden = isSudden && myChoiceVal !== undefined && myChoiceVal !== null && myChoiceVal !== -1;

  const oppDisplayOrder = new Array(7, 6, 5, 4, 3, 2, 1, 0);
  oppDisplayOrder.forEach((idx) => {
    const slotData = oppPublicSlots[idx];
    if (!slotData) return;

    const cardEl = document.createElement("div");
    cardEl.className = "card-slot";
    if (!slotData.alive) cardEl.classList.add("dead");

    const revealKey = viewedOppRole + "_" + idx;
    const knownType = (!isNight && !isSudden && spyReveals && spyReveals[revealKey]) ? spyReveals[revealKey] : null;

    if (!slotData.alive) {
      const deadInfo = (slotData.deadType && GAME_CONFIG.CARDS[slotData.deadType]) ? GAME_CONFIG.CARDS[slotData.deadType] : null;
      cardEl.innerHTML = deadInfo
        ? '<div class="card-icon">' + deadInfo.icon + '</div><div class="card-name">' + deadInfo.name + ' (مات)</div>'
        : '<div class="card-icon">💀</div><div class="card-name">مدمرة</div>';
    } else if (knownType && GAME_CONFIG.CARDS[knownType]) {
      const info = GAME_CONFIG.CARDS[knownType];
      const hpPct = Math.max(0, (slotData.hp / slotData.maxHp) * 100);
      cardEl.innerHTML = '<div class="card-icon">' + info.icon + '</div><div class="card-name">' + info.name + '</div><div class="card-stats">❤️' + slotData.hp + '</div><div class="hp-bar-bg"><div class="hp-bar-fill" style="width:' + hpPct + '%"></div></div>';
    } else {
      cardEl.classList.add("back");
      cardEl.innerHTML = "";
    }

    if (slotData.alive && !isAllyBoard) {
      if (isSudden && !myLockedSudden) {
        cardEl.classList.add("targetable");
        if (mySuddenChoice && mySuddenChoice.role === viewedOppRole && mySuddenChoice.idx === idx) cardEl.classList.add("selected");
        cardEl.onclick = () => {
          mySuddenChoice = (mySuddenChoice && mySuddenChoice.role === viewedOppRole && mySuddenChoice.idx === idx)
            ? null
            : { role: viewedOppRole, idx: idx };
          playTone(350, "sine", 0.08);
          handlePhaseAndTimer();
          renderGameBoard();
        };
      } else if (!isNight && !isSudden && isMyTurn) {
        if (spyMode) {
          cardEl.classList.add("spy-target");
          cardEl.onclick = () => executeSpyReveal(viewedOppRole, idx);
        } else if (selectedSlot !== null && validTargets.includes(idx)) {
          cardEl.classList.add("targetable");
          cardEl.onclick = () => executeAttack(selectedSlot, viewedOppRole, idx);
        }
      }
    }
    oppGrid.appendChild(cardEl);
  });

  let spiedMySlot = -1;
  if (!isNight && !isSudden && publicData.spiedTarget) {
    Object.keys(publicData.spiedTarget).forEach(rKey => {
      if (rKey !== myRole && publicData.spiedTarget[rKey] && publicData.spiedTarget[rKey].targetRole === myRole) {
        spiedMySlot = publicData.spiedTarget[rKey].idx;
      }
    });
  }

  myPrivateCards.forEach((card, idx) => {
    const cardEl = document.createElement("div");
    cardEl.className = "card-slot";
    if (!card.alive) cardEl.classList.add("dead");
    if (!isSudden && selectedSlot === idx) cardEl.classList.add("selected");
    if (spiedMySlot === idx && card.alive) cardEl.classList.add("spied-on-me");

    const info = GAME_CONFIG.CARDS[card.type];
    const hpPct = Math.max(0, (card.hp / card.maxHp) * 100);
    const spyTag = (spiedMySlot === idx && card.alive) ? " 🕵️" : "";

    const tutHtml = (isFirstMatchEver() && card.alive)
      ? '<div class="card-tutorial-tip">' + (CARD_SHORT_GUIDES[card.type] || "") + '</div>'
      : "";

    cardEl.innerHTML = '<div class="card-icon">' + info.icon + '</div><div class="card-name">' + info.name + spyTag + '</div><div class="card-stats">⚔️' + card.dmg + ' | ❤️' + card.hp + '</div><div class="hp-bar-bg"><div class="hp-bar-fill" style="width:' + hpPct + '%"></div></div>' + tutHtml;

    cardEl.onclick = () => {
      if (!card.alive || isProcessingAction || isSudden || isPlayerEliminated(myRole)) return;
      if (isNight) {
        if (publicData.ready?.[myRole]) return;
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
  const movedList = publicData.nightMoved?.[myRole] || new Array();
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
  const updatedPublicSlots = updatedDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));

  selectedSlot = null;
  if (isSoloBotMode) {
    myPrivateCards = updatedDeck;
    publicData.slots[myRole] = updatedPublicSlots;
    publicData.nightMoved[myRole] = Array.from(newMovedSet);
    playCardSlideSound();
    setTimeout(() => {
      const grid = document.getElementById("myGrid");
      if (grid && grid.children[idx1]) grid.children[idx1].classList.add("swap-anim");
      if (grid && grid.children[idx2]) grid.children[idx2].classList.add("swap-anim");
    }, 50);
    isProcessingAction = false;
    syncSoloState();
    return;
  }

  await db.ref("rooms/" + roomCode + "/private/" + myRole).set(updatedDeck);
  await db.ref("rooms/" + roomCode + "/public/slots/" + myRole).set(updatedPublicSlots);
  await db.ref("rooms/" + roomCode + "/public/nightMoved/" + myRole).set(Array.from(newMovedSet));
  playCardSlideSound();
  setTimeout(() => {
    const grid = document.getElementById("myGrid");
    if (grid && grid.children[idx1]) grid.children[idx1].classList.add("swap-anim");
    if (grid && grid.children[idx2]) grid.children[idx2].classList.add("swap-anim");
  }, 50);
  isProcessingAction = false;
}

async function executeSpyReveal(targetRole, targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole || publicData.spyUsed?.[myRole]) return;
  isProcessingAction = true;

  if (isSoloBotMode) {
    const targetCard = botPrivateDeck[targetIdx];
    if (targetCard && targetCard.alive) {
      spyReveals[targetRole + "_" + targetIdx] = targetCard.type;
      if (targetCard.type === "king") unlockAchievement("master_spy");
      publicData.spyUsed[myRole] = true;
      publicData.lastEventMsg = playerProfile.name + " استخدم الجاسوس!";
      publicData.attacksLeft[myRole] = Math.max(0, publicData.attacksLeft[myRole] - 1);
      const roundEnded = checkIfRoundEnded(publicData);
      advanceTurnOrRound(publicData);
      if (roundEnded) { spyReveals = {}; healKingsSolo(); }
      playTone(650, "sine", 0.3);
    }
    spyMode = false;
    isProcessingAction = false;
    syncSoloState();
    return;
  }

  const targetSnap = await db.ref("rooms/" + roomCode + "/private/" + targetRole + "/" + targetIdx).get();
  const targetCard = targetSnap.val();
  let roundEnded = false;

  if (targetCard && targetCard.alive) {
    if (targetCard.type === "king") unlockAchievement("master_spy");
    await db.ref("rooms/" + roomCode + "/spyReveals/" + myRole).update({ [targetRole + "_" + targetIdx]: targetCard.type });
    await db.ref("rooms/" + roomCode + "/public").transaction(currentPub => {
      if (!currentPub || currentPub.turn !== myRole) return;
      if (!currentPub.spyUsed) currentPub.spyUsed = {};
      if (!currentPub.spiedTarget) currentPub.spiedTarget = {};
      currentPub.spyUsed[myRole] = true;
      currentPub.spiedTarget[myRole] = { targetRole: targetRole, idx: targetIdx };
      currentPub.lastEventMsg = playerProfile.name + " استخدم الجاسوس!";
      currentPub.attacksLeft[myRole] = Math.max(0, (currentPub.attacksLeft[myRole] || 1) - 1);
      roundEnded = checkIfRoundEnded(currentPub);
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

async function executeAttack(attackerIdx, targetRole, targetIdx) {
  if (isProcessingAction || publicData.turn !== myRole) return;
  const attacker = myPrivateCards[attackerIdx];
  if (!attacker || !attacker.alive) return;

  const validTargets = getValidTargetsForCard(attackerIdx, attacker);
  if (!validTargets.includes(targetIdx)) return;

  isProcessingAction = true;

  if (isSoloBotMode) {
    const target = botPrivateDeck[targetIdx];
    target.hp = Math.max(0, target.hp - attacker.dmg);
    let killed = false;
    let msg = "";
    if (target.hp === 0) {
      target.alive = false;
      killed = true;
      msg = "تم تدمير: " + GAME_CONFIG.CARDS[target.type].name;
      if (target.type === "king") {
        publicData.eliminated.p2 = true;
        publicData.winner = "p1";
      }
    }
    publicData.slots.p2 = botPrivateDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
    publicData.attacksLeft.p1 = Math.max(0, publicData.attacksLeft.p1 - 1);
    publicData.lastEventMsg = msg;
    publicData.lastHit = {
      id: Date.now() + "_" + Math.random(),
      targetRole: "p2",
      targetIdx: targetIdx,
      dmg: attacker.dmg,
      killed: killed
    };
    if (!publicData.winner) {
      const roundEnded = checkIfRoundEnded(publicData);
      advanceTurnOrRound(publicData);
      if (roundEnded) { spyReveals = {}; healKingsSolo(); }
    }
    selectedSlot = null;
    playTone(180, "sawtooth", 0.25);
    isProcessingAction = false;
    syncSoloState();
    return;
  }

  const oppDeckSnap = await db.ref("rooms/" + roomCode + "/private/" + targetRole).get();
  const oppDeck = oppDeckSnap.val();
  const target = oppDeck[targetIdx];
  if (!target || !target.alive) { isProcessingAction = false; return; }

  target.hp = Math.max(0, target.hp - attacker.dmg);
  let targetKingKilled = false;
  let cardKilled = false;
  let eventMsg = "";

  if (target.hp === 0) {
    target.alive = false;
    cardKilled = true;
    const killedName = GAME_CONFIG.CARDS[target.type].name;
    eventMsg = "تم تدمير: " + killedName;
    if (target.type === "king") targetKingKilled = true;
  }

  const updatedOppPublicSlots = oppDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
  await db.ref("rooms/" + roomCode + "/private/" + targetRole).set(oppDeck);

  let roundEnded = false;
  await db.ref("rooms/" + roomCode + "/public").transaction(currentPub => {
    if (!currentPub || currentPub.turn !== myRole) return;
    currentPub.slots[targetRole] = updatedOppPublicSlots;
    currentPub.attacksLeft[myRole] = Math.max(0, (currentPub.attacksLeft[myRole] || 1) - 1);
    currentPub.lastEventMsg = eventMsg;
    currentPub.lastHit = {
      id: Date.now() + "_" + Math.random(),
      targetRole: targetRole,
      targetIdx: targetIdx,
      dmg: attacker.dmg,
      killed: cardKilled
    };

    if (targetKingKilled) {
      if (!currentPub.eliminated) currentPub.eliminated = {};
      currentPub.eliminated[targetRole] = true;
      currentPub.attacksLeft[targetRole] = 0;

      const winCheck = evaluateWinnerAfterElimination(currentPub);
      if (winCheck) {
        currentPub.winner = winCheck.winner;
        currentPub.winReason = winCheck.reason;
        return currentPub;
      }
    }

    roundEnded = checkIfRoundEnded(currentPub);
    return advanceTurnOrRound(currentPub);
  });

  if (roundEnded) {
    await clearSpyRevealsForNewRound();
    await healKingsAfterRound();
  }

  selectedSlot = null;
  playTone(180, "sawtooth", 0.25);
  isProcessingAction = false;
}
function evaluateWinnerAfterElimination(pub) {
  const roles = getAllRolesInRoom();
  const aliveRoles = roles.filter(r => !(pub.eliminated && pub.eliminated[r]));

  if (metaData.gameMode === "2v2") {
    const teamAAlive = aliveRoles.some(r => r === "p1" || r === "p3");
    const teamBAlive = aliveRoles.some(r => r === "p2" || r === "p4");
    if (!teamAAlive && !teamBAlive) return { winner: "both_kings_draw", reason: pickRandomMsg(ENDGAME_MESSAGES.bothKingsDraw) };
    if (!teamBAlive) return { winner: "teamA", reason: "" };
    if (!teamAAlive) return { winner: "teamB", reason: "" };
    return null;
  } else {
    if (aliveRoles.length === 0) return { winner: "both_kings_draw", reason: pickRandomMsg(ENDGAME_MESSAGES.bothKingsDraw) };
    if (aliveRoles.length === 1) return { winner: aliveRoles.slice(0, 1).join(""), reason: "" };
    return null;
  }
}

function checkIfRoundEnded(pub) {
  const roles = getAllRolesInRoom();
  const activeRoles = roles.filter(r => !(pub.eliminated && pub.eliminated[r]));
  const allOutOfAttacks = activeRoles.every(r => (pub.attacksLeft?.[r] || 0) === 0);
  return allOutOfAttacks && pub.round < GAME_CONFIG.TOTAL_ROUNDS;
}

function advanceTurnOrRound(currentPub) {
  const roles = getAllRolesInRoom();
  const activeRoles = roles.filter(r => !(currentPub.eliminated && currentPub.eliminated[r]));
  const allOutOfAttacks = activeRoles.every(r => (currentPub.attacksLeft?.[r] || 0) === 0);

  if (allOutOfAttacks) {
    if (currentPub.round >= GAME_CONFIG.TOTAL_ROUNDS) {
      currentPub.phase = "sudden_death";
      const sc = {};
      roles.forEach(r => { sc[r] = -1; });
      currentPub.suddenChoice = sc;
      currentPub.lastEventMsg = "";
      return currentPub;
    }
    currentPub.round += 1;
    currentPub.phase = "night";
    currentPub.nightEndTime = Date.now() + GAME_CONFIG.NIGHT_DURATION_SECONDS * 1000;
    roles.forEach(r => {
      if (!currentPub.ready) currentPub.ready = {};
      if (!currentPub.nightMoved) currentPub.nightMoved = {};
      if (!currentPub.spiedTarget) currentPub.spiedTarget = {};
      currentPub.ready[r] = false;
      currentPub.nightMoved[r] = new Array();
      currentPub.spiedTarget[r] = -1;
    });
    currentPub.lastEventMsg = "";
  }
  currentPub.turn = getNextActiveRole(currentPub.turn);
  return currentPub;
}

async function confirmSuddenDeathChoice() {
  if (isProcessingAction || !mySuddenChoice) return;
  isProcessingAction = true;

  if (isSoloBotMode) {
    const aliveMy = myPrivateCards.map((c, i) => c.alive ? i : -1).filter(i => i !== -1);
    const botTargetIdx = aliveMy[Math.floor(Math.random() * aliveMy.length)];
    const hitBot = botPrivateDeck[mySuddenChoice.idx];
    const hitMe = myPrivateCards[botTargetIdx];
    if (hitBot && hitBot.alive) { hitBot.hp = 0; hitBot.alive = false; if (hitBot.type === "king") publicData.eliminated.p2 = true; }
    if (hitMe && hitMe.alive) { hitMe.hp = 0; hitMe.alive = false; if (hitMe.type === "king") publicData.eliminated.p1 = true; }
    publicData.slots.p1 = myPrivateCards.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
    publicData.slots.p2 = botPrivateDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
    const winCheck = evaluateWinnerAfterElimination(publicData);
    if (winCheck) { publicData.winner = winCheck.winner; publicData.winReason = winCheck.reason; }
    mySuddenChoice = null;
    isProcessingAction = false;
    syncSoloState();
    return;
  }

  await db.ref("rooms/" + roomCode + "/public/suddenChoice/" + myRole).set(mySuddenChoice);
  playTone(500, "triangle", 0.15);

  const pubSnap = await db.ref("rooms/" + roomCode + "/public").get();
  const pub = pubSnap.val();
  const roles = getAllRolesInRoom().filter(r => !(pub.eliminated && pub.eliminated[r]));
  const allChosen = roles.every(r => pub.suddenChoice && pub.suddenChoice[r] && pub.suddenChoice[r] !== -1);

  if (allChosen) await resolveSuddenDeathAll(pub.suddenChoice, roles);
  isProcessingAction = false;
}

async function resolveSuddenDeathAll(choicesMap, activeRoles) {
  const decks = {};
  for (const r of activeRoles) {
    const snap = await db.ref("rooms/" + roomCode + "/private/" + r).get();
    decks[r] = snap.val();
  }

  const newlyEliminated = {};
  const killedNames = new Array();

  for (const attackerR of activeRoles) {
    const ch = choicesMap[attackerR];
    if (!ch || !decks[ch.role]) continue;
    const hitCard = decks[ch.role][ch.idx];
    if (hitCard && hitCard.alive) {
      hitCard.hp = 0;
      hitCard.alive = false;
      killedNames.push(GAME_CONFIG.CARDS[hitCard.type].name);
      if (hitCard.type === "king") newlyEliminated[ch.role] = true;
    }
  }

  const pubUpdates = {};
  for (const r of activeRoles) {
    await db.ref("rooms/" + roomCode + "/private/" + r).set(decks[r]);
    pubUpdates["slots/" + r] = decks[r].map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
    pubUpdates["suddenChoice/" + r] = -1;
    if (newlyEliminated[r]) pubUpdates["eliminated/" + r] = true;
  }

  const simulatedElim = Object.assign({}, publicData.eliminated || {}, newlyEliminated);
  const winCheck = evaluateWinnerAfterElimination({ eliminated: simulatedElim });

  mySuddenChoice = null;
  pubUpdates["lastEventMsg"] = killedNames.length > 0 ? "سقط: " + killedNames.join(" و ") : "";
  if (winCheck) {
    pubUpdates["winner"] = winCheck.winner;
    pubUpdates["winReason"] = winCheck.reason;
  }

  await db.ref("rooms/" + roomCode + "/public").update(pubUpdates);
  playTone(180, "sawtooth", 0.3);
}

async function clearSpyRevealsForNewRound() {
  spyReveals = {};
  if (!isSoloBotMode) await db.ref("rooms/" + roomCode + "/spyReveals").set(null);
}

async function healKingsAfterRound() {
  const roles = getAllRolesInRoom();
  for (const roleKey of roles) {
    if (isPlayerEliminated(roleKey)) continue;
    const snap = await db.ref("rooms/" + roomCode + "/private/" + roleKey).get();
    const deck = snap.val();
    if (!deck) continue;
    let changed = false;
    let myKingSlot = -1;
    deck.forEach((c, idx) => {
      if (c.type === "king" && c.alive && c.hp < 500) {
        c.hp = Math.min(500, c.hp + 100);
        changed = true;
        if (roleKey === myRole) myKingSlot = idx;
      }
    });
    if (changed) {
      await db.ref("rooms/" + roomCode + "/private/" + roleKey).set(deck);
      const pubSlots = deck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: c.alive, deadType: c.alive ? null : c.type }));
      await db.ref("rooms/" + roomCode + "/public/slots/" + roleKey).set(pubSlots);
      if (myKingSlot !== -1) {
        setTimeout(() => triggerHealAnimationOnMyKing(myKingSlot), 150);
      }
    }
  }
}

function showGameOver() {
  if (hasSurrenderedThisMatch) return;
  clearInterval(nightTimerInterval);
  clearTimeout(botTimeoutHandle);
  showScreen("gameover");
  const iconEl = document.getElementById("resultIcon");
  const titleEl = document.getElementById("resultTitle");
  const reasonEl = document.getElementById("resultReason");

  const winVal = String(publicData.winner || "").trim();
  const amIWinner = (winVal === myRole) ||
    (winVal === "teamA" && (myRole === "p1" || myRole === "p3")) ||
    (winVal === "teamB" && (myRole === "p2" || myRole === "p4"));

  if (!matchStatRecorded && playerProfile) {
    matchStatRecorded = true;
    if (winVal === "both_kings_draw") {
      playerProfile.draws += 1;
      lastMatchResultForMe = "draw";
    } else if (amIWinner) {
      playerProfile.wins += 1;
      lastMatchResultForMe = "win";
      unlockAchievement("first_blood");
      if (publicData.round <= 2) unlockAchievement("king_sniper");
      if (publicData.phase === "sudden_death") unlockAchievement("last_survivor");
      if (isSoloBotMode) unlockAchievement("shadow_slayer");
    } else {
      playerProfile.losses += 1;
      lastMatchResultForMe = "lose";
    }
    saveProfileData();
    if (!isSoloBotMode) {
      db.ref("rooms/" + roomCode + "/meta/players/" + myRole).update(buildMyPlayerMeta(true, "waiting"));
    }
  }

  if (winVal === "both_kings_draw") {
    iconEl.textContent = "⚖️👑";
    titleEl.textContent = "تعادل ملحمي!";
    reasonEl.textContent = publicData.winReason || pickRandomMsg(ENDGAME_MESSAGES.bothKingsDraw);
  } else if (amIWinner) {
    iconEl.textContent = "🏆";
    titleEl.textContent = "لقد فزت بالمباراة!";
    reasonEl.textContent = publicData.winReason || pickRandomMsg(ENDGAME_MESSAGES.win);
  } else {
    iconEl.textContent = "💀";
    titleEl.textContent = "لقد خسرت المباراة!";
    reasonEl.textContent = pickRandomMsg(ENDGAME_MESSAGES.lose);
  }

  const rematchBtn = document.getElementById("btnRematch");
  rematchBtn.disabled = false;
  rematchBtn.textContent = "⚔️ قبول التحدي / لعب مرة أخرى";
  updateRematchLivePanel();
}

function updateRematchLivePanel() {
  const listEl = document.getElementById("rematchPlayersStatusList");
  const msgEl = document.getElementById("rematchDynamicMessage");
  if (!listEl || !msgEl || !metaData?.players) return;

  listEl.innerHTML = "";
  const roles = getAllRolesInRoom();
  const players = metaData.players;
  let dynamicNote = "";

  roles.forEach(r => {
    const p = players[r];
    if (!p) return;
    const row = document.createElement("div");
    row.className = "rematch-player-row";

    let badgeClass = "waiting";
    let badgeText = "يفكر... ⏳";
    if (!p.connected || p.rematchStatus === "left") {
      badgeClass = "left";
      badgeText = "خرج للقائمة الرئيسية 🚪";
    } else if (p.rematchStatus === "ready") {
      badgeClass = "ready";
      badgeText = "يريد إعادة اللعب ⚔️";
    }

    row.innerHTML = '<span>' + p.name + '</span><span class="status-pill-rematch ' + badgeClass + '">' + badgeText + '</span>';
    listEl.appendChild(row);

    if (r !== myRole) {
      const fullTitle = (p.rank || "") + " " + p.name;
      if (!p.connected || p.rematchStatus === "left") {
        if (lastMatchResultForMe === "win") dynamicNote = "لقد هرب " + fullTitle + " من ساحة المعركة خوفاً من جبروتك وقوتك!";
        else if (lastMatchResultForMe === "lose") dynamicNote = "لقد ترك " + fullTitle + " أرض المعركة بعد هزيمتك الفادحة! لا تدعه يهرب منك حتى تنتقم.";
        else dynamicNote = "غادر " + fullTitle + " الميدان وعاد إلى قلعته.";
      } else if (p.rematchStatus === "ready") {
        dynamicNote = fullTitle + " يود استكمال سلسلة الحروب للقضاء عليك! هل تقبل التحدي؟";
      }
    }
  });

  if (!dynamicNote) dynamicNote = "في انتظار قرار القادة لخوض معركة جديدة...";
  msgEl.textContent = dynamicNote;
}

document.getElementById("btnRematch").onclick = async function() {
  if (isSoloBotMode) {
    document.getElementById("btnPlaySoloBot").click();
    return;
  }
  const newDeck = generateDeck();
  const newPublicSlots = newDeck.map(c => ({ hp: c.hp, maxHp: c.maxHp, alive: true, deadType: null }));
  spyReveals = {};
  previousTurn = null;
  previousPhase = null;
  mySuddenChoice = null;
  matchStatRecorded = false;
  hasSurrenderedThisMatch = false;

  this.disabled = true;
  this.textContent = "⏳ تم قبول التحدي... بانتظار الخصم";

  await db.ref("rooms/" + roomCode + "/private/" + myRole).set(newDeck);
  await db.ref("rooms/" + roomCode + "/spyReveals/" + myRole).set(null);
  await db.ref("rooms/" + roomCode + "/public/slots/" + myRole).set(newPublicSlots);
  await db.ref("rooms/" + roomCode + "/meta/players/" + myRole + "/rematchStatus").set("ready");
};

async function resetRoomForNewMatch() {
  const roles = getAllRolesInRoom();
  const readyInit = {}, movedInit = {}, attacksInit = {}, spyInit = {}, spiedInit = {}, suddenInit = {}, elimInit = {}, playerResetUpdates = {};

  roles.forEach(r => {
    readyInit[r] = false;
    movedInit[r] = new Array();
    attacksInit[r] = GAME_CONFIG.ATTACKS_PER_ROUND;
    spyInit[r] = false;
    spiedInit[r] = -1;
    suddenInit[r] = -1;
    elimInit[r] = false;
    playerResetUpdates[r + "/rematchStatus"] = "none";
  });

  await db.ref("rooms/" + roomCode + "/public").update({
    phase: "day",
    round: 1,
    turn: roles[Math.floor(Math.random() * roles.length)],
    nightEndTime: 0,
    ready: readyInit,
    nightMoved: movedInit,
    attacksLeft: attacksInit,
    spyUsed: spyInit,
    spiedTarget: spiedInit,
    suddenChoice: suddenInit,
    eliminated: elimInit,
    lastEventMsg: "",
    winner: null,
    winReason: ""
  });
  await db.ref("rooms/" + roomCode + "/meta/players").update(playerResetUpdates);
}

document.getElementById("tipsBanner").onclick = rotateGameTip;

document.getElementById("btnSurrenderFlag").onclick = function() {
  document.getElementById("surrenderConfirmMsg").textContent = pickRandomMsg(SURRENDER_CONFIRM_QUOTES);
  document.getElementById("surrenderModal").classList.remove("hidden");
};

document.getElementById("btnCancelSurrender").onclick = function() {
  document.getElementById("surrenderModal").classList.add("hidden");
};

document.getElementById("btnConfirmSurrender").onclick = async function() {
  document.getElementById("surrenderModal").classList.add("hidden");
  hasSurrenderedThisMatch = true;
  clearInterval(nightTimerInterval);
  clearTimeout(botTimeoutHandle);

  if (!matchStatRecorded && playerProfile) {
    matchStatRecorded = true;
    playerProfile.losses += 1;
    playerProfile.surrenders = (playerProfile.surrenders || 0) + 1;
    saveProfileData();
  }

  document.getElementById("surrenderStoryText").textContent = pickRandomMsg(SURRENDER_RESULT_STORIES);
  showScreen("surrender");

  if (!isSoloBotMode && roomCode && myRole && publicData && !publicData.winner) {
    await db.ref("rooms/" + roomCode + "/meta/players/" + myRole).update(buildMyPlayerMeta(true, "left"));
    await db.ref("rooms/" + roomCode + "/public").transaction(currentPub => {
      if (!currentPub || currentPub.winner) return;
      if (!currentPub.eliminated) currentPub.eliminated = {};
      currentPub.eliminated[myRole] = true;
      if (currentPub.attacksLeft) currentPub.attacksLeft[myRole] = 0;

      const winCheck = evaluateWinnerAfterElimination(currentPub);
      if (winCheck) {
        currentPub.winner = winCheck.winner;
        currentPub.winReason = playerProfile.name + " رفع الراية البيضاء وهرب من المعركة!";
      } else if (currentPub.turn === myRole) {
        currentPub.turn = getNextActiveRole(myRole);
      }
      currentPub.lastEventMsg = playerProfile.name + " رفع الراية البيضاء واستسلم!";
      return currentPub;
    });
  }
};

document.getElementById("btnToggleTopMenu").onclick = function() {
  const menu = document.getElementById("topDropdownMenu");
  const isHidden = menu.classList.toggle("hidden");
  this.classList.toggle("open", !isHidden);
};

function triggerHitAnimationOnCard(gridId, cardIndex, dmgAmount, isKilled) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  let domIndex = cardIndex;
  if (gridId === "oppGrid") {
    const order = new Array(7, 6, 5, 4, 3, 2, 1, 0);
    domIndex = order.indexOf(cardIndex);
  }
  const targetEl = grid.children[domIndex];
  if (!targetEl) return;

  targetEl.style.position = "relative";
  targetEl.classList.remove("hit-flash");
  void targetEl.offsetWidth;
  targetEl.classList.add("hit-flash");

  const dmgBadge = document.createElement("div");
  dmgBadge.className = "floating-dmg-num";
  dmgBadge.textContent = isKilled ? "💥 -" + dmgAmount : "-" + dmgAmount + " ❤️";
  targetEl.appendChild(dmgBadge);
  setTimeout(() => dmgBadge.remove(), 900);
}

function triggerHealAnimationOnMyKing(kingSlotIndex) {
  const grid = document.getElementById("myGrid");
  if (!grid) return;
  const targetEl = grid.children[kingSlotIndex];
  if (!targetEl) return;

  targetEl.style.position = "relative";
  targetEl.classList.remove("heal-flash");
  void targetEl.offsetWidth;
  targetEl.classList.add("heal-flash");

  const healBadge = document.createElement("div");
  healBadge.className = "floating-heal-num";
  healBadge.textContent = "+100 ❤️";
  targetEl.appendChild(healBadge);
  setTimeout(() => healBadge.remove(), 1050);
}
const ACTIVE_SESSION_KEY = "cardwar_active_session_v1";

function saveActiveSession(code, role) {
  if (!code || code === "SOLO_BOT") return;
  localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({
    roomCode: code,
    myRole: role,
    savedAt: Date.now()
  }));
}

function clearActiveSession() {
  localStorage.removeItem(ACTIVE_SESSION_KEY);
}

const MY_DISCONNECT_MSGS = new Array(
  "🕊️ الحمام الزاجل بطيء عندك! ضعف في الشبكة لديك، جاري استعادة الاتصال...",
  "🕊️ انقطع الخيط بينك وبين جنودك! الحمام الزاجل يواجه رياحاً عاتية عندك...",
  "🕊️ إشاراتك لا تصل إلى ساحة القتال! تأكد من اتصالك بالإنترنت..."
);

const OPP_DISCONNECT_MSGS = new Array(
  "🕊️ الحمام الزاجل للخصم تاه في العاصفة! (الخصم فقد الاتصال مؤقتاً)",
  "🕊️ انقطع الحمام الزاجل عند خصمك! يبدو أن الشبكة خذلته في أرض المعركة...",
  "🕊️ الخصم غادر أو سقطت شبكته! الحمام الزاجل لا يجد أحداً في قلعته..."
);

let wasMyConnectionLost = false;
let lastOppConnectedState = true;

function showPigeonAlert(text, isSuccess, durationMs) {
  const el = document.getElementById("pigeonStatusBanner");
  if (!el) return;
  el.textContent = text;
  el.classList.remove("hidden", "online-back");
  if (isSuccess) el.classList.add("online-back");
  if (durationMs) {
    setTimeout(() => el.classList.add("hidden"), durationMs);
  }
}

db.ref(".info/connected").on("value", snap => {
  const connected = snap.val() === true;
  if (!connected && roomCode && !isSoloBotMode) {
    wasMyConnectionLost = true;
    showPigeonAlert(pickRandomMsg(MY_DISCONNECT_MSGS), false, 0);
  } else if (connected && wasMyConnectionLost) {
    wasMyConnectionLost = false;
    showPigeonAlert("🕊️ عاد الحمام الزاجل محملاً بالأوامر! تم استعادة اتصالك.", true, 3500);
  }
});

document.getElementById("btnCloseReconnectModal").onclick = () => {
  document.getElementById("reconnectResultModal").classList.add("hidden");
};

async function tryResumeSessionOnLoad() {
  const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
  if (!raw || !playerProfile) return;

  let sess = null;
  try { sess = JSON.parse(raw); } catch (e) { clearActiveSession(); return; }
  if (!sess || !sess.roomCode || !sess.myRole) { clearActiveSession(); return; }

  const awaySeconds = Math.max(1, Math.floor((Date.now() - (sess.savedAt || Date.now())) / 1000));
  const [metaSnap, pubSnap] = await Promise.all([
    db.ref("rooms/" + sess.roomCode + "/meta").get(),
    db.ref("rooms/" + sess.roomCode + "/public").get()
  ]);

  if (!metaSnap.exists() || !pubSnap.exists()) {
    clearActiveSession();
    document.getElementById("reconnectResultMsg").textContent =
      "🕊️ سبت المعركة ورحت فين؟ الغرفة لم تعد موجودة بعد غيابك (" + awaySeconds + " ثانية)!";
    document.getElementById("reconnectResultModal").classList.remove("hidden");
    return;
  }

  const meta = metaSnap.val();
  const pub = pubSnap.val();
  const oppRole = sess.myRole === "p1" ? "p2" : "p1";
  const oppPlayer = meta.players?.[oppRole];

    if (pub.winner || meta.status !== "playing") {
    clearActiveSession();
    if (meta.status === "lobby") return;
    const msg = awaySeconds > 45
      ? "💥 الدنيا اتدشملت هنا في غيابك يا ملك! غبت " + awaySeconds + " ثانية وانتهت الحرب بالفعل."
      : "💀 الطرف التاني مات وهو ينتظرك أو حسمت المعركة أثناء تحديثك للصفحة!";
    document.getElementById("reconnectResultMsg").textContent = msg;
    document.getElementById("reconnectResultModal").classList.remove("hidden");
    return;
  }

  if (oppPlayer && oppPlayer.rematchStatus === "left") {
    clearActiveSession();
    document.getElementById("reconnectResultMsg").textContent =
      "🏃 الطرف التاني زهق من انتظارك وغادر ساحة المعركة بعد أن تركته " + awaySeconds + " ثانية!";
    document.getElementById("reconnectResultModal").classList.remove("hidden");
    return;
  }

  // المباراة لا تزال شغالة والخصم موجود -> استرداد فوري للجيم!
  roomCode = sess.roomCode;
  myRole = sess.myRole;
  viewedOppRole = oppRole;
  isSoloBotMode = false;
  setupPresence();
  listenToRoom();
  showScreen(meta.status === "playing" ? "game" : "lobby");
  showPigeonAlert("⚔️ تم إعادتك إلى ساحة المعركة فوراً!", true, 3000);
}

window.addEventListener("beforeunload", () => {
  if (roomCode && myRole && !isSoloBotMode && !hasSurrenderedThisMatch) {
    saveActiveSession(roomCode, myRole);
  }
});let sharedAudioCtx = null;
let cachedNoiseBuffer = null;

function getAudioContext() {
  if (!sharedAudioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      sharedAudioCtx = new AudioCtx();
      const len = sharedAudioCtx.sampleRate * 3.8;
      cachedNoiseBuffer = sharedAudioCtx.createBuffer(1, len, sharedAudioCtx.sampleRate);
      const data = cachedNoiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.035 * white) / 1.035;
        lastOut = data[i];
        data[i] *= 2.3;
      }
    }
  }
  if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

document.addEventListener("pointerdown", () => getAudioContext(), { passive: true });

const NIGHT_SCENARIOS = new Array(
  {
    css: "night-rain",
    icon: "🌧️🌙",
    title: "ليلة ممطرة وعاصفة...",
    sub: "أصوات المطر والرعد تغطي خطوات جنودك، بدّل أماكنهم في الخفاء!",
    soundType: "rain"
  },
  {
    css: "night-frost",
    icon: "❄️🐺",
    title: "ليلة قارسة البرودة...",
    sub: "الصقيع يغطي أرض المعركة، أعد ترتيب صفوفك قبل أن يتجمد الجيش!",
    soundType: "frost"
  },
  {
    css: "night-cloudy",
    icon: "☁️🌑",
    title: "ليلة غائمة كثيفة الضباب...",
    sub: "السحب تحجب القمر والرؤية منعدمة، فرصتك المثالية لخداع الخصم!",
    soundType: "cloudy"
  },
  {
    css: "night-dark",
    icon: "🌑🏜️",
    title: "ليلة مظلمة حالكة السواد...",
    sub: "سكون تام يلف الصحراء، رتّب أوراقك بصمتٍ وحذر!",
    soundType: "dark"
  }
);

const DAY_SCENARIOS = new Array(
  {
    css: "day-sunrise",
    icon: "🌅🎺",
    title: "أشرقت شمس النصر!",
    sub: "تدوي الأبواق وتزحف الجيوش... حانت ساعة الهجوم!",
    soundType: "sunrise"
  },
  {
    css: "day-sandstorm",
    icon: "🌪️⚔️",
    title: "نهار عاصف بالرمال!",
    sub: "الغبار يملأ ساحة القتال، اهجم بقوة وسط العاصفة!",
    soundType: "sandstorm"
  },
  {
    css: "day-scorching",
    icon: "🔥☀️",
    title: "ظهيرة حارقة تحت اللهيب!",
    sub: "السيوف تلمع تحت شمس الصحراء، لا رحمة للأعداء!",
    soundType: "scorching"
  },
  {
    css: "day-overcast",
    icon: "⛅🛡️",
    title: "نهار غائم ومهيب!",
    sub: "السماء مشحونة بالقتال... وجّه ضربتك القاضية الآن!",
    soundType: "overcast"
  }
);

let lastCinematicPhaseKey = null;

function playCinematicTransition(targetPhase, roundNum) {
  const key = targetPhase + "_" + roundNum;
  if (lastCinematicPhaseKey === key) return;
  lastCinematicPhaseKey = key;

  const overlay = document.getElementById("phaseTransitionOverlay");
  const iconEl = document.getElementById("phaseOverlayIcon");
  const titleEl = document.getElementById("phaseOverlayTitle");
  const subEl = document.getElementById("phaseOverlaySub");
  if (!overlay) return;

  overlay.className = "phase-overlay";
  void overlay.offsetWidth;

  if (targetPhase === "night") {
    const sc = pickRandomMsg(NIGHT_SCENARIOS);
    overlay.classList.add(sc.css);
    iconEl.textContent = sc.icon;
    titleEl.textContent = sc.title + " (جولة " + roundNum + ")";
    subEl.textContent = sc.sub;
    requestAnimationFrame(() => playWeatherSound(sc.soundType));
  } else if (targetPhase === "day") {
    const sc = pickRandomMsg(DAY_SCENARIOS);
    overlay.classList.add(sc.css);
    iconEl.textContent = sc.icon;
    titleEl.textContent = sc.title;
    subEl.textContent = sc.sub;
    requestAnimationFrame(() => playWeatherSound(sc.soundType));
  }

  setTimeout(() => overlay.classList.add("hidden"), 4050);
}

function playWeatherSound(type) {
  if (!soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === "rain") {
      // صوت مطر + هدير رعد بعيد
      if (cachedNoiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = cachedNoiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = "bandpass";
        f.frequency.value = 900;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.01, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.6);
        g.gain.exponentialRampToValueAtTime(0.001, now + 3.7);
        n.connect(f); f.connect(g); g.connect(ctx.destination);
        n.start(now);
      }
      // رعد عميق
      const thunder = ctx.createOscillator();
      const tg = ctx.createGain();
      thunder.type = "sine";
      thunder.frequency.setValueAtTime(75, now + 0.8);
      thunder.frequency.exponentialRampToValueAtTime(28, now + 2.4);
      tg.gain.setValueAtTime(0.01, now + 0.8);
      tg.gain.linearRampToValueAtTime(0.28, now + 1.1);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
      thunder.connect(tg); tg.connect(ctx.destination);
      thunder.start(now + 0.8); thunder.stop(now + 2.6);

    } else if (type === "frost") {
      // صفير رياح جليدية + نغمات كريستالية
      if (cachedNoiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = cachedNoiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = 6;
        f.frequency.setValueAtTime(550, now);
        f.frequency.linearRampToValueAtTime(850, now + 1.8);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.01, now);
        g.gain.linearRampToValueAtTime(0.16, now + 0.8);
        g.gain.exponentialRampToValueAtTime(0.001, now + 3.6);
        n.connect(f); f.connect(g); g.connect(ctx.destination);
        n.start(now);
      }
      new Array(587.33, 659.25, 880).forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, now + 0.5 + i * 0.7);
        g.gain.linearRampToValueAtTime(0.08, now + 0.65 + i * 0.7);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.4 + i * 0.7);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now + 0.5 + i * 0.7); osc.stop(now + 1.5 + i * 0.7);
      });

    } else if (type === "cloudy" || type === "dark") {
      // عود ليلي هادئ أو ناي صحراوي
      const notes = type === "cloudy"
        ? new Array(196, 233.08, 261.63, 196)
        : new Array(293.66, 311.13, 369.99, 293.66);
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type === "cloudy" ? "sine" : "triangle";
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, now + 0.3 + i * 0.85);
        g.gain.linearRampToValueAtTime(0.13, now + 0.45 + i * 0.85);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.1 + i * 0.85);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now + 0.3 + i * 0.85); osc.stop(now + 1.15 + i * 0.85);
      });

    } else if (type === "sunrise" || type === "overcast") {
      // طبول الزحف + نفير البوق الملكي
      new Array(0.0, 0.55, 1.1, 1.65).forEach((t, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(idx % 2 === 0 ? 105 : 80, now + t);
        osc.frequency.exponentialRampToValueAtTime(34, now + t + 0.35);
        g.gain.setValueAtTime(0.30, now + t);
        g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.4);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now + t); osc.stop(now + t + 0.42);
      });
      const hornFreqs = type === "sunrise" ? new Array(130.81, 196.00) : new Array(110.00, 164.81);
      hornFreqs.forEach((f, idx) => {
        const st = idx === 0 ? 0.8 : 1.8;
        const dur = idx === 0 ? 1.1 : 2.0;
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = "sawtooth"; osc.frequency.value = f;
        flt.type = "lowpass"; flt.frequency.setValueAtTime(240, now + st); flt.frequency.linearRampToValueAtTime(820, now + st + 0.6);
        g.gain.setValueAtTime(0.001, now + st); g.gain.linearRampToValueAtTime(0.22, now + st + 0.3); g.gain.exponentialRampToValueAtTime(0.001, now + st + dur);
        osc.connect(flt); flt.connect(g); g.connect(ctx.destination);
        osc.start(now + st); osc.stop(now + st + dur);
      });

    } else if (type === "sandstorm" || type === "scorching") {
      // عاصفة رملية + طبول حرب سريعة وصليل سيوف
      if (cachedNoiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = cachedNoiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = "lowpass"; f.frequency.value = 500;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.02, now); g.gain.linearRampToValueAtTime(0.20, now + 0.9); g.gain.exponentialRampToValueAtTime(0.001, now + 3.6);
        n.connect(f); f.connect(g); g.connect(ctx.destination);
        n.start(now);
      }
      new Array(0.2, 0.5, 0.8, 1.3, 1.6, 1.9).forEach(t => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(140, now + t);
        osc.frequency.exponentialRampToValueAtTime(42, now + t + 0.25);
        g.gain.setValueAtTime(0.28, now + t);
        g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.28);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now + t); osc.stop(now + t + 0.3);
      });
    }
  } catch (e) {}
}

function playCardSlideSound() {
  playTone(520, "triangle", 0.08);
  setTimeout(() => playTone(680, "sine", 0.1), 60);
}
