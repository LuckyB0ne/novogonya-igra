// «Новогодняя своя игра» — интерфейс: экран игры (компьютер/ТВ) и телефон игрока.
// Один и тот же файл обслуживает оба режима по адресу:
//   #/host/CODE — экран игры
//   #/play/CODE — телефон игрока

import { VALUES } from './questions.js';
import { AVATAR_LIST, EMOTIONS, avatarHtml, avatarName, rankEmotions, resolveAvatar, DEFAULT_AVATAR } from './avatars.js';
import { play, getVolume, setVolume } from './sound.js';
import { createStore } from './store.js';
import {
  reduce, initialRoom, resolveQuestion, playersList, cellKey, curKey,
  BONUS_VALUE, ANSWER_MS, ANSWER_OPTIONS, MAX_PLAYERS, gameSettings, canManage, isLeader, categoriesFor,
} from './engine.js';

const appEl = document.getElementById('app');
const modalEl = document.getElementById('modal');
const toastEl = document.getElementById('toast');

let store = null;
let code = null; // код комнаты из адреса
let room = null; // состояние комнаты
let unsub = null;
let subToken = 0;
let missingTimer = null;
let lastTimeoutKey = '';
let roomMissing = false;
let toastTimer = null;
let confettiRAF = null;
let lastSfxKey = '';

let pid = sessionStorage.getItem('ny_pid');
if (!pid) {
  pid = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
  sessionStorage.setItem('ny_pid', pid);
}

const ui = {
  joinName: localStorage.getItem('ny_name') || '',
  joinAvatar: resolveAvatar(localStorage.getItem('ny_avatar') || DEFAULT_AVATAR),
  joinCode: '',
  answerDraft: '',
  answerKey: '',
  bonusOpen: false,
  bonusDraft: null,
  fbConfigDraft: '',
  settingsOpen: false,
  settingsTab: 'sound',
  previewEmo: 'neutral',
  volume: Math.round(getVolume() * 100),
};

// ---------- Мелкие помощники ----------

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

function opts4(b) {
  const o = Array.isArray(b?.options) ? b.options : Object.values(b?.options || {});
  return [0, 1, 2, 3].map((i) => o[i] ?? '');
}

function qrSvg(url) {
  if (typeof window.qrcode !== 'function') return '';
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    return qr.createSvgTag(4, 2);
  } catch {
    return '';
  }
}

function makeSnow() {
  const box = document.getElementById('snow');
  if (!box) return;
  const flakes = ['❄', '❅', '❆', '•', '❄'];
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('span');
    s.className = 'snowflake';
    s.textContent = flakes[i % flakes.length];
    s.style.left = Math.random() * 100 + 'vw';
    s.style.fontSize = 8 + Math.random() * 16 + 'px';
    s.style.animationDuration = 9 + Math.random() * 14 + 's';
    s.style.animationDelay = -Math.random() * 20 + 's';
    s.style.opacity = 0.35 + Math.random() * 0.5;
    box.appendChild(s);
  }
}

function loadingHtml(msg) {
  return `<div class="loading"><div class="spinner">❄️</div><div>${esc(msg || 'Загружаем…')}</div></div>`;
}

// ---------- Музыка в категории «Угадай мелодию» ----------
// Один аудиоплеер на страницу: перерисовка экрана не останавливает звук.
const audioState = { el: null, src: '', key: '' };

function audioKey() {
  const cur = room?.current;
  if (!cur || room?.status !== 'playing') return '';
  return `${room.code || code}|${curKey(cur)}`;
}

function syncAudio(q) {
  const key = q && q.audio ? audioKey() : '';
  if (!key) {
    if (audioState.el) { try { audioState.el.pause(); } catch { /* ignore */ } }
    audioState.el = null;
    audioState.src = '';
    audioState.key = '';
    return;
  }
  if (audioState.key !== key || audioState.src !== q.audio) {
    if (audioState.el) { try { audioState.el.pause(); } catch { /* ignore */ } }
    const el = new Audio(q.audio);
    el.preload = 'auto';
    el.addEventListener('play', updateAudioUi);
    el.addEventListener('pause', updateAudioUi);
    el.addEventListener('ended', updateAudioUi);
    audioState.el = el;
    audioState.src = q.audio;
    audioState.key = key;
  }
  if (audioState.el) audioState.el.volume = Math.min(1, getVolume());
}

function updateAudioUi() {
  const el = audioState.el;
  const playing = !!el && !el.paused && !el.ended;
  document.querySelectorAll('.audio-box').forEach((box) => {
    if (box.dataset.audioKey !== audioState.key) return;
    box.classList.toggle('playing', playing);
  });
}

function audioTick() {
  const el = audioState.el;
  document.querySelectorAll('[data-audio-fill]').forEach((fill) => {
    if (!el || !el.duration || !isFinite(el.duration)) { fill.style.width = '0%'; return; }
    fill.style.width = Math.min(100, Math.max(0, (el.currentTime / el.duration) * 100)) + '%';
  });
}

function audioBoxHtml(q) {
  if (!q.audio) return '';
  return `<div class="audio-box" data-audio-key="${esc(audioKey())}">
    <div class="audio-ctrls">
      <button type="button" class="audio-btn play" data-act="audio-play" title="Слушать" aria-label="Слушать">▶</button>
      <button type="button" class="audio-btn" data-act="audio-pause" title="Пауза" aria-label="Пауза">⏸</button>
      <button type="button" class="audio-btn" data-act="audio-stop" title="Стоп и в начало" aria-label="Стоп и в начало">■</button>
    </div>
    <div class="audio-bar"><div class="audio-fill" data-audio-fill></div></div>
  </div>`;
}

// ---------- Персонажи и эмоции ----------

// Эмоция игрока по текущему состоянию комнаты: ошибся — грустит, ответил верно — радуется.
function currentEmotion(playerId) {
  const cur = room?.current;
  if (!cur) return 'neutral';
  if (cur.wrong?.[playerId]) return 'sad';
  if (cur.phase === 'reveal' && cur.outcome === 'correct' && cur.buzzedBy === playerId) return 'joy';
  return 'neutral';
}

// Обновляет выбранного персонажа во всех сетках без полной перерисовки.
// Радость снимается мгновенно, как только выбран следующий персонаж.
function applyAvatarSelection() {
  document.querySelectorAll('.avatar-btn[data-id]').forEach((b) => {
    const on = b.dataset.id === ui.joinAvatar;
    b.classList.toggle('selected', on);
    const pav = b.querySelector('.pav');
    if (pav) pav.dataset.emo = on ? 'joy' : 'neutral';
  });
  document.querySelectorAll('[data-avatar-name]').forEach((el) => { el.textContent = avatarName(ui.joinAvatar); });
  renderPreview();
}

function renderPreview() {
  if (!modalEl) return;
  const slot = modalEl.querySelector('[data-preview-slot]');
  if (slot) slot.innerHTML = avatarHtml(ui.joinAvatar, ui.previewEmo, 'preview');
  modalEl.querySelectorAll('[data-act="preview-emo"]').forEach((b) => b.classList.toggle('on', b.dataset.emo === ui.previewEmo));
}

function openSettings(tab) {
  ui.settingsOpen = true;
  if (tab) ui.settingsTab = tab;
  renderSettings();
}

function closeSettings() {
  ui.settingsOpen = false;
  renderSettings();
}

