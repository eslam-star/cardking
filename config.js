export const GAME_CONFIG = {
  // إعدادات Firebase الخاصة بمشروعك
  firebaseConfig: {
    apiKey: "AIzaSyAI0C3dHxtipQHy5LGUwBEB8Yswp8lbHCQ",
    authDomain: "://firebaseapp.com",
    databaseURL: "https://firebaseio.com",
    projectId: "cardking1",
    storageBucket: "cardking1.firebasestorage.app",
    messagingSenderId: "908947166230",
    appId: "1:908947166230:web:9e8c5f914ef543016ad137"
  },

  // قواعد الجولات والوقت
  TOTAL_ROUNDS: 5,
  NIGHT_DURATION_SECONDS: 60,

  // قيم نقاط الصحة (HP) وقوة الهجوم (Damage) لكل بطاقة
  CARDS: {
    king:    { name: "الملك",   icon: "👑", hp: 120, dmg: 20 },
    minister:{ name: "الوزير",  icon: "🛡️", hp: 100, dmg: 25 },
    spy:     { name: "الجاسوس", icon: "🕵️", hp: 60,  dmg: 15 },
    soldier: { name: "جندي",    icon: "⚔️", hp: 80,  dmg: 30 },
    knight:  { name: "حصان",    icon: "🐴", hp: 80,  dmg: 30 },
    bishop:  { name: "فيل",     icon: "🐘", hp: 80,  dmg: 30 }
  }
};
