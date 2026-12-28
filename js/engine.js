// Игровая логика «Новогодней своей игры».
// Чистая функция reduce(room, action, now) — единый источник правил для всех устройств.
// Состояние комнаты целиком лежит в Realtime Database, поэтому каждый ход —
// это транзакция над комнатой: кто первый записал (например, нажал «ЗНАЮ!»), тот и выиграл.

import { CATEGORIES, TEST_CATEGORIES, VALUES } from './questions.js';

export { VALUES };
export const BONUS_VALUE = 500; // цена секретного вопроса от игрока
export const MAX_PLAYERS = 12; // больше игроков в комнату не помещается (остальные заходят зрителями)
export const ANSWER_MS = 25000; // сколько секунд даётся на ответ после нажатия
export const ANSWER_OPTIONS = [15000, 25000, 45000, 60000]; // варианты времени на ответ в настройках
const DEFAULT_SETTINGS = { answerMs: ANSWER_MS, hints: true, test: false };
const MIN_ANSWER_MS = 3000; // если хост сильно сократил время, пока игрок уже отвечает, остаётся хотя бы 3 секунды

// ---------- Текст и числа ----------

export function normalize(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const NUM_UNITS = { ноль: 0, один: 1, одна: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9 };
const NUM_TEENS = { десять: 10, одиннадцать: 11, двенадцать: 12, тринадцать: 13, четырнадцать: 14, пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18, девятнадцать: 19 };
const NUM_TENS = { двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90 };
const NUM_HUNDREDS = { сто: 100, двести: 200, триста: 300, четыреста: 400, пятьсот: 500, шестьсот: 600, семьсот: 700, восемьсот: 800, девятьсот: 900 };

// Понимает «12», «двенадцать», «тридцать один», «31 декабря» (если в строке есть цифры).
// Возвращает число или null, если числа нет.
export function numberFromText(text) {
  const norm = normalize(text);
  if (!norm) return null;
  const tokens = norm.split(' ');
  const digits = tokens.filter((t) => /^\d+$/.test(t));
  if (digits.length > 1) return null;
  if (digits.length === 1) return parseInt(digits[0], 10);

  let total = 0;
  let group = 0;
  let any = false;
  for (const t of tokens) {
    if (t in NUM_UNITS) { group += NUM_UNITS[t]; any = true; }
    else if (t in NUM_TEENS) { group += NUM_TEENS[t]; any = true; }
    else if (t in NUM_TENS) { group += NUM_TENS[t]; any = true; }
    else if (t in NUM_HUNDREDS) { group += NUM_HUNDREDS[t]; any = true; }
    else if (t === 'тысяча' || t === 'тысячи' || t === 'тысяч') { total += (group || 1) * 1000; group = 0; any = true; }
    else return null;
  }
  return any ? total + group : null;
}

// ---------- Автопроверка текстового ответа ----------
//
// Проверка прощает всё, что не меняет смысл ответа:
//  - регистр, лишние пробелы, знаки препинания, дефисы, апострофы ("Санта-Клаус" = "санта клаус" = "сантаклаус");
//  - разницу «е» и «ё»;
//  - похожие буквы из разных алфавитов («Санта Клаус» = "Santa Claus", «рок» = "rok");
//  - одну опечатку в слове: лишняя буква, пропущенная буква, не та буква или две соседние переставлены;
//  - запись числа словами и цифрами («двенадцать» = «12», «0 градусов» = «0»).
// Две опечатки, числа с разными цифрами (31 ≠ 32) и короткие ответы (до 3 букв) не прощаются.

// Похожие буквы кириллицы и латиницы приводятся к одному виду.
const HOMOGLYPHS = {
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
  і: 'i', ј: 'j', ѕ: 's', ԁ: 'd',
};

// Русское слово латиницей: «Санта Клаус» → "santaklaus" (чтобы сравнить с "Santa Claus").
const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k',
  л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

// Ключ для сравнения: без пробелов, знаков и регистра, похожие буквы — к латинице.
function keyOf(text) {
  return normalize(text)
    .replace(/[^a-zа-я0-9]+/g, '')
    .replace(/[а-я]/g, (c) => HOMOGLYPHS[c] || c);
}

// Русские буквы записаны латиницей: «Санта Клаус» → "santaklaus" (чтобы сравнить с "Santa Claus").
function translitOf(text) {
  return normalize(text)
    .replace(/[^a-zа-я0-9]+/g, '')
    .replace(/[а-я]/g, (c) => (c in TRANSLIT ? TRANSLIT[c] : c));
}

// Отличаются ли строки не больше чем на одну опечатку (замена, вставка, пропуск, перестановка соседних букв).
function withinOneEdit(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  while (i < la && j < lb && a[i] === b[j]) { i++; j++; }
  if (i === la && j === lb) return true;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(j + 1)) return true; // не та буква
    if (a[i] === b[j + 1] && a[i + 1] === b[j] && a.slice(i + 2) === b.slice(j + 2)) return true; // соседние переставлены
    return false;
  }
  return la > lb ? a.slice(i + 1) === b.slice(j) : a.slice(i) === b.slice(j + 1); // лишняя или пропущенная буква
}