function settingsHtml() {
  const tab = ui.settingsTab;
  const tabs = [['sound', '🔊 Звук'], ['rules', '🎮 Условия игры'], ['character', '🎭 Персонаж']];
  let body = '';
  if (tab === 'sound') {
    body = `<div class="set-block">
      <div class="set-row"><span>Громкость звука</span><b data-vol-label>${ui.volume}%</b></div>
      <input type="range" min="0" max="100" step="5" value="${ui.volume}" class="range" data-input="volume" aria-label="Громкость звука">
      <div class="set-hint">${ui.volume === 0 ? 'Звук выключен — передвинь ползунок вправо.' : 'Звуки: выбор персонажа, верный и неверный ответ, кнопка «ЗНАЮ!», финал.'}</div>
      <div class="row gap"><button class="btn btn-soft btn-sm" data-act="test-sound">▶ Проверить звук</button></div>
    </div>`;
  } else if (tab === 'rules') {
    const hostOk = canManage(room, pid);
    const canEdit = !!room && room.status !== 'finished' && hostOk;
    const canTest = canEdit;
    const st = gameSettings(room);
    let note = 'Условия игры можно менять, когда комната открыта и игра ещё не закончена.';
    if (canEdit) note = 'Менять можно в любой момент, даже во время игры. Новое время сразу применяется: к текущему вопросу — если на нём ещё никто не отвечает или идёт отсчёт, и ко всем следующим. Условия меняют ведущий (на телефоне) и экран игры (компьютер или ТВ).';
    else if (room && room.status !== 'finished' && !hostOk) note = 'Время на ответ, подсказки и тестовый режим меняет ведущий (на телефоне) или экран игры (компьютер или ТВ).';
    body = `<div class="set-block">
      <div class="set-row"><span>Время на ответ</span><b>${Math.round(st.answerMs / 1000)} сек</b></div>
      <div class="seg">${ANSWER_OPTIONS.map((v) => `<button class="seg-btn ${st.answerMs === v ? 'on' : ''}" data-act="set-answer-ms" data-v="${v}" ${canEdit ? '' : 'disabled'}>${v / 1000} сек</button>`).join('')}</div>
      <div class="set-row"><span>Подсказка «−50%»</span><b>${st.hints ? 'Включена' : 'Выключена'}</b></div>
      <div class="seg"><button class="seg-btn ${st.hints ? 'on' : ''}" data-act="set-hints" data-v="1" ${canEdit ? '' : 'disabled'}>Вкл</button><button class="seg-btn ${!st.hints ? 'on' : ''}" data-act="set-hints" data-v="0" ${canEdit ? '' : 'disabled'}>Выкл</button></div>
      <div class="set-row"><span>Тестовый режим</span><b>${st.test ? 'Включён' : 'Выключен'}</b></div>
      <div class="seg"><button class="seg-btn ${!st.test ? 'on' : ''}" data-act="set-test" data-v="0" ${canTest ? '' : 'disabled'}>Выкл</button><button class="seg-btn ${st.test ? 'on' : ''}" data-act="set-test" data-v="1" ${canTest ? '' : 'disabled'}>Вкл</button></div>
      <div class="set-hint">${st.test ? 'Тестовый режим включён: все вопросы другие и очень простые — для проверки без спойлеров.' : 'Тестовый режим включает другие очень простые вопросы для проверки без спойлеров.'} Переключать можно в любой момент; во время игры спросим подтверждение.</div>
      <div class="set-hint">${note}</div>
    </div>`;
  } else {
    body = `<div class="set-block">
      <div class="char-grid">${AVATAR_LIST.map((a) => `<button type="button" class="avatar-btn char-btn ${ui.joinAvatar === a.id ? 'selected' : ''}" data-act="pick-avatar" data-id="${a.id}" title="${esc(a.name)}">${avatarHtml(a.id, ui.joinAvatar === a.id ? 'joy' : 'neutral')}<span class="char-name">${esc(a.name)}</span></button>`).join('')}</div>
      <div class="preview-box">
        <div class="preview-slot" data-preview-slot>${avatarHtml(ui.joinAvatar, ui.previewEmo, 'preview')}</div>
        <div class="preview-name" data-avatar-name>${esc(avatarName(ui.joinAvatar))}</div>
        <div class="emo-row">${EMOTIONS.map((e) => `<button class="emo-btn ${ui.previewEmo === e.id ? 'on' : ''}" data-act="preview-emo" data-emo="${e.id}"><span>${e.icon}</span>${esc(e.label)}</button>`).join('')}</div>
      </div>
      <div class="set-hint">Нажми на персонажа — он обрадуется, а прошлый сразу перестанет. Кнопки ниже показывают все эмоции. Выбор сохраняется и попадёт в игру.</div>
    </div>`;
  }
  return `<div class="modal-back">
    <div class="modal-card" role="dialog" aria-modal="true" aria-label="Настройки">
      <div class="modal-head"><h2>⚙️ Настройки</h2><button class="x-btn" data-act="close-settings" title="Закрыть">✕</button></div>
      <div class="tabs">${tabs.map(([t, label]) => `<button class="tab ${tab === t ? 'on' : ''}" data-act="settings-tab" data-tab="${t}">${label}</button>`).join('')}</div>
      <div class="modal-body">${body}</div>
    </div>
  </div>`;
}

function renderSettings() {
  if (!modalEl) return;
  modalEl.innerHTML = ui.settingsOpen ? settingsHtml() : '';
}

// Звуки по смене состояния комнаты: верно / неверно / ответ открыт / финал.
function sfxOnState() {
  if (!room) { lastSfxKey = ''; return; }
  const cur = room.current;
  const wrongN = cur ? Object.keys(cur.wrong || {}).length : 0;
  const key = `${room.code}|${room.status}|${cur ? `${curKey(cur)}|${cur.phase}|${cur.outcome || ''}|${wrongN}` : ''}`;
  if (key === lastSfxKey) return;
  const prev = lastSfxKey;
  lastSfxKey = key;
  if (!prev) return;
  if (room.status === 'finished') { play('final'); return; }
  if (!cur) return;
  if (cur.phase === 'reveal') {
    if (cur.outcome === 'correct') play('correct');
    else if (cur.outcome === 'wrong') play('wrong');
    else if (cur.outcome === 'giveup' || cur.outcome === 'timeout') play('reveal');
  } else if (cur.phase === 'open' && wrongN > 0) {
    play('wrong');
  }
}

function notFoundHtml() {
  return `<div class="landing"><div class="landing-card center">
    <div class="logo-big">🔍</div>
    <h2 class="land-title" style="font-size:28px">Комната не найдена</h2>
    <p class="sub">Проверь код на экране. Комната живёт, пока открыт экран игры. Если экран перезапускали — код мог смениться.</p>
    <button class="btn btn-gold" data-act="go-home">← На главную</button>
  </div></div>`;
}

// ---------- Хранилище и маршруты ----------

function isHostRoute() {
  return location.hash.startsWith('#/host');
}

function randomCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

async function createRoom() {
  for (let i = 0; i < 6; i++) {
          const c = randomCode();
    const now = store.now();
    try {
      const res = await store.transact(c, (cur) => (cur && cur.status ? cur : initialRoom(c, now, pid)));
      if (res && res.committed && res.snapshot && res.snapshot.createdAt === now) return c;
    } catch (err) {
      console.error('Не удалось создать комнату:', err);
    }
  }
  return null;
}

function detach() {
  subToken++;
  if (missingTimer) { clearTimeout(missingTimer); missingTimer = null; }
  if (unsub) { try { unsub(); } catch { /* ignore */ } unsub = null; }
  code = null;
  room = null;
  roomMissing = false;
}

async function subscribeRoom(c) {
  detach();
  const my = subToken;
  code = c;
  room = null;
  roomMissing = false;
  missingTimer = setTimeout(() => {
    if (my === subToken && !room) { roomMissing = true; render(); }
  }, 2500);
  render();
  let un;
  try {
    un = await store.subscribe(c, (state) => {
      if (my !== subToken) return;
      room = state || null;
      if (room) {
        roomMissing = false;
        if (missingTimer) { clearTimeout(missingTimer); missingTimer = null; }
      }
      render();
    });
  } catch (err) {
    console.error('Ошибка подписки:', err);
    if (my === subToken) { roomMissing = true; render(); }
    return;
  }
  if (my !== subToken) { try { un && un(); } catch { /* ignore */ } } else { unsub = un; }
}

async function onRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);

  if (parts[0] === 'host') {
    if (!parts[1]) {
      detach();
      appEl.innerHTML = loadingHtml('Создаём комнату…');
      const c = await createRoom();
      if (!c) { appEl.innerHTML = loadingHtml('Не удалось создать комнату. Обнови страницу.'); return; }
      location.hash = '#/host/' + c;
      return;
    }
    await subscribeRoom(parts[1].toUpperCase());
    return;
  }

  if (parts[0] === 'play' && parts[1]) {
    await subscribeRoom(parts[1].toUpperCase());
    return;
  }

  detach();
  renderLanding();
  renderSettings();
}

async function dispatch(action) {
  if (!store || !code) return { committed: false };
  const now = store.now();
  try {
    return await store.transact(code, (cur) => (cur ? reduce(cur, action, now) : undefined));
  } catch (err) {
    console.error('Ошибка действия', action.type, err);
    toast('Что-то пошло не так. Попробуй ещё раз.');
    return { committed: false };
  }
}

// ---------- Отрисовка: общий выбор ----------

function render() {
  if (!store) return;
  sfxOnState();
  syncAudio(room?.status === 'playing' ? resolveQuestion(room) : null);
  const h = location.hash;
  if (h.startsWith('#/host')) renderHost();
  else if (h.startsWith('#/play/')) renderPhone();
  else renderLanding();
  updateAudioUi();
  renderSettings();
}

