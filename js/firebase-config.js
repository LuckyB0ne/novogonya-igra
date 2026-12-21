// Конфигурация Firebase для игры с телефонов.
// Если здесь null — приложение работает в демо-режиме (только один браузер, несколько вкладок).
//
// Ключи Firebase для веб-приложения не являются секретом: доступ ограничивают правила базы.
// Правила должны быть опубликованы в Realtime Database:
// {
//   "rules": {
//     "rooms": {
//       "$code": { ".read": true, ".write": true }
//     }
//   }
// }

window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyD8TVwTmP2Od4BNUOuckzkhLsLNXIHuQHc",
  authDomain: "newyear-39001.firebaseapp.com",
  databaseURL: "https://newyear-39001-default-rtdb.firebaseio.com",
  projectId: "newyear-39001",
  storageBucket: "newyear-39001.firebasestorage.app",
  messagingSenderId: "410216535535",
  appId: "1:410216535535:web:d7f4fba22ddef327bb121a"
};