// Опечатка прощается только в достаточно длинных словах и никогда не меняет цифры.
function fuzzyOk(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4) return false;
  if (/^\d+$/.test(a) || /^\d+$/.test(b)) return false;
  if (a.replace(/\D/g, '') !== b.replace(/\D/g, '')) return false;
  return withinOneEdit(a, b);
}

export function checkAnswer(input, question) {
  const raw = String(input ?? '').trim();
  if (!normalize(raw)) return false;
  const answers = question.a || question.answers || [];

  // Числа: «двенадцать» = «12», «0 градусов» = «0». Только точное совпадение чисел.
  const n = numberFromText(raw);
  if (n !== null) {
    for (const a of answers) {
      const na = numberFromText(a);
      if (na !== null && na === n) return true;
    }
  }

  const ik = keyOf(raw);
  const iTr = translitOf(raw);
  if (!ik) return false;
  for (const a of answers) {
    const ak = keyOf(a);
    if (!ak) continue;
    if (ak === ik || fuzzyOk(ik, ak)) return true;
    const aTr = translitOf(a);
    if (iTr && aTr && (aTr === iTr || fuzzyOk(iTr, aTr))) return true;
  }
  return false;
}

// ---------- Вспомогательные функции состояния ----------

export function initialRoom(code, now, hostId = null) {
  return {
    v: 1,
    code,
    hostId: hostId || null, // устройство, которое открыло экран игры (компьютер или ТВ)
    leaderId: null, // ведущий — первый игрок, который зашёл; админ игры
    status: 'lobby', // lobby | playing | finished
    createdAt: now,
    startedAt: null,
    finishedAt: null,
    players: {},
    spectators: {}, // кто зашёл после начала раунда: { id, name, avatar, joinedAt }
    pickerId: null,
    cells: {}, // "кат-ряд": { won: pid | null }
    bonus: {}, // pid: { q, options: [4], correct }
    usedBonus: {}, // pid: { won: pid | null }
    current: null,
    stay: {}, // pid: true — игрок нажал «Я остаюсь» после финала
    lastResult: null,
    settings: { ...DEFAULT_SETTINGS }, // условия игры: время на ответ и подсказки
  };
}

// Может ли это устройство менять условия игры как экран игры.
// Да — экрану игры (создателю комнаты или любому устройству, которое не входит в игру как игрок или зритель),
// а также в старых комнатах без hostId.
export function isHost(room, pid) {
  if (!room) return false;
  if (!room.hostId || room.hostId === pid) return true;
  return !room.players?.[pid] && !room.spectators?.[pid];
}

// Ведущий — роль игрока (первый зашедший). Он начинает и заканчивает игру, меняет условия,
// передаёт роль и запускает реванш.
export function isLeader(room, pid) {
  return !!room && !!pid && room.leaderId === pid && !!room.players?.[pid];
}

// Кто может менять условия игры: ведущий или экран игры (компьютер/ТВ).
export function canManage(room, pid) {
  return isLeader(room, pid) || isHost(room, pid);
}