// ---------- Главная ----------

function renderLanding() {
  const fb = store && store.kind === 'firebase';
  appEl.innerHTML = `<div class="landing">
    <div class="landing-card">
      <button class="gear-btn landing-gear" data-act="open-settings" title="Настройки" aria-label="Настройки">⚙️</button>
      <div class="logo-big">🎄</div>
      <h1 class="land-title">Новогодняя<br><span>своя игра</span></h1>
      <p class="tagline">Викторина 7×7 для друзей: экран на компьютере или ТВ, кнопки и ответы — на телефонах.</p>
      <div class="land-actions">
        <button class="btn btn-gold btn-xl" data-act="create-room">📺 Я — экран игры</button>
        <form class="join-form" data-form="join-code">
          <div class="field-label">Код комнаты с экрана</div>
          <div class="join-row">
            <input class="input input-code" data-input="join-code" maxlength="4" placeholder="ABCD" value="${esc(ui.joinCode)}" autocapitalize="characters" autocomplete="off" spellcheck="false">
            <button class="btn btn-red btn-xl" type="submit">Я игрок →</button>
          </div>
        </form>
      </div>
      <div class="rules-mini">
        <div><b>+</b> верный ответ приносит цену вопроса</div>
        <div><b>−</b> неверный — снимает ту же сумму</div>
        <div><b>💡</b> подсказка уменьшает приз вдвое, штраф прежний</div>
        <div><b>🙈</b> «сдаться» (пока никто не нажал «ЗНАЮ!») открывает ответ без штрафа</div>
        <div><b>🔒</b> секретный вопрос от игрока стоит ${BONUS_VALUE}</div>
        <div><b>👑</b> ведущий — первый зашедший игрок: он начинает и заканчивает игру</div>
      </div>
      <div class="mode-note ${fb ? 'ok' : 'demo'}">${fb
        ? '🟢 Firebase подключён — телефоны заходят по QR-коду или коду комнаты.'
        : '🟡 Демо-режим без Firebase: пока можно играть только в нескольких вкладках одного браузера. Для телефонов подключи Firebase — инструкция ниже.'}</div>
      <details class="setup">
        <summary>⚙️ Как подключить Firebase для игры с телефонов</summary>
        <ol class="setup-steps">
          <li>Открой <b>console.firebase.google.com</b> и создай новый проект (бесплатно, карта не нужна). Старый проект не трогай — в одном аккаунте можно держать много проектов.</li>
          <li>Слева: <b>Build → Realtime Database → Create Database</b>. Регион любой, режим — <i>Start in locked mode</i>.</li>
          <li>Вкладка <b>Rules</b>: вставь код ниже и нажми <b>Publish</b>:
            <pre>{
  "rules": {
    "rooms": { "$code": { ".read": true, ".write": true } }
  }
}</pre>
          </li>
          <li><b>Project settings</b> (шестерёнка) → блок <b>Your apps</b> → значок <b>&lt;/&gt;</b> (Web) → зарегистрируй приложение → скопируй объект <b>firebaseConfig</b>.</li>
          <li>Вставь его в файл <b>js/firebase-config.js</b> вместо слова <code>null</code> и обнови страницу. Этот файл видят все устройства, поэтому телефоны тоже подключатся.</li>
        </ol>
        <textarea class="input" rows="5" data-input="fb-config" placeholder='Быстрая проверка на этом устройстве: вставь сюда объект firebaseConfig (можно вместе с "const firebaseConfig = ...")'></textarea>
        <div class="row gap" style="margin-top:8px"><button class="btn btn-soft btn-sm" data-act="save-fb">Сохранить конфиг и перезагрузить</button></div>
      </details>
    </div>
  </div>`;
}

function saveFbConfig() {
  const raw = ui.fbConfigDraft.trim();
  if (!raw) { toast('Вставь объект конфигурации из Firebase'); return; }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) { toast('Не вижу объект { ... } в тексте'); return; }
  let body = raw.slice(start, end + 1);
  try {
    body = body.replace(/([{,]\s*)([A-Za-z0-9_]+)\s*:/g, '$1"$2":').replace(/,\s*([}\]])/g, '$1');
    const cfg = JSON.parse(body);
    if (!cfg.apiKey || !cfg.databaseURL) { toast('В конфиге нет apiKey или databaseURL'); return; }
    localStorage.setItem('ny_fb_config', JSON.stringify(cfg));
    toast('Конфиг сохранён, перезагружаю…');
    setTimeout(() => location.reload(), 600);
  } catch {
    toast('Не получилось разобрать конфиг. Скопируй весь объект целиком.');
  }
}

// ======================================================
// ЭКРАН ИГРЫ
// ======================================================

function renderHost() {
  if (!room) {
    appEl.innerHTML = roomMissing ? notFoundHtml() : loadingHtml('Загружаем комнату…');
    return;
  }
  if (room.status === 'finished') {
    appEl.innerHTML = hostFinalHtml();
    startConfetti();
    return;
  }
  stopConfetti();
  const cur = room.current;
  const q = resolveQuestion(room);
  const joinUrl = `${location.origin}${location.pathname}#/play/${room.code || code}`;
  appEl.innerHTML = `<div class="host">
    <header class="host-top">
      <div class="brand"><span class="brand-ico">🎄</span><span class="brand-name">Новогодняя <em>своя игра</em></span><button class="gear-btn" data-act="open-settings" title="Настройки" aria-label="Настройки">⚙️</button></div>
      <div class="room-box">
        <div class="room-txt"><div class="room-label">Комната</div><div class="room-code">${esc(room.code || code)}</div></div>
        <div class="qr">${qrSvg(joinUrl) || '<div class="qr-fallback">📱</div>'}</div>
      </div>
    </header>
    <div class="host-status">${hostStatusHtml()}</div>
    <main class="host-main">
      ${boardHtml()}
      ${cur && q ? questionOverlayHtml(cur, q) : ''}
      ${hostToastHtml()}
    </main>
    <footer class="host-bottom">
      ${bonusStripHtml()}
      ${playersStripHtml()}
    </footer>
  </div>`;
}

function hostStatusHtml() {
  const n = playersList(room).length;
  const leader = room.players?.[room.leaderId];
  let left = '';
  if (room.status === 'lobby') {
    left = `<span class="st-chip">👋 Лобби · игроков: ${n}</span>${leader ? `<span class="st-chip picker">👑 Ведущий: ${esc(leader.name)}</span>` : ''}<span class="st-note">Сканируйте QR-код телефоном и выбирайте персонажа</span>`;
  } else if (room.status === 'playing') {
    const cur = room.current;
    const p = room.players?.[room.pickerId];
    if (!cur) {
      left = p ? `<span class="st-chip picker">🎯 Выбирает: ${avatarHtml(p.avatar, 'neutral', 'sm')} ${esc(p.name)}</span>` : '';
    } else if (cur.phase === 'open') {
      left = `<span class="st-chip">📱 Кто первый? Жмите «ЗНАЮ!» на телефонах</span>`;
    } else if (cur.phase === 'answering') {
      const b = room.players?.[cur.buzzedBy];
      if (b) left = `<span class="st-chip answering">${avatarHtml(b.avatar, 'neutral', 'sm')} ${esc(b.name)} отвечает…</span>`;
    } else {
      left = `<span class="st-chip">💡 Ответ на экране</span>`;
    }
  }
  const right = '';
  const st = gameSettings(room);
  const timeChip = room.status !== 'finished' && canManage(room, pid)
    ? `<button class="st-chip time-chip" data-act="open-settings-rules" title="Изменить время на ответ">⏱ ${Math.round(st.answerMs / 1000)} сек</button>`
    : '';
  return `<div class="st-left">${left}</div><div class="st-right">${right}${timeChip}</div>`;
}

function boardHtml() {
  const cats = categoriesFor(room);
  let html = '<div class="board">';
  for (let c = 0; c < cats.length; c++) {
    const cat = cats[c];
    html += `<div class="b-cat"><span class="b-cat-emoji">${cat.emoji}</span><span class="b-cat-name">${esc(cat.name)}</span></div>`;
  }
  for (let r = 0; r < VALUES.length; r++) {
    for (let c = 0; c < cats.length; c++) {
      const val = VALUES[r];
      const done = room.cells?.[cellKey(c, r)];
      if (done) {
        const won = done && typeof done === 'object' ? room.players?.[done.won] : null;
        html += `<div class="b-cell done">${won
          ? `<span class="b-win-ava">${avatarHtml(won.avatar, 'neutral', 'cell')}</span><span class="b-win-name">${esc(won.name)}</span>`
          : '<span class="b-win-none">✓</span>'}<span class="b-old">${val}</span></div>`;
      } else {
        html += `<div class="b-cell"><span>${val}</span></div>`;
      }
    }
  }
  html += '</div>';
  return html;
}

