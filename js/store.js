// Хранилище комнат: Firebase Realtime Database (для игры с телефонов)
// или локальный демо-режим (localStorage + BroadcastChannel, несколько вкладок одного браузера).
//
// Интерфейс:
//   store.kind                 — 'firebase' | 'local'
//   store.now()                — текущее время с поправкой на сервер (мс)
//   store.subscribe(code, cb)  — cb(state | null); возвращает функцию отписки
//   store.transact(code, fn)   — fn(currentState | null) -> новое состояние | undefined (отмена)

export function getFirebaseConfig() {
  try {
    const saved = localStorage.getItem('ny_fb_config');
    if (saved) {
      const cfg = JSON.parse(saved);
      if (cfg && cfg.databaseURL && cfg.apiKey) return cfg;
    }
  } catch { /* ignore */ }
  const cfg = window.FIREBASE_CONFIG;
  if (cfg && cfg.databaseURL && cfg.apiKey) return cfg;
  return null;
}

export async function createStore() {
  const cfg = getFirebaseConfig();
  if (!cfg) return createLocalStore();
  try {
    return await createFirebaseStore(cfg);
  } catch (err) {
    console.error('Firebase не запустился, переключаюсь в демо-режим:', err);
    const local = createLocalStore();
    local.error = err;
    return local;
  }
}

// ---------- Демо-режим (один браузер) ----------

function createLocalStore() {
  const prefix = 'nyroom_';
  const subs = new Map(); // code -> Set<cb>
  let bc = null;
  try { bc = new BroadcastChannel('ny_game'); } catch { /* ignore */ }

  const notify = (code) => {
    const set = subs.get(code);
    if (!set) return;
    let state = null;
    try { state = JSON.parse(localStorage.getItem(prefix + code)); } catch { /* ignore */ }
    for (const cb of [...set]) cb(state);
  };

  if (bc) {
    bc.onmessage = (ev) => {
      if (ev.data && ev.data.code) notify(ev.data.code);
    };
  }
  window.addEventListener('storage', (ev) => {
    if (ev.key && ev.key.startsWith(prefix)) notify(ev.key.slice(prefix.length));
  });

  return {
    kind: 'local',
    now: () => Date.now(),
    async subscribe(code, cb) {
      if (!subs.has(code)) subs.set(code, new Set());
      subs.get(code).add(cb);
      notify(code);
      return () => {
        const set = subs.get(code);
        if (set) set.delete(cb);
      };
    },
    async transact(code, fn) {
      const key = prefix + code;
      let cur = null;
      try { cur = JSON.parse(localStorage.getItem(key)); } catch { /* ignore */ }
      const next = fn(cur);
      if (next === undefined) return { committed: false };
      localStorage.setItem(key, JSON.stringify(next));
      if (bc) bc.postMessage({ code });
      notify(code);
      return { committed: true, snapshot: next };
    },
  };
}

// ---------- Firebase Realtime Database ----------

async function createFirebaseStore(cfg) {
  // Firebase SDK лежит рядом с сайтом (js/vendor/firebase), чтобы не зависеть от gstatic.com.
  const { initializeApp } = await import('./vendor/firebase/firebase-app.js');
  const { getDatabase, ref, onValue, runTransaction } = await import('./vendor/firebase/firebase-database.js');

  const app = initializeApp(cfg);
  const db = getDatabase(app);

  // Поправка часов: серверное время = Date.now() + offset.
  let offset = 0;
  try {
    onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
      const v = Number(snap.val());
      if (Number.isFinite(v)) offset = v;
    });
  } catch { /* ignore */ }

  return {
    kind: 'firebase',
    now: () => Date.now() + offset,
    async subscribe(code, cb) {
      const r = ref(db, `rooms/${code}`);
      const un = onValue(
        r,
        (snap) => cb(snap.val() || null),
        (err) => {
          console.error('Ошибка чтения комнаты:', err);
          cb(null);
        },
      );
      return un;
    },
    async transact(code, fn) {
      const r = ref(db, `rooms/${code}`);
      const res = await runTransaction(
        r,
        (cur) => {
          const next = fn(cur || null);
          return next === undefined ? undefined : next;
        },
        { applyLocally: true },
      );
      return { committed: res.committed, snapshot: res.snapshot ? res.snapshot.val() : null };
    },
  };
}