// Условия игры из комнаты (со значениями по умолчанию для старых комнат).
export function gameSettings(room) {
  const st = room?.settings || {};
  return {
    answerMs: ANSWER_OPTIONS.includes(Number(st.answerMs)) ? Number(st.answerMs) : DEFAULT_SETTINGS.answerMs,
    hints: st.hints !== false,
    test: st.test === true,
  };
}

// Вопросы игры: обычные или простые, если включён тестовый режим.
export function categoriesFor(room) {
  return gameSettings(room).test ? TEST_CATEGORIES : CATEGORIES;
}

// Игроки в порядке входа (без массива — чтобы RTDB не терял данные).
export function playersList(room) {
  return Object.values(room.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

export function nextPicker(room, fromId) {
  const list = playersList(room);
  if (!list.length) return null;
  const i = list.findIndex((p) => p.id === fromId);
  if (i === -1) return list[0].id;
  return list[(i + 1) % list.length].id;
}

// Следующий игрок после ушедшего (по порядку входа); если ушедший был последним — первый.
export function nextLeaderAfter(room, fromId) {
  const list = playersList(room);
  if (list.length <= 1) return list.length && list[0].id !== fromId ? list[0].id : null;
  const i = list.findIndex((p) => p.id === fromId);
  if (i === -1) return list[0].id;
  return list[(i + 1) % list.length].id;
}

// Если ведущего нет (старая комната или он вышел), ведущим становится первый по порядку входа.
function ensureLeader(s) {
  const list = playersList(s);
  if (!list.length) { s.leaderId = null; return; }
  if (!s.leaderId || !s.players?.[s.leaderId]) s.leaderId = list[0].id;
}

// Зрители становятся игроками, если есть место (при старте реванша).
function promoteSpectators(s, now) {
  s.spectators = s.spectators || {};
  const specs = Object.values(s.spectators).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  for (const sp of specs) {
    if (playersList(s).length >= MAX_PLAYERS) break;
    s.players[sp.id] = { id: sp.id, name: sp.name, avatar: sp.avatar, score: 0, joinedAt: sp.joinedAt || now };
    delete s.spectators[sp.id];
  }
  ensureLeader(s);
}

export function majority(n) {
  return Math.floor(n / 2) + 1;
}

export function cellKey(cat, row) {
  return `${cat}-${row}`;
}

export function curKey(cur) {
  if (!cur) return '';
  return cur.type === 'bonus' ? `b:${cur.bonusOwner}` : `c:${cur.cat}-${cur.row}`;
}

// Данные текущего вопроса: текст, ответы, подсказка, цена.
export function resolveQuestion(room) {
  const cur = room.current;
  if (!cur) return null;
  if (cur.type === 'bonus') {
    const b = room.bonus?.[cur.bonusOwner];
    if (!b) return null;
    const options = Array.isArray(b.options) ? b.options : Object.values(b.options || {});
    return {
      type: 'bonus',
      q: b.q,
      options,
      correct: Number(b.correct),
      value: BONUS_VALUE,
      hint: null,
      answers: [],
      isBonus: true,
      bonusOwner: cur.bonusOwner,
      label: 'Секретный вопрос',
      short: '🔒 Секретный вопрос',
    };
  }
  const cat = categoriesFor(room)[cur.cat];
  const q = cat?.questions?.[cur.row];
  if (!q) return null;
  return {
    type: 'cell',
    q: q.q,
    answers: q.a,
    hint: q.hint || null,
          value: VALUES[cur.row],
      img: q.img || null,
      audio: q.audio || null,
      isBonus: false,
    emoji: cat.emoji,
    cat: cat.name,
    label: `${cat.name} • ${VALUES[cur.row]}`,
    short: `${cat.emoji} ${cat.name} • ${VALUES[cur.row]}`,
  };
}

function canBuzz(room, pid) {
  const cur = room.current;
  if (!room.players?.[pid] || !cur || cur.phase !== 'open') return false;
  if (cur.wrong?.[pid]) return false;
  if (cur.type === 'bonus' && cur.bonusOwner === pid) return false; // автор не отвечает на свой вопрос
  return true;
}

function anyEligible(room) {
  const cur = room.current;
  return Object.values(room.players || {}).some((p) => {
    if (cur.wrong?.[p.id]) return false;
    if (cur.type === 'bonus' && cur.bonusOwner === p.id) return false;
    return true;
  });
}

// Отмечает вопрос сыгранным. Поле done обязательно: Realtime Database удаляет
// пустые объекты и значения null, а без флага { won: null } превращалось бы в пустоту
// и вопрос снова открывался для выбора.
function markDone(s, wonPid) {
  const cur = s.current;
  if (cur.type === 'bonus') {
    s.usedBonus = s.usedBonus || {};
    s.usedBonus[cur.bonusOwner] = { done: true, won: wonPid || null };
  } else {
    s.cells = s.cells || {};
    s.cells[cellKey(cur.cat, cur.row)] = { done: true, won: wonPid || null };
  }
}

export function boardComplete(room) {
  const cats = categoriesFor(room);
  for (let c = 0; c < cats.length; c++) {
    for (let r = 0; r < VALUES.length; r++) {
      if (!room.cells?.[cellKey(c, r)]) return false;
    }
  }
  for (const owner of Object.keys(room.bonus || {})) {
    if (!room.usedBonus?.[owner]) return false;
  }
  return true;
}

function finish(s, now) {
  s.status = 'finished';
  s.finishedAt = now;
  s.current = null;
  s.pickerId = null;
  s.lastResult = null;
  s.stay = {};
}

// ---------- Главный редьюсер ----------

// Возвращает новое состояние или undefined, если действие недопустимо (транзакция отменяется).
export function reduce(room, action, now) {
  if (!room || !action || !action.type) return undefined;
  const s = structuredClone(room);
  const pid = action.pid;

  switch (action.type) {
    case 'JOIN': {
      const name = String(action.name || '').trim().slice(0, 16);
      if (!pid || !name) return undefined;
      const avatar = String(action.avatar || 'santa').slice(0, 16);
      s.players = s.players || {};
      s.spectators = s.spectators || {};
      s.bonus = s.bonus || {};
      if (s.players[pid]) {
        s.players[pid].name = name;
        s.players[pid].avatar = avatar;
        ensureLeader(s);
        return s;
      }
      if (s.spectators[pid]) {
        s.spectators[pid].name = name;
        s.spectators[pid].avatar = avatar;
        return s;
      }
      if (room.status === 'lobby') {
        if (playersList(s).length >= MAX_PLAYERS) return undefined; // в лобби нет места
        s.players[pid] = { id: pid, name, avatar, score: 0, joinedAt: now };
        ensureLeader(s); // первый зашедший становится ведущим
      } else {
        // Игра уже идёт или закончилась — новый участник становится зрителем.
        s.spectators[pid] = { id: pid, name, avatar, joinedAt: now };
      }
      return s;
    }

    case 'LEAVE': {
      if (room.players?.[pid]) {
        const wasLeader = room.leaderId === pid;
        const nextL = wasLeader ? nextLeaderAfter(room, pid) : null;
        const nextP = nextPicker(room, pid);
        delete s.players[pid];
        if (s.bonus) delete s.bonus[pid];
        if (s.usedBonus) delete s.usedBonus[pid];
        if (s.stay) delete s.stay[pid];
        const cur = s.current;
        if (cur) {
          if (cur.wrong) delete cur.wrong[pid];
          if (cur.buzzedBy === pid && cur.phase === 'answering') {
            // Отвечавший вышел — вопрос снова открыт для остальных.
            s.current.phase = 'open';
            s.current.buzzedBy = null;
            s.current.deadline = null;
            s.current.hintUsed = false;
            if (!anyEligible(s)) {
              s.current.phase = 'reveal';
              s.current.outcome = 'giveup';
              markDone(s, null);
            }
          }
        }
        if (s.pickerId === pid) s.pickerId = s.players?.[nextP] ? nextP : (playersList(s)[0]?.id || null);
        if (wasLeader) s.leaderId = nextL && s.players?.[nextL] ? nextL : (playersList(s)[0]?.id || null);
        else ensureLeader(s);
        if (s.status === 'playing' && playersList(s).length === 0) finish(s, now);
        return s;
      }
      if (room.spectators?.[pid]) {
        delete s.spectators[pid];
        return s;
      }
      return undefined;
    }

    case 'KICK': {
      const target = action.target;
      if (room.status !== 'lobby' || !isLeader(room, pid) || target === pid) return undefined;
      if (!room.players?.[target]) return undefined;
      delete s.players[target];
      if (s.bonus) delete s.bonus[target];
      if (s.spectators && s.spectators[target]) delete s.spectators[target];
      ensureLeader(s);
      return s;
    }

    case 'SET_LEADER': {
      // Передать права ведущего другому игроку можно только до начала игры.
      const target = action.target;
      if (room.status !== 'lobby' || !isLeader(room, pid)) return undefined;
      if (!room.players?.[target] || target === pid) return undefined;
      s.leaderId = target;
      return s;
    }

    case 'SET_BONUS': {
      if (room.status !== 'lobby' || !room.players?.[pid]) return undefined;
      const q = String(action.q || '').trim().slice(0, 160);
      const options = (Array.isArray(action.options) ? action.options : []).map((o) => String(o || '').trim().slice(0, 48));
      const correct = Number(action.correct);
      if (q.length < 3) return undefined;
      if (options.length !== 4 || options.some((o) => !o)) return undefined;
      if (!Number.isInteger(correct) || correct < 0 || correct > 3) return undefined;
      s.bonus = s.bonus || {};
      s.bonus[pid] = { q, options, correct };
      return s;
    }

    case 'CLEAR_BONUS': {
      if (room.status !== 'lobby' || !room.players?.[pid]) return undefined;
      s.bonus = s.bonus || {};
      delete s.bonus[pid];
      return s;
    }

    case 'SET_SETTINGS': {
      if (room.status === 'finished') return undefined;
      if (!canManage(room, pid)) return undefined; // условия меняет ведущий или экран игры
      const answerMs = Number(action.answerMs);
      if (!ANSWER_OPTIONS.includes(answerMs)) return undefined;
      const test = action.test === true;
      const testChanged = test !== gameSettings(room).test;
      // Тестовый режим можно переключить и во время игры (подтверждение спрашивает интерфейс).
      // Чтобы не подменить вопрос на ходу, текущий вопрос сбрасывается без штрафа.
      if (testChanged && s.current) {
        s.current = null;
        s.lastResult = null;
      }
      s.settings = { answerMs, hints: action.hints !== false, test };
      // Если кто-то уже отвечает — пересчитываем таймер: прошедшее время остаётся, остаток берётся из нового лимита.
      const cur = s.current;
      if (cur && cur.phase === 'answering' && cur.deadline) {
        const oldTotal = Number(cur.answerMs) || gameSettings(room).answerMs;
        const elapsed = Math.max(0, now - (cur.deadline - oldTotal));
        cur.answerMs = answerMs;
        cur.deadline = now + Math.max(MIN_ANSWER_MS, answerMs - elapsed);
      }
      return s;
    }

    case 'START': {
      if (room.status !== 'lobby' || !isLeader(room, pid)) return undefined;
      promoteSpectators(s, now);
      const list = playersList(s);
      if (!list.length) return undefined;
      s.status = 'playing';
      s.startedAt = now;
      s.pickerId = list[0].id;
      s.cells = {};
      s.usedBonus = {};
      s.current = null;
      s.stay = {};
      s.lastResult = null;
      return s;
    }

    case 'PICK': {
      if (room.status !== 'playing' || !room.players?.[pid]) return undefined;
      if (s.current && s.current.phase !== 'reveal') return undefined;
      if (s.pickerId !== pid) {
        if (s.players[s.pickerId]) return undefined; // ход не твой
        s.pickerId = pid;
      }
      s.lastResult = null;

      if (action.bonusOwner) {
        const owner = action.bonusOwner;
        if (!s.bonus?.[owner] || s.usedBonus?.[owner]) return undefined;
        s.usedBonus = s.usedBonus || {};
        s.usedBonus[owner] = { done: true, won: null };
        s.current = { type: 'bonus', bonusOwner: owner, phase: 'open', buzzedBy: null, wrong: {}, hintUsed: false, deadline: null, lastAnswer: '', outcome: null, awarded: 0 };
        return s;
      }

      const cat = Number(action.cat);
      const row = Number(action.row);
      if (!Number.isInteger(cat) || cat < 0 || cat >= categoriesFor(room).length) return undefined;
      if (!Number.isInteger(row) || row < 0 || row >= VALUES.length) return undefined;
      if (s.cells?.[cellKey(cat, row)]) return undefined;
      s.current = { type: 'cell', cat, row, phase: 'open', buzzedBy: null, wrong: {}, hintUsed: false, deadline: null, lastAnswer: '', outcome: null, awarded: 0 };
      return s;
    }

    case 'BUZZ': {
      if (room.status !== 'playing' || !canBuzz(room, pid)) return undefined;
      const limit = gameSettings(room).answerMs;
      s.current.phase = 'answering';
      s.current.buzzedBy = pid;
      s.current.answerMs = limit;
      s.current.deadline = now + limit;
      s.current.hintUsed = false;
      s.current.lastAnswer = '';
      s.lastResult = null;
      return s;
    }

    case 'HINT': {
      const cur = room.current;
      if (room.status !== 'playing' || !cur || cur.phase !== 'answering' || cur.buzzedBy !== pid) return undefined;
      if (cur.hintUsed) return undefined;
      if (gameSettings(room).hints === false) return undefined; // подсказки выключены в условиях игры
      const q = resolveQuestion(room);
      if (!q || !q.hint) return undefined; // у секретных вопросов подсказки нет
      s.current.hintUsed = true;
      return s;
    }

    case 'ANSWER': {
      if (room.status !== 'playing') return undefined;
      const cur = room.current;
      if (!cur || cur.phase !== 'answering' || cur.buzzedBy !== pid || !room.players?.[pid]) return undefined;
      const q = resolveQuestion(room);
      if (!q) return undefined;
      if (cur.deadline && now > cur.deadline + 2000) return undefined; // опоздал — сработает таймаут

      let correct = false;
      let answerLabel = '';
      if (q.isBonus) {
        const idx = Number(action.option);
        if (!Number.isInteger(idx) || idx < 0 || idx >= q.options.length) return undefined;
        correct = idx === q.correct;
        answerLabel = q.options[idx];
      } else {
        const text = String(action.text || '').trim().slice(0, 80);
        if (!text) return undefined;
        correct = checkAnswer(text, q);
        answerLabel = text;
      }

      // Подсказка уменьшает только приз. Штраф за неверный ответ — всегда полная цена вопроса.
      const award = s.current.hintUsed ? Math.round(q.value * 0.5) : q.value;
      const penalty = q.value;
      const p = s.players[pid];

      if (correct) {
        p.score = (p.score || 0) + award;
        s.current.phase = 'reveal';
        s.current.outcome = 'correct';
        s.current.awarded = award;
        s.current.lastAnswer = answerLabel;
        s.current.deadline = null;
        s.pickerId = pid;
        markDone(s, pid);
        return s;
      }

      // Неверный ответ: штраф, игрок выбывает из этого вопроса, кнопка снова открывается.
      p.score = (p.score || 0) - penalty;
      s.current.wrong = s.current.wrong || {};
      s.current.wrong[pid] = true;
      s.current.lastAnswer = answerLabel;
      s.lastResult = { pid, name: p.name, avatar: p.avatar, delta: -penalty, text: answerLabel, at: now };

      if (anyEligible(s)) {
        s.current.phase = 'open';
        s.current.buzzedBy = null;
        s.current.deadline = null;
        s.current.hintUsed = false;
        return s;
      }

      s.current.phase = 'reveal';
      s.current.outcome = 'wrong';
      s.current.awarded = -penalty;
      s.current.deadline = null;
      s.pickerId = nextPicker(s, s.pickerId);
      markDone(s, null);
      return s;
    }

    case 'GIVEUP': {
      if (room.status !== 'playing') return undefined;
      const cur = room.current;
      if (!cur || !room.players?.[pid]) return undefined;
      // Сдаться можно только пока никто не нажал «ЗНАЮ!»: после нажатия
      // ответ уже идёт по таймеру, и промедление или ошибка дают штраф.
      if (cur.phase !== 'open') return undefined;
      if (pid !== room.pickerId) return undefined; // в открытом вопросе сдаётся тот, кто выбирал
      s.current.phase = 'reveal';
      s.current.outcome = 'giveup';
      s.current.awarded = 0;
      s.current.deadline = null;
      s.pickerId = nextPicker(s, s.pickerId);
      markDone(s, null);
      return s;
    }

    case 'TIMEOUT': {
      if (room.status !== 'playing') return undefined;
      const cur = room.current;
      if (!cur || cur.phase !== 'answering' || !cur.deadline || now < cur.deadline) return undefined;
      const bpid = cur.buzzedBy && s.players[cur.buzzedBy] ? cur.buzzedBy : null;
      if (!bpid) return undefined;
      const q = resolveQuestion(room);
      if (!q) return undefined;
      const p = s.players[bpid];
      const penalty = q.value; // штраф всегда полная цена вопроса
      const text = String(action.text || '').trim().slice(0, 80);
      // Если игрок начал писать — телефон присылает набранный текст, и он проверяется как ответ.
      const answered = !q.isBonus && text.length > 0;

      if (answered && checkAnswer(text, q)) {
        const award = cur.hintUsed ? Math.round(q.value * 0.5) : q.value;
        p.score = (p.score || 0) + award;
        s.current.phase = 'reveal';
        s.current.outcome = 'correct';
        s.current.awarded = award;
        s.current.lastAnswer = text;
        s.current.deadline = null;
        s.pickerId = bpid;
        markDone(s, bpid);
        return s;
      }

      // Молчание или неверный текст — штраф, игрок выбывает из вопроса, остальные могут нажать.
      p.score = (p.score || 0) - penalty;
      s.current.wrong = s.current.wrong || {};
      s.current.wrong[bpid] = true;
      s.current.lastAnswer = answered ? text : '';
      s.lastResult = { pid: bpid, name: p.name, avatar: p.avatar, delta: -penalty, text: answered ? text : 'Время вышло', at: now };

      if (anyEligible(s)) {
        s.current.phase = 'open';
        s.current.buzzedBy = null;
        s.current.deadline = null;
        s.current.hintUsed = false;
        return s;
      }

      s.current.phase = 'reveal';
      s.current.outcome = answered ? 'wrong' : 'timeout';
      s.current.awarded = -penalty;
      s.current.deadline = null;
      s.pickerId = nextPicker(s, s.pickerId);
      markDone(s, null);
      return s;
    }

    case 'CONTINUE': {
      if (room.status !== 'playing' || !room.current || room.current.phase !== 'reveal' || !room.players?.[pid]) return undefined;
      s.current = null;
      s.lastResult = null;
      if (boardComplete(s)) finish(s, now);
      return s;
    }

    case 'FINISH': {
      // Досрочно закончить игру может только ведущий.
      if (room.status !== 'playing' || !isLeader(room, pid)) return undefined;
      finish(s, now);
      return s;
    }

    case 'STAY': {
      // «Я остаюсь» после финала: игрок ждёт реванш.
      if (room.status !== 'finished' || !room.players?.[pid]) return undefined;
      s.stay = s.stay || {};
      s.stay[pid] = true;
      return s;
    }

    case 'REMATCH': {
      // Реванш с теми же игроками: счёт и доска обнуляются, зрители садятся играть, если есть место.
      if (room.status !== 'finished' || !isLeader(room, pid)) return undefined;
      promoteSpectators(s, now);
      const list = playersList(s);
      if (!list.length) return undefined;
      for (const p of list) p.score = 0;
      s.status = 'playing';
      s.startedAt = now;
      s.finishedAt = null;
      s.pickerId = list[0].id;
      s.cells = {};
      s.usedBonus = {};
      s.current = null;
      s.stay = {};
      s.lastResult = null;
      return s;
    }

    case 'PASS_TURN': {
      if (room.status !== 'playing' || !room.players?.[pid]) return undefined;
      if (room.current || playersList(room).length < 2) return undefined;
      if (pid !== room.pickerId) return undefined; // передать ход может только тот, чей сейчас ход
      s.pickerId = nextPicker(s, s.pickerId);
      s.lastResult = null;
      return s;
    }

    default:
      return undefined;
  }
}