function questionOverlayHtml(cur, q) {
  let bottom = '';
  if (cur.phase === 'open') {
    bottom = `<div class="q-wait"><span class="pulse-dot"></span>Жмите «ЗНАЮ!» на телефоне!</div>`;
  } else if (cur.phase === 'answering') {
    const b = room.players?.[cur.buzzedBy];
    bottom = `<div class="q-answerer">${avatarHtml(b?.avatar || DEFAULT_AVATAR, 'neutral', 'xl')}<span class="q-answerer-name">${esc(b?.name || '')} отвечает…</span></div>
      <div class="timer"><div class="timer-bar" data-timer data-deadline="${cur.deadline || 0}" data-total="${cur.answerMs || ANSWER_MS}"></div></div>
      ${cur.hintUsed ? '<div class="q-hintnote">💡 Использована подсказка (−50% к призу)</div>' : ''}`;
  } else if (cur.phase === 'reveal') {
    const correctText = q.isBonus ? q.options[q.correct] : q.answers[0];
    const b = room.players?.[cur.buzzedBy];
    const avaEmo = cur.outcome === 'correct' ? 'joy' : cur.outcome === 'wrong' || cur.awarded < 0 ? 'sad' : 'neutral';
    let chip = '';
    if (cur.outcome === 'correct') {
      const w = b;
      chip = `<span class="chip ok">🎉 Верно! +${cur.awarded}${w ? ` · ${esc(w.name)}` : ''}</span>`;
    } else if (cur.outcome === 'wrong') {
      chip = `<span class="chip bad">😬 Неверно</span>`;
    } else if (cur.outcome === 'timeout') {
      chip = `<span class="chip warn">⏰ Время вышло${cur.awarded < 0 ? ` · ${cur.awarded}` : ''}</span>`;
    } else {
      chip = `<span class="chip warn">🙈 Сдались</span>`;
    }
    const last = cur.lastAnswer && (cur.outcome === 'wrong' || cur.outcome === 'correct')
      ? `<span class="chip ghost">Ответ: ${esc(cur.lastAnswer)}</span>`
      : '';
    bottom = `<div class="q-reveal">
      ${b ? `<div class="q-reveal-ava">${avatarHtml(b.avatar, avaEmo, 'lg')}</div>` : ''}
      <div class="q-reveal-label">Правильный ответ</div>
      <div class="q-reveal-answer">${esc(correctText)}</div>
      <div class="q-reveal-chips">${chip}${last}</div>
    </div>`;
  }

  const options = q.isBonus
    ? `<div class="q-options">${q.options.map((o, i) => `<div class="q-opt ${cur.phase === 'reveal' && i === q.correct ? 'correct' : ''}"><span class="opt-letter">${'АБВГ'[i] || i + 1}</span>${esc(o)}</div>`).join('')}</div>`
    : '';
  const bonusNote = q.isBonus
    ? `<div class="q-bonus-note">Вопрос придумал(а) ${esc(room.players?.[cur.bonusOwner]?.name || 'игрок')} — автор на него не отвечает</div>`
    : '';

  const qImg = q.img ? `<div class="q-img-wrap"><img class="q-img" src="${esc(q.img)}" alt="Кадр из фильма" loading="eager"></div>` : '';
  return `<div class="q-overlay ${cur.phase}">
    <div class="q-card">
      <div class="q-top">
        <span class="q-cat">${q.isBonus ? '🔒 Секретный вопрос' : `${q.emoji} ${esc(q.cat)}`}</span>
        <span class="q-price">${q.value}</span>
      </div>
      ${qImg}
      <div class="q-question">${esc(q.q)}</div>
      ${audioBoxHtml(q)}
      ${options}
      ${bonusNote}
      <div class="q-bottom">${bottom}</div>
    </div>
  </div>`;
}

function hostToastHtml() {
  const lr = room.lastResult;
  if (!lr) return '';
  const expired = store.now() - lr.at > 4500;
  return `<div class="host-toast ${expired ? 'hide' : ''}" data-toast-at="${lr.at}">
    ${avatarHtml(lr.avatar || DEFAULT_AVATAR, 'sad')}
    <span><b>${esc(lr.name)}</b>: «${esc(lr.text)}» — <b class="neg">${lr.delta}</b></span>
  </div>`;
}

function bonusStripHtml() {
  const entries = Object.entries(room.bonus || {});
  if (!entries.length) {
    if (room.status === 'lobby') {
      return `<div class="bonus-strip"><div class="bonus-title">🔒 Секретные вопросы</div><div class="bonus-empty">Игроки могут добавить свой вопрос в лобби на телефоне</div></div>`;
    }
    return '';
  }
  const cards = entries.map(([owner]) => {
    const used = room.usedBonus?.[owner];
    const p = room.players?.[owner];
    if (used) {
      const won = used && typeof used === 'object' ? room.players?.[used.won] : null;
      return `<div class="bonus-card done">${won
        ? `${avatarHtml(won.avatar, 'neutral', 'sm')}<span>${esc(won.name)}</span>`
        : '<span class="bonus-x">✓</span>'}</div>`;
    }
    return `<div class="bonus-card">${avatarHtml(p?.avatar || DEFAULT_AVATAR, 'neutral', 'sm')}<span class="bonus-name">${esc(p?.name || 'Игрок')}</span><span class="bonus-val">${BONUS_VALUE}</span></div>`;
  }).join('');
  return `<div class="bonus-strip"><div class="bonus-title">🔒 Секретные вопросы</div><div class="bonus-cards">${cards}</div></div>`;
}

function playersStripHtml() {
  const list = [...playersList(room)].sort((a, b) => (b.score || 0) - (a.score || 0));
  if (!list.length) return `<div class="players-strip"><span class="muted">Пока нет игроков</span></div>`;
  const picker = room.status === 'playing' && !room.current ? room.pickerId : null;
  return `<div class="players-strip ${plSizeClass(list.length)}" data-n="${list.length}">${list.map((p, i) => `<div class="pl-chip ${p.id === picker ? 'is-picker' : ''} ${p.id === room.current?.buzzedBy ? 'is-buzzed' : ''}">
    <span class="pl-rank">${i + 1}</span>${avatarHtml(p.avatar, currentEmotion(p.id))}<span class="pl-name">${esc(p.name)}</span><span class="pl-score">${p.score || 0}</span>
  </div>`).join('')}</div>`;
}

// Размер иконок в полосе игроков: чем больше игроков, тем они меньше.
function plSizeClass(n) {
  if (n <= 3) return 'sz-lg';
  if (n <= 6) return 'sz-md';
  if (n <= 9) return 'sz-sm';
  return 'sz-xs';
}

// Снежинки над кнопкой реванша: по одной на каждого игрока в комнате.
// Горячая голубая — ведущий и те, кто нажал «Я остаюсь»; серые — ещё не решили или вышли.
function stayCount() {
  const list = playersList(room);
  return list.filter((p) => p.id === room.leaderId || room.stay?.[p.id]).length;
}

function flakesHtml() {
  const list = playersList(room);
  const chars = ['❄', '❅', '❆'];
  return `<div class="flakes" aria-label="Готовы к реваншу: ${stayCount()} из ${list.length}">${list.map((p, i) => {
    const on = p.id === room.leaderId || room.stay?.[p.id];
    return `<span class="flake ${on ? 'on' : ''}">${chars[i % chars.length]}</span>`;
  }).join('')}</div>`;
}

function hostFinalHtml() {
  const list = [...playersList(room)].sort((a, b) => (b.score || 0) - (a.score || 0));
  const winner = list[0];
  const emos = rankEmotions(list.length);
  const leader = room.players?.[room.leaderId];
  const many = list.length > 8;
  const listCls = `final-list${many ? ' cols-2 dense' : list.length > 6 ? ' dense' : ''}`;
  return `<div class="host final-screen${many ? ' many' : ''}">
    <div class="final-head">🎉 Игра окончена! 🎉</div>
    ${winner ? `<div class="final-winner">
      <div class="final-crown">👑</div>
      ${avatarHtml(winner.avatar, 'star', 'xxl')}
      <div class="final-wname">${esc(winner.name)}</div>
      <div class="final-wscore">${winner.score || 0} очков</div>
    </div>` : ''}
    <div class="${listCls}">${list.map((p, i) => `<div class="final-row ${i === 0 ? 'first' : ''}">
      <span class="final-place">${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'}</span>
      ${avatarHtml(p.avatar, emos[i])}
      <span class="final-name">${esc(p.name)}${p.id === room.leaderId ? ' <span class="role-tag">👑 Ведущий</span>' : ''}</span>
      <span class="final-score">${p.score || 0}</span>
    </div>`).join('')}</div>
    <div class="final-rematch">
      ${flakesHtml()}
      <div class="flakes-label">Готовы к реваншу: ${stayCount()} из ${list.length}</div>
      <div class="flakes-note">${leader ? `👑 Ведущий ${esc(leader.name)} запускает реванш со своего телефона` : 'Ждём ведущего'}</div>
    </div>
    <button class="btn btn-ghost" data-act="new-game">🆕 Новая комната</button>
    <canvas id="confetti"></canvas>
  </div>`;
}

// ---------- Конфетти ----------

function stopConfetti() {
  if (confettiRAF) cancelAnimationFrame(confettiRAF);
  confettiRAF = null;
}

function startConfetti() {
  const canvas = document.getElementById('confetti');
  if (!canvas) return;
  stopConfetti();
  const ctx = canvas.getContext('2d');
  const resize = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
  resize();
  const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#ffffff'];
  const parts = Array.from({ length: 140 }, () => ({
    x: Math.random() * innerWidth,
    y: -Math.random() * innerHeight,
    w: 6 + Math.random() * 8,
    h: 8 + Math.random() * 10,
    c: colors[Math.floor(Math.random() * colors.length)],
    vy: 1.5 + Math.random() * 2.5,
    vx: -0.8 + Math.random() * 1.6,
    rot: Math.random() * Math.PI,
    vr: -0.1 + Math.random() * 0.2,
  }));
  const start = performance.now();
  const loop = (t) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const fade = Math.max(0, 1 - (t - start - 6000) / 2500);
    for (const p of parts) {
      p.x += p.vx + Math.sin((t + p.y) / 600) * 0.6;
      p.y += p.vy;
      p.rot += p.vr;
      if (p.y > canvas.height + 20) { p.y = -20; p.x = Math.random() * innerWidth; }
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (fade <= 0) { ctx.clearRect(0, 0, canvas.width, canvas.height); confettiRAF = null; return; }
    confettiRAF = requestAnimationFrame(loop);
  };
  confettiRAF = requestAnimationFrame(loop);
}

// ======================================================
// ТЕЛЕФОН ИГРОКА
// ======================================================

function renderPhone() {
  if (!room) {
    appEl.innerHTML = roomMissing ? notFoundHtml() : loadingHtml('Загружаем комнату…');
    return;
  }
  const me = room.players?.[pid];
  if (!me) {
    const sp = room.spectators?.[pid];
    if (sp) {
      appEl.innerHTML = `<div class="phone">${phoneHeaderHtml(sp)}${spectatorHtml()}</div>`;
      return;
    }
    if (room.status === 'finished') {
      appEl.innerHTML = `<div class="phone"><div class="card final-card">
        <div class="final-emoji">🎉</div>
        <h2>Игра окончена!</h2>
        <p class="sub">Эта игра уже завершилась. Попроси показать новый код комнаты на экране.</p>
        <button class="btn btn-gold" data-act="go-home">← На главную</button>
      </div></div>`;
      return;
    }
    appEl.innerHTML = joinScreenHtml();
    return;
  }
  let body = '';
  if (room.status === 'lobby') body = lobbyHtml(me);
  else if (room.status === 'finished') body = phoneFinalHtml(me);
  else body = playHtml(me);
  appEl.innerHTML = `<div class="phone">${phoneHeaderHtml(me)}${body}</div>`;
}

function phoneHeaderHtml(me) {
  return `<header class="p-head">
    <div class="p-brand"><span>🎄</span> Своя игра <span class="p-room">${esc(room.code || code)}</span></div>
    <button class="gear-btn" data-act="open-settings" title="Настройки" aria-label="Настройки">⚙️</button>
    <div class="p-me">${avatarHtml(me.avatar, currentEmotion(me.id))}<span class="p-me-name">${esc(me.name)}</span><span class="p-me-score">${me.score || 0}</span></div>
  </header>`;
}

function spectatorHtml() {
  const playing = room.status === 'playing';
  return `<main class="p-main">
    <div class="card">
      <h2>👀 Ты зритель</h2>
      <p class="sub">${playing
        ? 'Игра уже началась, поэтому ты смотришь со стороны. Когда ведущий запустит следующий раунд (реванш), ты станешь игроком, если будет место.'
        : 'Игра закончилась. Когда ведущий запустит реванш, ты станешь игроком, если будет место.'}</p>
      <p class="sub">Смотри на большой экран.</p>
      <button class="btn btn-ghost btn-sm" data-act="leave-room">Покинуть комнату</button>
    </div>
  </main>`;
}

function joinScreenHtml() {
  return `<div class="phone join-screen">
    <button class="gear-btn join-gear" data-act="open-settings" title="Настройки" aria-label="Настройки">⚙️</button>
    <div class="join-logo">🎄</div>
    <h1 class="join-title">Новогодняя<br>своя игра</h1>
    <p class="sub center">Комната <b>${esc(code)}</b>. Выбери имя и персонажа.</p>
    <label class="field-label" for="joinName">Твоё имя</label>
    <input id="joinName" class="input input-big" data-input="join-name" maxlength="16" placeholder="Например, Аня" value="${esc(ui.joinName)}" autocomplete="off">
    <div class="field-label">Персонаж: <span class="char-current" data-avatar-name>${esc(avatarName(ui.joinAvatar))}</span></div>
    <div class="avatars">${AVATAR_LIST.map((a) => `<button type="button" class="avatar-btn ${ui.joinAvatar === a.id ? 'selected' : ''}" data-act="pick-avatar" data-id="${a.id}" title="${esc(a.name)}">${avatarHtml(a.id, ui.joinAvatar === a.id ? 'joy' : 'neutral')}</button>`).join('')}</div>
    <button class="btn btn-gold btn-xl" data-act="join">Войти в игру →</button>
  </div>`;
}

function lobbyHtml(me) {
  const list = playersList(room);
  const myBonus = room.bonus?.[pid];
  let bonusBlock = '';
  if (myBonus) {
    if (ui.bonusOpen) {
      bonusBlock = bonusFormHtml(myBonus);
    } else {
      const opts = opts4(myBonus);
      bonusBlock = `<div class="my-bonus">
          <div class="my-bonus-q">${esc(myBonus.q)}</div>
          <ol class="my-bonus-opts">${opts.map((o, i) => `<li class="${i === Number(myBonus.correct) ? 'right' : ''}">${esc(o)}</li>`).join('')}</ol>
        </div>
        <div class="row gap"><button class="btn btn-soft btn-sm" data-act="bonus-edit">Изменить</button><button class="btn btn-ghost btn-sm" data-act="bonus-delete">Удалить</button></div>`;
    }
  } else if (ui.bonusOpen) {
    bonusBlock = bonusFormHtml(null);
  } else {
    bonusBlock = `<p class="sub">Придумай вопрос с четырьмя вариантами ответа. Он появится на доске как золотая карточка за ${BONUS_VALUE}. На свой вопрос ты отвечать не сможешь — зато повеселятся друзья.</p>
      <button class="btn btn-soft" data-act="bonus-new">✏️ Придумать вопрос</button>`;
  }

  const amLeader = isLeader(room, pid);
  const leader = room.players?.[room.leaderId];
  return `<main class="p-main">
    <div class="card">
      <h2>Лобби</h2>
      <p class="sub">В комнате: ${list.length} из ${MAX_PLAYERS}. Ведущий — первый зашедший игрок; он начинает игру и меняет условия. Кто зайдёт после старта, станет зрителем.</p>
      <div class="plist">${list.map((p) => `<div class="prow ${p.id === room.leaderId ? 'is-leader' : ''}">
        ${avatarHtml(p.avatar, 'neutral')}
        <span class="prow-name">${esc(p.name)}${p.id === pid ? ' <i>это ты</i>' : ''}${p.id === room.leaderId ? ' <span class="role-tag">👑 Ведущий</span>' : ''}</span>
        ${room.bonus?.[p.id] ? '<span class="prow-secret" title="Секретный вопрос добавлен">🔒</span>' : ''}
        ${amLeader && p.id !== pid ? `<button class="role-btn" data-act="make-leader" data-target="${esc(p.id)}" title="Передать права ведущего игроку ${esc(p.name)}">👑</button>` : ''}
        ${amLeader && p.id !== pid ? `<button class="x-btn" data-act="kick" data-target="${esc(p.id)}" title="Убрать игрока">✕</button>` : ''}
      </div>`).join('')}</div>
      ${amLeader ? '<p class="sub">Нажми 👑 рядом с игроком, чтобы передать права ведущего. ✕ убирает игрока из лобби.</p>' : ''}
      <div><button class="btn btn-ghost btn-sm" data-act="leave">Покинуть комнату</button></div>
    </div>
    ${amLeader
      ? '<button class="btn btn-gold btn-xl" data-act="start">🚀 Начать игру</button>'
      : `<div class="note">👑 Игру начнёт ведущий — ${esc(leader?.name || '…')}. Подготовь секретный вопрос!</div>`}
    <div class="card">
      <h2>🔒 Секретный вопрос от тебя <span class="badge">${BONUS_VALUE}</span></h2>
      ${bonusBlock}
    </div>
  </main>`;
}

function getBonusDraft(existing) {
  if (!ui.bonusDraft) {
    const opts = existing ? opts4(existing) : ['', '', '', ''];
    ui.bonusDraft = { q: existing?.q || '', options: [...opts], correct: existing ? Number(existing.correct) : 0 };
  }
  return ui.bonusDraft;
}

function bonusFormHtml(existing) {
  const d = getBonusDraft(existing);
  return `<form class="bonus-form" data-form="bonus">
    <label class="field-label" for="bq">Вопрос</label>
    <textarea id="bq" class="input" rows="2" maxlength="160" data-input="bq" placeholder="Например: что я загадал на Новый год?">${esc(d.q)}</textarea>
    <div class="field-label">Варианты <span class="muted">— нажми букву правильного</span></div>
    ${[0, 1, 2, 3].map((i) => `<div class="opt-row">
      <button type="button" class="opt-check ${d.correct === i ? 'on' : ''}" data-act="bonus-correct" data-i="${i}" title="Отметить правильный">${'АБВГ'[i]}</button>
      <input class="input" maxlength="48" data-input="bo" data-i="${i}" value="${esc(d.options[i] || '')}" placeholder="Вариант ${'АБВГ'[i]}" autocomplete="off">
    </div>`).join('')}
    <div class="row gap"><button type="submit" class="btn btn-gold">Сохранить</button><button type="button" class="btn btn-ghost" data-act="bonus-cancel">Отмена</button></div>
  </form>`;
}

function playHtml(me) {
  const cur = room.current;
  const main = cur ? questionHtml(cur, me) : pickOrWaitHtml(me);
  const lead = isLeader(room, pid)
    ? '<div class="vote-zone"><button class="link-btn" data-act="finish">🏁 Закончить игру</button></div>'
    : '';
  return `<main class="p-main">${main}${lead}</main>`;
}

function pickOrWaitHtml(me) {
  const isPicker = room.pickerId === pid;
  if (!isPicker) {
    const p = room.players?.[room.pickerId];
    return `<div class="wait-card">
      ${avatarHtml(p?.avatar || DEFAULT_AVATAR, 'neutral', 'xxl')}
      <h2>${esc(p?.name || 'Кто-то')} выбирает вопрос</h2>
      <p class="sub">Смотри на большой экран. Скоро начнётся вопрос — держи палец на кнопке «ЗНАЮ!».</p>
    </div>`;
  }
  const cats = categoriesFor(room);
  const canPass = playersList(room).length > 1;
  return `<h2 class="p-title">🎯 Твой ход!</h2>
    <p class="sub">Выбери категорию и цену вопроса.</p>
    ${cats.map((cat, ci) => `<div class="cat-block">
      <div class="cat-title">${cat.emoji} ${esc(cat.name)}</div>
      <div class="cat-vals">${VALUES.map((v, ri) => {
        const done = room.cells?.[cellKey(ci, ri)];
        if (done) {
          const won = done && typeof done === 'object' ? room.players?.[done.won] : null;
          return `<div class="val-btn done">${won ? avatarHtml(won.avatar, 'neutral', 'cell') : '✓'}</div>`;
        }
        return `<button class="val-btn" data-act="pick" data-cat="${ci}" data-row="${ri}">${v}</button>`;
      }).join('')}</div>
    </div>`).join('')}
    ${bonusPickHtml()}
    ${canPass ? '<div class="vote-zone"><button class="btn btn-ghost btn-sm" data-act="pass">Пропустить ход</button></div>' : ''}`;
}

function bonusPickHtml() {
  const entries = Object.entries(room.bonus || {}).filter(([owner]) => !room.usedBonus?.[owner]);
  if (!entries.length) return '';
  return `<div class="cat-block secret-block">
    <div class="cat-title">🔒 Секретные вопросы игроков</div>
    <div class="secret-row">${entries.map(([owner]) => {
      const p = room.players?.[owner];
      return `<button class="secret-card" data-act="pick-bonus" data-owner="${esc(owner)}">
        ${avatarHtml(p?.avatar || DEFAULT_AVATAR, 'neutral')}
        <span class="secret-name">${esc(p?.name || 'Игрок')}</span>
        <span class="secret-val">${BONUS_VALUE}</span>
      </button>`;
    }).join('')}</div>
  </div>`;
}

function questionHtml(cur, me) {
  const q = resolveQuestion(room);
  if (!q) {
    return `<div class="card"><p class="sub">Вопрос не найден. Нажми «Дальше».</p><button class="btn btn-gold" data-act="continue">Дальше →</button></div>`;
  }
  if (cur.phase === 'answering' && cur.buzzedBy === pid) {
    const k = curKey(cur);
    if (ui.answerKey !== k) { ui.answerKey = k; ui.answerDraft = ''; }
  }

  const wrongMe = !!cur.wrong?.[pid];
  const isAuthor = q.isBonus && cur.bonusOwner === pid;
  const isPicker = room.pickerId === pid;

  const head = `<div class="q-head">
    <span class="q-pill">${q.isBonus ? '🔒 Секретный вопрос' : `${q.emoji} ${esc(q.cat)}`}</span>
    <span class="q-pill price">${q.value}</span>
  </div>`;

  let optionsHtml = '';
  if (q.isBonus) {
    const reveal = cur.phase === 'reveal';
    const myTurn = cur.phase === 'answering' && cur.buzzedBy === pid;
    optionsHtml = `<div class="opts">${q.options.map((o, i) => {
      const cls = reveal && i === q.correct ? 'correct' : '';
      if (myTurn) return `<button class="opt-btn ${cls}" data-act="answer-option" data-i="${i}"><span class="opt-letter">${'АБВГ'[i]}</span>${esc(o)}</button>`;
      return `<div class="opt-btn static ${cls}"><span class="opt-letter">${'АБВГ'[i]}</span>${esc(o)}</div>`;
    }).join('')}</div>`;
  }

  let body = '';
  if (cur.phase === 'open') {
    if (wrongMe) body += `<div class="note bad">Ты уже ошибся в этом вопросе — ждём остальных.</div>`;
    else if (isAuthor) body += `<div class="note">Это твой секретный вопрос — отвечают другие 😉</div>`;
    if (!wrongMe && !isAuthor) body += `<button class="buzz-btn" data-act="buzz"><span>ЗНАЮ!</span><small>нажми первым</small></button>`;
    if (isPicker) body += `<button class="btn btn-ghost btn-sm" data-act="giveup">🙈 Не знаем — показать ответ</button>`;
  } else if (cur.phase === 'answering') {
    const timer = `<div class="timer"><div class="timer-bar" data-timer data-deadline="${cur.deadline || 0}" data-total="${cur.answerMs || ANSWER_MS}"></div></div>`;
    if (cur.buzzedBy === pid) {
      let fields = '';
      if (q.isBonus) {
        fields = `<p class="sub center">Выбери один из вариантов выше 👆</p>`;
      } else {
        fields = `<form class="answer-form" data-form="answer">
          <input class="input input-big" data-input="answer" maxlength="80" placeholder="Твой ответ…" value="${esc(ui.answerDraft)}" autocomplete="off" autocapitalize="off" spellcheck="false">
          <button class="btn btn-gold btn-xl" type="submit">Ответить</button>
        </form>`;
      }
      const hintBtn = q.hint && !cur.hintUsed && gameSettings(room).hints ? `<button class="btn btn-soft btn-sm" data-act="hint">💡 Подсказка (−50%)</button>` : '';
      const hintBox = cur.hintUsed && q.hint ? `<div class="hint-box">💡 ${esc(q.hint)}<div class="hint-note">Приз за этот вопрос уменьшен вдвое, штраф — полная цена</div></div>` : '';
      // «ЗНАЮ!» уже нажато: сдаться нельзя, ошибка или молчание дают штраф.
      body = `<div class="you-answer">${timer}${fields}${hintBox}
        ${hintBtn ? `<div class="row gap wrap">${hintBtn}</div>` : ''}
      </div>`;
    } else {
      const b = room.players?.[cur.buzzedBy];
      body = `<div class="wait-card small">
        ${avatarHtml(b?.avatar || DEFAULT_AVATAR, 'neutral', 'xl')}
        <h3>Отвечает ${esc(b?.name || '')}…</h3>
        ${timer}
      </div>`;
    }
  } else {
    const correctText = q.isBonus ? q.options[q.correct] : q.answers[0];
    const b = room.players?.[cur.buzzedBy];
    const avaEmo = cur.outcome === 'correct' ? 'joy' : cur.outcome === 'wrong' || cur.awarded < 0 ? 'sad' : 'neutral';
    let chip = '';
    if (cur.outcome === 'correct') {
      const w = b;
      chip = `<div class="res ok">🎉 Верно! <b>+${cur.awarded}</b>${w ? ` · ${esc(w.name)}` : ''}</div>`;
    } else if (cur.outcome === 'wrong') {
      chip = `<div class="res bad">😬 Неверно${cur.lastAnswer ? `: «${esc(cur.lastAnswer)}»` : ''}</div>`;
    } else if (cur.outcome === 'timeout') {
      chip = `<div class="res warn">⏰ Время вышло${cur.awarded < 0 ? ` — штраф ${cur.awarded}` : ''}</div>`;
    } else {
      chip = `<div class="res warn">🙈 Сдались — без штрафа</div>`;
    }
    body = `<div class="reveal-box">${b ? `<div class="reveal-ava">${avatarHtml(b.avatar, avaEmo, 'xl')}</div>` : ''}${chip}<div class="ans-label">Правильный ответ</div><div class="ans-text">${esc(correctText)}</div></div>
      <button class="btn btn-gold btn-xl" data-act="continue">Дальше →</button>`;
  }

  const qImg = q.img ? `<div class="q-img-wrap"><img class="q-img" src="${esc(q.img)}" alt="Кадр из фильма" loading="eager"></div>` : '';
  return `<div class="q-card-p">${head}<div class="q-text-p">${esc(q.q)}</div>${qImg}${audioBoxHtml(q)}${optionsHtml}${body}</div>`;
}

function phoneFinalHtml(me) {
  const list = [...playersList(room)].sort((a, b) => (b.score || 0) - (a.score || 0));
  const winner = list[0];
  const emos = rankEmotions(list.length);
  const amLeader = isLeader(room, pid);
  const iStay = !!room.stay?.[pid];
  const n = playersList(room).length;
  const listCls = `final-list${n > 8 ? ' dense' : ''}`;
  let actions = '';
  if (amLeader) {
    actions = `<div class="final-actions">
      ${flakesHtml()}
      <div class="flakes-label">Готовы к реваншу: ${stayCount()} из ${n}</div>
      <button class="btn btn-gold btn-xl" data-act="rematch">🔄 Перезапустить с теми же игроками</button>
      <button class="btn btn-ghost" data-act="leave-room">🚪 Выйти</button>
      <p class="sub center">Если нажать «Выйти», ведущим станет следующий игрок, который остался в комнате, — и он сможет запустить реванш.</p>
    </div>`;
  } else {
    actions = `<div class="final-actions">
      ${iStay
        ? '<div class="note ok">✋ Ты остаёшься — ждём ведущего. Если передумаешь, нажми «Выйти».</div>'
        : '<button class="btn btn-gold btn-xl" data-act="stay">✋ Я остаюсь</button>'}
      <button class="btn btn-ghost" data-act="leave-room">🚪 Выйти</button>
    </div>`;
  }
  return `<main class="p-main">
    <div class="card final-card">
      <div class="final-emoji">🎉</div>
      <h2>Игра окончена!</h2>
      ${winner ? `<div class="final-winner-line">${avatarHtml(winner.avatar, 'star', 'xl')}<span>Победитель: <b>${esc(winner.name)}</b> · ${winner.score || 0} очков</span></div>` : ''}
      <div class="${listCls}">${list.map((p, i) => `<div class="final-row ${p.id === pid ? 'me' : ''} ${i === 0 ? 'first' : ''}">
        <span class="final-place">${i + 1}</span>
        ${avatarHtml(p.avatar, emos[i])}
        <span class="final-name">${esc(p.name)}${p.id === pid ? ' <i>ты</i>' : ''}${p.id === room.leaderId ? ' <span class="role-tag">👑</span>' : ''}</span>
        <span class="final-score">${p.score || 0}</span>
      </div>`).join('')}</div>
      <p class="sub center">Спасибо за игру! 🥂</p>
    </div>
    ${actions}
  </main>`;
}

// ======================================================
// ДЕЙСТВИЯ
// ======================================================

async function doJoin() {
  const name = ui.joinName.trim();
  if (!name) { toast('Сначала напиши имя'); return; }
  const res = await dispatch({ type: 'JOIN', pid, name, avatar: ui.joinAvatar });
  if (res && res.committed) {
    localStorage.setItem('ny_name', name);
    localStorage.setItem('ny_avatar', ui.joinAvatar);
  } else {
    toast('Не получилось войти. Попробуй ещё раз.');
  }
}

function doJoinCode() {
  const c = ui.joinCode.trim().toUpperCase();
  if (c.length !== 4) { toast('Код комнаты — 4 символа с большого экрана'); return; }
  location.hash = '#/play/' + c;
}

async function doAnswer() {
  const text = ui.answerDraft.trim();
  if (!text) { toast('Напиши ответ'); return; }
  const res = await dispatch({ type: 'ANSWER', pid, text });
  if (res && res.committed) {
    ui.answerDraft = '';
    ui.answerKey = '';
  } else {
    toast('Не успел…');
  }
}

async function doSaveBonus() {
  const d = ui.bonusDraft;
  if (!d) return;
  const q = d.q.trim();
  const options = d.options.map((o) => o.trim());
  if (q.length < 3) { toast('Напиши вопрос'); return; }
  if (options.some((o) => !o)) { toast('Заполни все четыре варианта'); return; }
  const res = await dispatch({ type: 'SET_BONUS', pid, q, options, correct: d.correct });
  if (res && res.committed) {
    ui.bonusOpen = false;
    ui.bonusDraft = null;
    render();
  } else {
    toast('Не сохранилось. Попробуй ещё раз.');
  }
}

async function handleClick(el) {
  const act = el.dataset.act;
  switch (act) {
    case 'create-room':
      location.hash = '#/host';
      break;
    case 'go-home':
      location.hash = '#/';
      break;
    case 'new-game':
      location.hash = '#/host';
      break;
    case 'pick-avatar': {
      const id = resolveAvatar(el.dataset.id || el.dataset.e);
      if (id !== ui.joinAvatar) {
        ui.joinAvatar = id;
        ui.previewEmo = 'joy';
        localStorage.setItem('ny_avatar', id);
        play('select');
        const me = room?.players?.[pid];
        if (me) dispatch({ type: 'JOIN', pid, name: me.name, avatar: id });
      }
      applyAvatarSelection();
      break;
    }
    case 'open-settings':
      play('click');
      openSettings();
      break;
    case 'open-settings-rules':
      play('click');
      openSettings('rules');
      break;
    case 'close-settings':
      closeSettings();
      break;
    case 'settings-tab':
      ui.settingsTab = el.dataset.tab;
      renderSettings();
      break;
    case 'preview-emo':
      ui.previewEmo = el.dataset.emo;
      renderPreview();
      break;
    case 'set-answer-ms':
      if (!room) break;
      await dispatch({ type: 'SET_SETTINGS', pid, answerMs: Number(el.dataset.v), hints: gameSettings(room).hints, test: gameSettings(room).test });
      break;
    case 'set-hints':
      if (!room) break;
      await dispatch({ type: 'SET_SETTINGS', pid, answerMs: gameSettings(room).answerMs, hints: el.dataset.v === '1', test: gameSettings(room).test });
      break;
    case 'set-test': {
      if (!room) break;
      const next = el.dataset.v === '1';
      const st = gameSettings(room);
      if (next === st.test) break;
      // Во время игры смена вопросов — важное решение, поэтому спрашиваем подтверждение.
      if (room.status !== 'lobby' && !confirm('Ты уверен, что хочешь переключить тестовый режим во время игры? Вопросы сменятся, а текущий вопрос закроется без штрафа.')) break;
      await dispatch({ type: 'SET_SETTINGS', pid, answerMs: st.answerMs, hints: st.hints, test: next });
      break;
    }
    case 'test-sound':
      play('correct');
      break;
    case 'join':
      await doJoin();
      break;
    case 'start':
      await dispatch({ type: 'START', pid });
      break;
    case 'kick': {
      const target = el.dataset.target;
      const tp = room?.players?.[target];
      if (!tp) break;
      if (!confirm(`Убрать игрока ${tp.name} из комнаты?`)) break;
      await dispatch({ type: 'KICK', pid, target });
      break;
    }
    case 'make-leader': {
      const target = el.dataset.target;
      const tp = room?.players?.[target];
      if (!tp) break;
      if (!confirm(`Передать права ведущего игроку ${tp.name}?`)) break;
      await dispatch({ type: 'SET_LEADER', pid, target });
      break;
    }
    case 'leave':
    case 'leave-room':
      if (!confirm('Выйти из игры?')) break;
      await dispatch({ type: 'LEAVE', pid });
      location.hash = '#/';
      break;
    case 'stay':
      await dispatch({ type: 'STAY', pid });
      break;
    case 'rematch':
      await dispatch({ type: 'REMATCH', pid });
      break;
    case 'finish':
      if (!confirm('Закончить игру прямо сейчас и показать итоги?')) break;
      await dispatch({ type: 'FINISH', pid });
      break;
    case 'audio-play': {
      const elAudio = audioState.el;
      if (!elAudio) break;
      if (elAudio.ended || (elAudio.duration && elAudio.currentTime >= elAudio.duration - 0.05)) {
        try { elAudio.currentTime = 0; } catch { /* ignore */ }
      }
      elAudio.volume = Math.min(1, getVolume());
      const pr = elAudio.play();
      if (pr && pr.catch) pr.catch(() => toast('Нажми ▶ ещё раз, чтобы включить звук'));
      updateAudioUi();
      break;
    }
    case 'audio-pause':
      if (audioState.el) { audioState.el.pause(); updateAudioUi(); }
      break;
    case 'audio-stop':
      if (audioState.el) {
        audioState.el.pause();
        try { audioState.el.currentTime = 0; } catch { /* ignore */ }
        audioTick();
        updateAudioUi();
      }
      break;
    case 'bonus-new':
      ui.bonusOpen = true;
      ui.bonusDraft = null;
      render();
      break;
    case 'bonus-edit':
      ui.bonusOpen = true;
      ui.bonusDraft = null;
      render();
      break;
    case 'bonus-cancel':
      ui.bonusOpen = false;
      ui.bonusDraft = null;
      render();
      break;
    case 'bonus-delete':
      ui.bonusOpen = false;
      ui.bonusDraft = null;
      await dispatch({ type: 'CLEAR_BONUS', pid });
      break;
    case 'bonus-correct':
      if (ui.bonusDraft) {
        ui.bonusDraft.correct = Number(el.dataset.i);
        render();
      }
      break;
    case 'pick':
      await dispatch({ type: 'PICK', pid, cat: Number(el.dataset.cat), row: Number(el.dataset.row) });
      break;
    case 'pick-bonus':
      await dispatch({ type: 'PICK', pid, bonusOwner: el.dataset.owner });
      break;
    case 'pass':
      if (!confirm('Точно передать ход другому игроку?')) break;
      await dispatch({ type: 'PASS_TURN', pid });
      break;
    case 'buzz': {
      const res = await dispatch({ type: 'BUZZ', pid });
      if (res && res.committed) {
        play('buzz');
        if (navigator.vibrate) {
          try { navigator.vibrate(35); } catch { /* ignore */ }
        }
      }
      break;
    }
    case 'hint':
      await dispatch({ type: 'HINT', pid });
      break;
    case 'giveup':
      if (!confirm('Пропустить вопрос и открыть ответ? Очки не изменятся.')) break;
      await dispatch({ type: 'GIVEUP', pid });
      break;
    case 'answer-option':
      await dispatch({ type: 'ANSWER', pid, option: Number(el.dataset.i) });
      break;
    case 'continue':
      await dispatch({ type: 'CONTINUE', pid });
      break;
    case 'save-fb':
      saveFbConfig();
      break;
    default:
      break;
  }
}

function onDelegatedClick(e) {
  if (e.target.classList && e.target.classList.contains('modal-back')) { closeSettings(); return; }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  handleClick(el);
}
appEl.addEventListener('click', onDelegatedClick);
if (modalEl) modalEl.addEventListener('click', onDelegatedClick);

appEl.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form;
  if (kind === 'join-code') doJoinCode();
  else if (kind === 'answer') doAnswer();
  else if (kind === 'bonus') doSaveBonus();
});

function onDelegatedInput(e) {
  const el = e.target;
  const k = el.dataset.input;
  if (!k) return;
  if (k === 'join-code') {
    ui.joinCode = el.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (el.value !== ui.joinCode) el.value = ui.joinCode;
  } else if (k === 'join-name') {
    ui.joinName = el.value;
  } else if (k === 'answer') {
    ui.answerDraft = el.value;
  } else if (k === 'bq') {
    if (ui.bonusDraft) ui.bonusDraft.q = el.value;
  } else if (k === 'bo') {
    if (ui.bonusDraft) ui.bonusDraft.options[Number(el.dataset.i)] = el.value;
  } else if (k === 'fb-config') {
    ui.fbConfigDraft = el.value;
  } else if (k === 'volume') {
    ui.volume = Math.max(0, Math.min(100, Math.round(Number(el.value) || 0)));
    setVolume(ui.volume / 100);
    if (audioState.el) audioState.el.volume = Math.min(1, getVolume());
    const lab = modalEl && modalEl.querySelector('[data-vol-label]');
    if (lab) lab.textContent = ui.volume + '%';
  }
}
appEl.addEventListener('input', onDelegatedInput);
if (modalEl) modalEl.addEventListener('input', onDelegatedInput);

function onDelegatedChange(e) {
  if (e.target && e.target.dataset && e.target.dataset.input === 'volume') play('click');
}
appEl.addEventListener('change', onDelegatedChange);
if (modalEl) modalEl.addEventListener('change', onDelegatedChange);

// ---------- Тикер: таймеры, таймаут, скрытие тоста ----------

function tick() {
  if (!store) return;
  const now = store.now();
  document.querySelectorAll('[data-timer]').forEach((el) => {
    const dl = Number(el.dataset.deadline || 0);
    const left = Math.max(0, dl - now);
    const total = Number(el.dataset.total || ANSWER_MS) || ANSWER_MS;
    const pct = Math.min(100, Math.max(0, (left / total) * 100));
    el.style.width = pct + '%';
    const low = left < 7000;
    el.classList.toggle('low', low);
    if (el.parentElement) el.parentElement.classList.toggle('low', low);
  });

  const cur = room?.current;
  if (room && room.status === 'playing' && cur && cur.phase === 'answering' && cur.deadline) {
    const iAnswer = cur.buzzedBy === pid;
    // Отвечающий телефон присылает набранный текст. Остальные ждут его и только потом закрывают вопрос.
    if (now > cur.deadline + (iAnswer ? 300 : 1500)) {
      const k = curKey(cur) + ':' + cur.deadline;
      if (lastTimeoutKey !== k) {
        lastTimeoutKey = k;
        const text = iAnswer ? ui.answerDraft.trim() : '';
        dispatch({ type: 'TIMEOUT', pid, text }).then((res) => {
          if (iAnswer && res && res.committed) {
            ui.answerDraft = '';
            ui.answerKey = '';
          }
        });
      }
    }
  }

  document.querySelectorAll('[data-toast-at]').forEach((el) => {
    const at = Number(el.dataset.toastAt || 0);
    el.classList.toggle('hide', now - at > 4500);
  });

  audioTick();
}

// ---------- Запуск ----------

async function boot() {
  makeSnow();
  store = await createStore();
  if (store.error) toast('Firebase не подключился — включён демо-режим');
  window.addEventListener('hashchange', onRoute);
  await onRoute();
  setInterval(tick, 200);

  // QR-библиотека грузится с задержкой: когда появится — перерисуем экран.
  let tries = 0;
  const qrWait = setInterval(() => {
    tries++;
    if (typeof window.qrcode === 'function') {
      clearInterval(qrWait);
      if (isHostRoute() && room && room.status !== 'finished') render();
    } else if (tries > 25) {
      clearInterval(qrWait);
    }
  }, 300);
}

boot();
