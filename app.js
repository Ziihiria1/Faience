/* Jeux à deux — app shell. Depends on art.js (Art), engine.js (Engine), chakra-engine.js + chakra-ui.js (ChakraUI) and backend.js (Backends). */
const $ = (id) => document.getElementById(id);
const CFG = window.FAIENCE_CONFIG || {};
const BASE_TITLE = 'Jeux à deux';
const GAMES = { azul: { name: 'Faïence', from: 'Azul' }, chakra: { name: 'Chakras', from: 'Chakra' } };
const roomType = (r, g) => ((r && r.type) || (g && g.game) || 'azul');
const isCk = () => roomType(room, game) === 'chakra';
const ADJ = [['bleue', 'bleues'], ['orange', 'orange'], ['rouge', 'rouges'], ['noire', 'noires'], ['cyan', 'cyan']];
const R5 = [0, 1, 2, 3, 4];
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const tile = (k, cls = '') => (k === Engine.TOKEN ? `<span class="tile tok ${cls}">1</span>` : `<span class="tile k${k} ${cls}"></span>`);
const head = (k) => `<span class="head k${k}"></span>`; // a player's emblem
const tiles = (n, k) => `${n} tuile${n > 1 ? 's' : ''} ${ADJ[k][n > 1 ? 1 : 0]}`;
const svg = (d, sz = 20) => `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/>', '70%'),
};
const modeName = (m) => (m === 'gray' ? 'mur gris' : 'mur coloré');

function storage(get) {
  return {
    get(k, d) { try { const v = get().getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { get().setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { get().removeItem(k); } catch (e) { /* storage unavailable */ } },
  };
}
const LS = storage(() => localStorage);
const SS = storage(() => sessionStorage);
function rand(n, alpha) {
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => alpha[x % alpha.length]).join('');
}

/* ---------- Backend selection ---------- */
const cfgOK = (() => {
  const f = CFG.firebase;
  return !!(f && /^https:\/\//.test(f.databaseURL || '') && f.apiKey && !/COLLE-ICI/.test(JSON.stringify(f)));
})();
function pickBackend() {
  if (/[?&]local\b/.test(location.search)) return Backends.local();
  if (cfgOK && window.firebase) {
    try { SS.del('faience:local'); return Backends.firebase(CFG.firebase); } catch (e) { console.error(e); window.__fbInitErr = String(e.message || e); }
  }
  if (SS.get('faience:local', false)) return Backends.local();
  return null;
}
// Every network write goes through here: a 12 s limit, and errors turned into something the player can act on.
function txT(code, fn) {
  return Promise.race([backend.tx(code, fn), new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), 12000))]);
}
function netErr(e) {
  const m = String((e && (e.code || e.message)) || e || '');
  if (/timeout/i.test(m)) return 'Firebase ne répond pas. Vérifie ta connexion, et l’adresse databaseURL dans config.js.';
  if (/permission/i.test(m)) return 'Firebase refuse l’accès : colle les règles de database.rules.json dans l’onglet Règles de la Realtime Database, puis Publier.';
  return 'Connexion impossible. Vérifie le réseau et réessaie.';
}
let backend = pickBackend();
let conn = !backend || backend.kind === 'local';

/* ---------- Profiles (stored on this phone) ---------- */
let profiles = LS.get('faience:profiles', []);
// In test mode two tabs share this browser, so each tab picks its own profile.
const perTab = () => !!backend && backend.kind === 'local';
let meId = SS.get('faience:me', null) || (perTab() ? null : LS.get('faience:last', null));
if (!profiles.some((p) => p.id === meId)) meId = !perTab() && profiles.length === 1 ? profiles[0].id : null;
const me = () => profiles.find((p) => p.id === meId) || null;
function setMe(id) { meId = id; SS.set('faience:me', id); LS.set('faience:last', id); }
const roomsKey = () => 'faience:rooms:' + meId;
const histKey = () => 'faience:hist:' + meId;
const myRooms = () => LS.get(roomsKey(), []);
// Each entry keeps the last known status, so the list is right at once instead of showing a loading state.
function rememberRoom(code) { const L = myRooms(), old = L.find((r) => r.code === code); LS.set(roomsKey(), [{ ...old, code, at: Date.now() }, ...L.filter((r) => r.code !== code)].slice(0, 8)); }
function forgetRoom(code) { LS.set(roomsKey(), myRooms().filter((r) => r.code !== code)); delete ui.roomInfo[code]; }

/* ---------- Room state ---------- */
let roomCode = null;
let room;          // undefined while loading, null when the room does not exist
let game = null;   // parsed engine state of room.game
let unwatch = null;
const ui = {
  sel: null, staged: null, plan: null, planKey: null, pending: false, zoom: null, ov: null, confirmAbandon: false,
  newMode: 'color', newStart: 'rand', ...LS.get('faience:prefs', {}), rematchMode: null, joinCode: '', pname: '', pk: null,
  profileScreen: false, confirmDel: null, roomInfo: {}, seqKey: null, myTurnPrev: false, gameSel: null,
  err: null, undo: null, fold: {}, confirmClose: false,
};

const players = () => {
  const p = room && room.players;
  if (!p) return [];
  return Array.isArray(p) ? p : [p[0], p[1]];
};
const mySeat = () => players().findIndex((p) => p && p.id === meId);
const nm = (s) => (players()[s] ? players()[s].name : 'en attente');
const em = (s) => (players()[s] ? head(players()[s].k) : '<span class="tile tok">?</span>');

function resetSel() { ui.sel = null; ui.staged = null; ui.plan = null; ui.zoom = null; }

let toastTimer = null;
// opt: { label, run } adds one button, e.g. to undo. Errors tied to a field go next to that field instead (see fieldErr).
function toast(msg, opt) {
  const t = $('toast');
  const host = $('stage').hidden ? document.body : $('stage');
  if (t.parentNode !== host) host.appendChild(t);
  ui.undo = opt ? opt.run : null;
  t.innerHTML = `<span>${esc(msg)}</span>${opt ? `<button data-act="undo">${esc(opt.label)}</button>` : ''}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; ui.undo = null; }, opt ? 7000 : Math.max(3600, msg.length * 70));
}
const errHTML = (id) => (ui.err && ui.err.id === id ? `<p class="ferr" id="${id}-err" role="alert">${esc(ui.err.msg)}</p>` : '');
const errAttr = (id) => (ui.err && ui.err.id === id ? `aria-invalid="true" aria-describedby="${id}-err"` : '');
// Shows an error under its field and keeps it until the field changes.
function fieldErr(id, msg) {
  ui.err = { id, msg };
  render();
  const el = $(id);
  if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); } else { ui.err = null; toast(msg); }
}

/* ---------- Board rendering ---------- */
function boardHTML(b, o) {
  const valid = o.valid || null;
  const lines = R5.map((r) => {
    const L = b.lines[r];
    const G = o.ghostFrom ? o.ghostFrom.lines[r] : null;
    let cells = '';
    for (let i = 0; i <= r; i++) {
      if (i >= r + 1 - L.n) cells += tile(L.c, G && i < r + 1 - G.n ? 'ghost' : '');
      else cells += '<span class="slot"></span>';
    }
    let gain = '';
    const gv = o.gains ? o.gains[r] : null;
    if (gv != null) {
      gain = gv > 0
        ? `<span class="gain" style="--free:${4 - r}">+${gv}</span>`
        : `<span class="gain zero" style="--free:${4 - r}" title="Aucune case libre : ces tuiles iront au plancher">✕</span>`;
    }
    const cls = ['pline'];
    if (valid) cls.push(valid.includes(r) ? 'ok' : 'no');
    if (o.just === r) cls.push('just');
    if (o.cur === r) cls.push('cur');
    if (valid) return `<button class="${cls.join(' ')}" data-act="line" data-line="${r}" ${valid.includes(r) ? '' : 'disabled'} aria-label="Ligne ${r + 1}">${gain}${cells}</button>`;
    return `<div class="${cls.join(' ')}">${gain}${cells}</div>`;
  }).join('');

  const planned = {};
  (o.planCells || []).forEach(([r, c, k]) => (planned[r * 5 + c] = k));
  let wall = '';
  for (let r = 0; r < 5; r++) {
    let row = '';
    for (let c = 0; c < 5; c++) {
      const v = b.wall[r * 5 + c];
      const i = r * 5 + c;
      if (v >= 0) row += tile(v);
      else if (planned[i] != null) row += tile(planned[i], 'ghost');
      else if (o.cand && o.cand.r === r && o.cand.opts.includes(c)) row += `<button class="slot wcell cand" data-act="decocell" data-r="${r}" data-c="${c}" aria-label="Colonne ${c + 1}"></button>`;
      else row += `<span class="slot ${o.mode === 'color' ? 'hint k' + Engine.wallColor(r, c) : ''}"></span>`;
    }
    wall += `<div class="wrow">${row}</div>`;
  }

  const F = b.floor;
  const GF = o.ghostFrom ? o.ghostFrom.floor.length : F.length;
  let floor = '';
  for (let i = 0; i < 7; i++) {
    const inner = i < F.length ? tile(F[i], i >= GF ? 'ghost' : '') : '<span class="slot"></span>';
    floor += `<span class="fslot">${inner}<span>−${Engine.FLOOR_PEN[i]}</span></span>`;
  }
  const fcls = ['floor'];
  if (valid) fcls.push('ok');
  if (o.just === -1) fcls.push('just');
  const floorEl = valid
    ? `<button class="${fcls.join(' ')}" data-act="line" data-line="-1" aria-label="Plancher">${floor}</button>`
    : `<div class="${fcls.join(' ')}">${floor}</div>`;
  return `<div class="board ${o.size || ''}"><div class="bgrid"><div class="plines">${lines}</div><div class="wall">${wall}</div></div>${floorEl}</div>`;
}

function wallOnly(b, mode) {
  let wall = '';
  for (let r = 0; r < 5; r++) {
    let row = '';
    for (let c = 0; c < 5; c++) {
      const v = b.wall[r * 5 + c];
      row += v >= 0 ? tile(v) : `<span class="slot ${mode === 'color' ? 'hint k' + Engine.wallColor(r, c) : ''}"></span>`;
    }
    wall += `<div class="wrow">${row}</div>`;
  }
  return `<div class="board mini"><div class="wall">${wall}</div></div>`;
}

function howHTML() {
  return `<div class="how"><ol>
    <li>Touche une fabrique pour l’agrandir, puis une couleur. Au centre, touche directement une couleur : tu prends toutes ses tuiles.</li>
    <li>Touche une ligne de ton plateau, ou le plancher. Les tuiles apparaissent en pointillés.</li>
    <li><b>Valider</b> envoie le coup. <b>Annuler</b> remet tout en place.</li>
  </ol>
  <p class="muted small">Les nombres verts sur les lignes complètes donnent les points que tu marquerais si la manche s’arrêtait maintenant. Touche le nom de ton adversaire, en haut, pour voir son plateau.</p></div>`;
}

/* ---------- Portrait screens ---------- */
// Same bar on every page: back on the left, where you are, your profile on the right.
function barHTML(label, { back = '', chip = false, h1 = false } = {}) {
  const p = me();
  const T = h1 ? 'h1 tabindex="-1"' : 'span';
  return `<header class="bar">${back ? `<button class="iconbtn" data-act="back" aria-label="${back}">${ICON.back}</button>` : ''}<${T} class="bar-t">${label}</${h1 ? 'h1' : 'span'}>${chip && p ? `<button class="mechip" data-act="profile" aria-label="Profil ${esc(p.name)} : changer">${head(p.k)}<span>${esc(p.name)}</span></button>` : ''}</header>`;
}
const heroHTML = (title, sub = '') => `<div class="hero"><h1 tabindex="-1">${title}</h1>${sub}</div>`;
// The winner's points first, so the line reads as a sentence under « X gagne ».
const scoreLine = (r, s) => { const a = r.winner === -1 ? s : r.winner; return `<p class="score-line num">${r.final[a]} à ${r.final[1 - a]}</p>`; };
// A coloured card with a character. tint: t0…t4 (one per emblem), tf (Faïence), tc (Chakras).
const posterHTML = (tint, title, sub, art, cls = '') => `<section class="poster ${tint}"><div class="po-t"><h1 tabindex="-1" class="${cls}">${title}</h1>${sub}</div>${art}</section>`;
// End of a game: both characters, the winner jumping. w: seat of the winner, -1 for a tie, null when abandoned by seat q.
function endPosterHTML(title, sub, s, w, q) {
  const P = players(), k = (x) => (P[x] ? P[x].k : 0);
  const pose = (x) => (w == null ? (x === q ? 'sad' : 'stand') : w === -1 ? 'wave' : x === w ? 'win' : 'sad');
  const front = w === 0 || w === 1 ? w : s;
  return `<section class="poster duo t${k(front)}"><div class="po-t"><h1 tabindex="-1">${title}</h1>${sub}</div><div class="po-duo">${[s, 1 - s].map((x) => Art[x === front ? 'mascot' : 'plain'](k(x), pose(x))).join('')}</div></section>`;
}
const foldHTML = (id, title, body) => `<details class="card fold" data-fold="${id}" ${ui.fold[id] ? 'open' : ''}><summary><h2>${title}</h2>${ICON.next}</summary>${body}</details>`;
function setupHTML() {
  let why;
  if (window.__cfgErr) why = `Le fichier <b>config.js</b> contient une erreur et n’a pas été lu (${esc(window.__cfgErr)}). Il ne doit contenir que le bloc <code>window.FAIENCE_CONFIG = { firebase: { … } }</code>, sans lignes <code>import</code> ni <code>initializeApp</code>.`;
  else if (window.__fbInitErr) why = `Firebase refuse la configuration : ${esc(window.__fbInitErr)}. Vérifie les valeurs de <b>config.js</b>.`;
  else if (cfgOK && !window.firebase) why = 'La configuration Firebase est renseignée, mais la bibliothèque Firebase ne s’est pas chargée. Vérifie ta connexion puis recharge la page.';
  else if (CFG.firebase && !cfgOK) why = 'Le fichier <b>config.js</b> est lu mais incomplet : il manque des valeurs (apiKey, databaseURL…) ou il reste des COLLE-ICI.';
  else why = 'Pour relier vos deux téléphones, ce site a besoin d’une base Firebase gratuite. Renseigne le fichier <b>config.js</b> en suivant le README du dépôt.';
  return `${barHTML(BASE_TITLE)}${heroHTML('Configuration requise')}
  <section class="card"><p>${why}</p>
  <button class="btn" data-act="useLocal">Tester sur cet appareil (deux onglets)</button>
  <p class="small muted">Le mode test garde les parties dans ce navigateur : il ne relie pas deux téléphones.</p></section>`;
}

function profileHTML() {
  const list = profiles;
  const used = new Set(list.map((p) => p.k));
  if (ui.pk == null) ui.pk = [0, 1, 2, 3, 4].find((k) => !used.has(k)) ?? 0;
  const rows = list.map((p) => {
    if (ui.confirmDel === p.id) {
      return `<div class="prow confirm"><span>Supprimer <b>${esc(p.name)}</b> de ce téléphone, avec son bilan ?</span><div class="row"><button class="btn" data-act="delNo">Non</button><button class="btn danger" data-act="delYes" data-v="${p.id}">Supprimer</button></div></div>`;
    }
    const cur = p.id === meId;
    return `<div class="prow"><button class="pbtn" data-act="useProfile" data-v="${p.id}" aria-pressed="${cur}">${head(p.k)}<span class="pn">${esc(p.name)}</span>${cur ? '<span class="chip">Actif</span>' : ''}</button><button class="pdel" data-act="delAsk" data-v="${p.id}" aria-label="Supprimer ${esc(p.name)}">${ICON.close}</button></div>`;
  }).join('');
  const emb = [0, 1, 2, 3, 4].map((k) => `<button data-act="setPk" data-v="${k}" aria-pressed="${ui.pk === k}" aria-label="${Art.CAST[k].name}, emblème ${Art.CAST[k].col}">${head(k)}</button>`).join('');
  return `${barHTML(list.length ? 'Qui joue ?' : 'Crée ton profil', { back: me() ? 'Retour' : '', h1: true })}
  ${!list.length && ui.joinCode ? `<p class="invite">Invitation au salon <b class="mono">${esc(ui.joinCode)}</b>. La partie s’ouvre dès que ton profil est créé. Tu en as déjà un ? Ouvre plutôt l’application où tu l’as créé.</p>` : ''}
  ${list.length ? `<section class="card"><h2>Profils</h2><div class="plist">${rows}</div></section>` : ''}
  <section class="poster t${ui.pk}"><div class="po-t"><h2 class="cast">${Art.CAST[ui.pk].name}</h2><p>${Art.CAST[ui.pk].line}</p></div>${Art.mascot(ui.pk, 'wave')}</section>
  <section class="card"><h2>${list.length ? 'Nouveau profil' : 'Ton nom et ton personnage'}</h2>
    <div class="field"><label class="lbl" for="pname">Nom</label><input class="input" id="pname" maxlength="18" autocomplete="off" enterkeyhint="done" placeholder="Ex. Camille" value="${esc(ui.pname)}" ${errAttr('pname')}>${errHTML('pname')}</div>
    <div class="field"><span class="lbl">Personnage</span><div class="emb">${emb}</div></div>
    <button class="btn primary" data-act="createProfile">Créer le profil</button>
    <p class="small muted">Le profil reste sur ce téléphone. Ton adversaire crée le sien sur son téléphone.</p>
  </section>`;
}

const RANK = { mine: 0, theirs: 1, waiting: 2, err: 3, full: 4, over: 5 };
// type: only that game, or null for all. done: finished games instead of current ones.
function roomsListHTML(type, done) {
  const list = myRooms().map(({ code, info }) => {
    if (!ui.roomInfo[code]) fetchRoomInfo(code, info);
    return { code, ...ui.roomInfo[code] };
  }).filter((r) => !r.gone && (!type || !r.type || r.type === type) && (r.status === 'over') === !!done);
  if (!list.length) return '';
  list.sort((a, b) => (RANK[a.status] ?? 3) - (RANK[b.status] ?? 3));
  const rows = list.map((r) => {
    const opp = r.opp && r.status !== 'waiting' ? `Contre ${esc(r.opp)}` : `Salon <span class="mono">${r.code}</span>`;
    const st = {
      waiting: 'Personne n’a encore rejoint', mine: 'À toi de jouer', theirs: 'À son tour de jouer', over: 'Terminée : score et revanche', full: 'Salon complet', err: 'État inconnu : pas de connexion',
    }[r.status] || 'Chargement…';
    const g = r.type && !type ? `${GAMES[r.type].name} · ` : '';
    return `<div class="gamerow ${r.status === 'mine' ? 'mine' : ''}"><button class="go" data-act="resume" data-v="${r.code}"><span class="mini-art ${r.type === 'chakra' ? 'ck' : 'az'}">${r.type === 'chakra' ? '<span class="gem g0"></span>' : head(1)}</span><span class="gr-t"><b>${opp}</b><span>${g}${st}</span></span>${ICON.next}</button><button class="pdel" data-act="forget" data-v="${r.code}" aria-label="Retirer de la liste : ${r.opp ? 'contre ' + esc(r.opp) : 'salon ' + r.code}">${ICON.close}</button></div>`;
  }).join('');
  return `<section class="rooms"><h2>${done ? 'Parties terminées' : 'Parties en cours'}</h2>${rows}</section>`;
}

// Reads a room's status for the lists. Keeps showing the previous status while it loads.
function fetchRoomInfo(code, prev) {
  const mine = meId;
  const save = (info) => {
    if (meId !== mine) return;
    const same = JSON.stringify(info) === JSON.stringify(ui.roomInfo[code]);
    ui.roomInfo[code] = info;
    if (info.status !== 'err') LS.set(roomsKey(), myRooms().map((r) => (r.code === code ? { ...r, info } : r)));
    if (!same) render();
  };
  if (!ui.roomInfo[code]) ui.roomInfo[code] = prev || {};
  backend.get(code).then((r) => {
    if (meId !== mine) return;
    if (!r) { forgetRoom(code); ui.roomInfo[code] = { gone: true }; render(); return; }
    let g = null;
    try { g = JSON.parse(r.game); } catch (e) { /* unreadable */ }
    const P = Array.isArray(r.players) ? r.players : [r.players && r.players[0], r.players && r.players[1]];
    const s = P.findIndex((p) => p && p.id === meId);
    const opp = s >= 0 && P[1 - s] ? P[1 - s].name : (s < 0 && P[0] ? P[0].name : '');
    let status = 'theirs';
    if (!P[1]) status = s === 0 ? 'waiting' : 'full';
    else if (s < 0) status = 'full';
    else if (!g || g.status === 'over') status = 'over';
    else if (isMineIn(g, s, roomType(r, g))) status = 'mine';
    save({ status, opp, type: roomType(r, g) });
  }).catch(() => save({ ...(ui.roomInfo[code] || {}), status: 'err' }));
}
function refreshRooms() { if (backend && me() && !roomCode && !document.hidden) myRooms().forEach((r) => fetchRoomInfo(r.code, r.info)); }

function historyHTML() {
  const h = LS.get(histKey(), []).filter((x) => (x.game || 'azul') === ui.gameSel);
  if (!h.length) return '';
  const by = {};
  h.forEach((x) => {
    const r = by[x.opp.name] || (by[x.opp.name] = { w: 0, l: 0, t: 0, n: 0, k: x.opp.k });
    r.n++; r[x.res]++;
  });
  const tallies = Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([opp, r]) => `<div class="tally"><div><div class="big">${r.w}</div><div class="small">${esc(me().name)}</div></div><div class="muted small">${r.t ? `${r.t} nul${r.t > 1 ? 's' : ''}` : '–'}</div><div><div class="big">${r.l}</div><div class="small">${esc(opp)}</div></div></div>`).join('');
  const list = h.slice(0, 5).map((x) => {
    const date = new Date(x.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    const res = x.res === 't' ? 'Égalité' : x.res === 'w' ? 'Victoire' : 'Défaite';
    return `<div class="it"><span>${date} · contre ${esc(x.opp.name)} · <b>${res}</b></span><span class="num">${x.my} – ${x.their}</span></div>`;
  }).join('');
  return `<section class="card"><div class="card-h"><h2>Ton bilan</h2><span class="muted small">${h.length} partie${h.length > 1 ? 's' : ''}</span></div>${tallies}<div class="hist">${list}</div></section>`;
}

const seg = (key, label, opts) => `<div class="seg" role="group" aria-label="${label}" style="--n:${opts.length}">${opts.map(([v, l]) => `<button data-act="set" data-key="${key}" data-v="${v}" aria-pressed="${ui[key] === v}">${l}</button>`).join('')}</div>`;

function statusLine() {
  return backend.kind === 'local'
    ? '<div class="banner-warn"><b>Mode test.</b> Les salons restent dans ce navigateur : impossible de jouer entre deux téléphones dans ce mode. <button class="link" data-act="leaveLocal">Quitter le mode test</button></div>'
    : `<p class="netline ${conn ? 'ok' : ''}"><span class="dot"></span>${conn ? 'Connecté au serveur de jeu' : 'Connexion au serveur de jeu…'}</p>`;
}

function chooserHTML() {
  const card = (v, tint, id, line) => `<button class="gamecard ${tint}" data-act="pickGame" data-v="${v}"><span class="gtxt"><b>${GAMES[v].name}</b><span>${line}</span></span>${Art[id]()}<span class="gfoot"><span>D’après ${GAMES[v].from}</span>${Art.mark(id)}</span></button>`;
  return `${barHTML(BASE_TITLE, { chip: true })}
  ${statusLine()}
  ${roomsListHTML(null)}
  ${heroHTML('À quoi jouez-vous ?')}
  <div class="gamecards">
    ${card('azul', 'tf', 'faience', 'Fabriques, tuiles et mur de palais')}
    ${card('chakra', 'tc', 'chakras', 'Énergies, méditation et harmonie')}
  </div>
  ${joinCard('Le code ouvre le bon jeu automatiquement.')}`;
}
const joinCard = (help) => `<section class="join tj">${Art.mark('ticket')}<h2>Rejoindre une partie</h2><div class="field"><label class="lbl" for="jcode">Code ou lien reçu</label>
    <div class="joinrow"><input class="input mono code-in" id="jcode" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="ABCDE" value="${esc(ui.joinCode)}" ${errAttr('jcode')}><button class="btn" data-act="join" ${ui.pending ? 'disabled' : ''}>Rejoindre</button></div>${errHTML('jcode') || (help ? `<p class="small">${help}</p>` : '')}</div></section>`;

function lobbyHTML() {
  const ckGame = ui.gameSel === 'chakra';
  const opts = ckGame ? '' : `<div class="field"><span class="lbl">Mur</span>${seg('newMode', 'Mur', [['color', 'Coloré'], ['gray', 'Gris']])}
      <p class="small muted">${ui.newMode === 'gray' ? 'Tu choisis la case de chaque tuile. Une couleur au plus par ligne et par colonne.' : 'Chaque couleur a sa case imprimée sur le mur.'}</p></div>`;
  return `${barHTML('', { back: 'Changer de jeu', chip: true })}
  ${posterHTML(ckGame ? 'tc' : 'tf', GAMES[ui.gameSel].name, `<p>${ckGame ? 'Harmonise cinq chakras avant l’autre' : 'Pose tes carreaux, évite la casse'}</p>`, Art[ckGame ? 'chakras' : 'faience'](), 'name')}
  ${statusLine()}
  ${roomsListHTML(ui.gameSel)}
  <section class="card"><h2>Nouvelle partie</h2>
    ${opts}
    <div class="field"><span class="lbl">Qui commence</span>${seg('newStart', 'Qui commence', [['me', 'Moi'], ['them', 'L’autre'], ['rand', 'Au hasard']])}</div>
    <button class="btn primary" data-act="createRoom" ${ui.pending ? 'disabled' : ''}>${ui.pending ? 'Création…' : 'Créer le salon'}</button>
    <p class="small muted">Tu obtiens un code à 5 caractères à donner à ton adversaire.</p>
  </section>
  ${joinCard('')}
  ${foldHTML('rules', 'Comment jouer', `${ckGame ? chakraHowHTML() : howHTML()}<p class="small muted">La partie se joue téléphone à l’horizontale. Si la rotation automatique est bloquée, l’écran se tourne tout seul : tourne ton téléphone vers la gauche.</p>`)}
  ${historyHTML()}
  ${roomsListHTML(ui.gameSel, true)}`;
}

function chakraHowHTML() {
  return `<div class="how"><ol>
    <li><b>Recevoir :</b> 1 à 3 énergies de couleurs différentes dans un même courant du Maya (si le courant a une énergie noire, tu dois la prendre), posées toutes ensemble dans les bulles de Bhagya ou sur un chakra (avec un jeton Inspiration dans l’encoche).</li>
    <li><b>Canaliser :</b> pose un jeton Inspiration sur une action libre et fais tous ses déplacements. Chaque traversée demande une place libre ; les chakras harmonisés sont sautés.</li>
    <li><b>Méditer :</b> récupère tes jetons posés sur les actions et prends un jeton Méditation : tu découvres en secret la valeur de plénitude de ce chakra.</li>
  </ol><p class="muted small">Pas plus de 3 énergies d’une même couleur (hors noires) : au-delà, l’adversaire choisit celle qui retourne au sac. Fin quand un joueur harmonise 5 chakras, tour terminé. Points : valeur de chaque chakra harmonisé (1 à 4), 1 par énergie noire apaisée dans la Terre, +2 pour le plus de chakras harmonisés alignés depuis le rouge.</p></div>`;
}

function waitingHTML() {
  const url = roomURL();
  const label = isCk() ? GAMES.chakra.name : `${GAMES.azul.name} · ${modeName(game.mode)}`;
  return `${barHTML(label, { back: 'Retour, le salon reste ouvert' })}
  <section class="poster duo t${me().k}"><div class="po-t"><h1 tabindex="-1">En attente de ton adversaire</h1></div><div class="po-duo">${Art.mascot(me().k, 'wave')}${Art.ghost().replace('class="art ', 'class="art low ')}</div></section>
  <section class="card center-card"><span class="lbl">Code du salon</span><div class="bigcode" role="img" aria-label="Code ${roomCode.split('').join(' ')}">${[...roomCode].map((c) => `<span class="cc">${c}</span>`).join('')}</div>
    <div class="row"><button class="btn primary" data-act="share">Partager le lien</button><button class="btn" data-act="copyCode">Copier le code</button></div>
    <p class="small muted selall">${esc(url)}</p></section>
  <section class="card"><p>Le plus simple : envoie le lien. Il ouvre directement cette partie. Sinon, donne le code, à taper dans <b>Rejoindre une partie</b>.</p>
    <p class="small muted">La partie démarre toute seule dès que l’autre a rejoint. Tu peux quitter cette page : tu la retrouveras dans « Parties en cours ».</p>
    ${ui.confirmClose
      ? `<div class="prow confirm"><span><b>Fermer le salon ?</b> Le code et le lien envoyés ne marcheront plus.</span><div class="row"><button class="btn" data-act="closeNo">Garder</button><button class="btn danger solid" data-act="cancelRoom">Fermer</button></div></div>`
      : '<button class="btn danger" data-act="closeAsk">Fermer le salon</button>'}</section>`;
}

function resultHTML() {
  if (isCk()) return ChakraUI.resultHTML();
  const d = game;
  const s = Math.max(0, mySeat());
  const o = 1 - s;
  const t = room.tally || {};
  let card, head_;
  if (d.result && d.result.abandoned) {
    head_ = endPosterHTML('Partie abandonnée', '', s, null, d.result.by);
    card = `<section class="card"><p>${d.result.by === s ? 'Tu as abandonné' : esc(cap(nm(d.result.by))) + ' a abandonné'} la partie en manche ${d.round}.</p></section>`;
  } else {
    const r = d.result;
    const head = r.winner === -1 ? 'Égalité parfaite' : r.winner === s ? 'Tu as gagné' : `${cap(nm(r.winner))} gagne`;
    const tie = r.tieBreak && r.winner !== -1 ? '<p class="small">Égalité de points, départagée au nombre de lignes complètes.</p>' : '';
    const B = r.bonus;
    const row = (label, f) => `<tr><td>${label}</td><td>${f(s)}</td><td>${f(o)}</td></tr>`;
    head_ = endPosterHTML(esc(head), scoreLine(r, s) + tie, s, r.winner);
    card = `<section class="card"><h2>Détail du score</h2><div class="walls2"><div>${wallOnly(d.boards[s], d.mode)}<span class="small">${esc(nm(s))}</span></div><div>${wallOnly(d.boards[o], d.mode)}<span class="small">${esc(nm(o))}</span></div></div>
    <table class="sum"><thead><tr><th></th><th>${esc(nm(s))}</th><th>${esc(nm(o))}</th></tr></thead><tbody>
    ${row('Points en jeu', (x) => B[x].before)}
    ${row('Lignes ×2', (x) => '+' + B[x].rows * 2)}
    ${row('Colonnes ×7', (x) => '+' + B[x].cols * 7)}
    ${row('Couleurs ×10', (x) => '+' + B[x].colors * 10)}
    ${row('Total', (x) => r.final[x])}</tbody></table></section>`;
  }
  if (!ui.rematchMode) ui.rematchMode = d.mode;
  const tl = `<div class="tally"><div><div class="big">${t['w' + s] || 0}</div><div class="small">${esc(nm(s))}</div></div><div class="muted small">${t.t ? `${t.t} nul${t.t > 1 ? 's' : ''}` : 'dans ce salon'}</div><div><div class="big">${t['w' + o] || 0}</div><div class="small">${esc(nm(o))}</div></div></div>`;
  const canPlay = mySeat() >= 0;
  return `${barHTML(`${GAMES.azul.name} · partie ${d.gameNo || 1}`, { back: 'Quitter le salon' })}${head_}
  <section class="card">${tl}
    ${canPlay ? `<div class="field"><span class="lbl">Mur de la revanche</span>${seg('rematchMode', 'Mur de la revanche', [['color', 'Coloré'], ['gray', 'Gris']])}</div>
    <button class="btn primary" data-act="rematch" ${ui.pending ? 'disabled' : ''}>Revanche</button>
    <p class="small muted">${esc(cap(nm(1 - (d.firstSeat ?? 0))))} commencera. La revanche démarre aussi chez ton adversaire.</p>` : ''}
    <button class="btn" data-act="home">Quitter le salon</button></section>
  ${card}`;
}

function fullHTML() {
  return `${barHTML(`Salon ${roomCode}`, { back: 'Retour' })}${heroHTML('Salon complet')}
  <section class="card"><p>Deux joueurs ont déjà rejoint ce salon, et ton profil n’en fait pas partie. Si c’est ta partie, choisis le bon profil.</p>
  <button class="btn primary" data-act="profile">Changer de profil</button></section>`;
}

/* ---------- Game stage (landscape) ---------- */
const OPP_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.6" fill="currentColor"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="13" y="13" width="8" height="8" rx="1.6" fill="currentColor"/></svg>';

// Player badges at the top of both games. The opponent's one opens their board.
function pillHTML(x, { turn, score, unit, act: a }) {
  const mine = x === mySeat();
  const inner = `${em(x)}${turn ? '<span class="tm" aria-hidden="true"></span>' : ''}<span class="pn">${mine ? 'Toi' : esc(nm(x))}</span><b class="num">${score}</b>`;
  const cls = `pill ${turn ? 'turn' : ''}`;
  return mine
    ? `<div class="${cls}" role="group" aria-label="Toi : ${unit}${turn ? ', à toi de jouer' : ''}">${inner}</div>`
    : `<button class="${cls} opp" data-act="${a}" aria-label="Voir le plateau de ${esc(nm(x))} : ${unit}${turn ? ', en train de jouer' : ''}">${inner}${OPP_ICON}</button>`;
}
const MENU_BTN = `<button class="iconbtn" data-act="menu" aria-label="Menu de la partie">${ICON.menu}</button>`;
const CLOSE_BTN = `<button class="iconbtn" data-act="closeOv" aria-label="Fermer">${ICON.close}</button>`;
const dlg = (kind, label, cls, body, dismiss = 'closeOv') => `<div class="ov" data-k="${kind}" ${dismiss ? `data-act="${dismiss}"` : ''}><div class="ovp ${cls}" role="dialog" aria-modal="true" aria-label="${label}" tabindex="-1" data-act="noop">${body}</div></div>`;

function decoState(d, my) {
  const b = d.boards[my];
  const key = roomCode + ':' + d.gameNo + ':' + d.round + ':' + my;
  if (ui.planKey !== key || !ui.plan) { ui.plan = [undefined, undefined, undefined, undefined, undefined]; ui.planKey = key; }
  const w = b.wall.slice();
  const cells = [], gains = [null, null, null, null, null];
  let cand = null;
  for (const r of R5) {
    const L = b.lines[r];
    if (L.n !== r + 1) continue;
    if (ui.plan[r] === undefined) {
      const opts = Engine.grayOptions(w, r, L.c);
      if (!opts.length) { ui.plan[r] = -1; gains[r] = 0; continue; }
      cand = { r, opts };
      break;
    }
    if (ui.plan[r] >= 0) { w[r * 5 + ui.plan[r]] = L.c; cells.push([r, ui.plan[r], L.c]); gains[r] = Engine.scoreAt(w, r, ui.plan[r]); } else gains[r] = 0;
  }
  return { cand, cells, gains };
}

function myBoardHTML(d, my, active) {
  const b = d.boards[my];
  let view = b, ghostFrom = null, valid = null, gains = null, cand = null, planCells = null, cur = null, proj = '';
  if (d.status === 'play') {
    if (ui.staged) {
      view = Engine.clone(b);
      const lid = [0, 0, 0, 0, 0];
      if (ui.staged.src === 'c' && d.tokenInCenter) Engine.addFloor(view, lid, Engine.TOKEN);
      Engine.placeOnBoard(view, lid, ui.staged.color, Engine.countIn(d, ui.staged.src, ui.staged.color), ui.staged.line);
      ghostFrom = b;
    }
    if (active && ui.sel) valid = R5.filter((r) => Engine.canPlace(b, r, ui.sel.color));
    const p = Engine.projection(view, d.mode);
    gains = p.gains;
    const wallPts = p.gains.reduce((a, v) => a + (v || 0), 0);
    proj = `<div class="proj"><span>Fin de manche : ${d.mode === 'gray' ? 'jusqu’à ' : ''}<b>+${wallPts}</b>${p.rawPenalty ? `, plancher <b>−${p.rawPenalty}</b>` : ''}</span><span>→ <b>${Math.max(0, b.score + p.total)}</b></span></div>`;
  } else if (d.status === 'decorate' && !(d.deco && d.deco[my])) {
    const st = decoState(d, my);
    gains = st.gains; cand = st.cand; planCells = st.cells; cur = st.cand ? st.cand.r : null;
    proj = `<div class="proj"><span>Tuiles posées : <b>+${st.gains.reduce((a, v) => a + (v || 0), 0)}</b></span><span>plancher déduit ensuite</span></div>`;
  }
  return `<section class="gcard plateau" id="myboard"><div class="gh"><span class="eyebrow">Manche ${d.round} · ${modeName(d.mode)}</span><span class="num"><b>${b.score}</b> pts</span></div>${boardHTML(view, { mode: d.mode, ghostFrom, valid, gains, cand, planCells, cur })}${proj}</section>`;
}

const groups = (f) => [...new Set(f)].map((k) => tiles(f.filter((x) => x === k).length, k)).join(', ');
function sourcesHTML(d, active) {
  const fabs = d.factories.map((f, i) => {
    const inner = f.map((k) => {
      const sel = ui.sel && ui.sel.src === 'f' + i && ui.sel.color === k;
      const dim = ui.sel && ui.sel.src === 'f' + i && !sel;
      return `<span class="pick ${sel ? 'sel' : ''} ${dim ? 'dim' : ''}">${tile(k)}</span>`;
    }).join('');
    return `<button class="fab" data-act="zoom" data-i="${i}" ${f.length ? '' : 'disabled'} aria-label="Fabrique ${i + 1} : ${f.length ? groups(f) : 'vide'}"><span class="lbl">${i + 1}</span>${inner}</button>`;
  }).join('');
  let centre = '';
  if (d.tokenInCenter) centre += `<span class="ctok ${ui.sel && ui.sel.src === 'c' ? 'sel' : ''}" role="img" aria-label="Jeton premier joueur, pour qui prend au centre en premier">${tile(Engine.TOKEN)}</span>`;
  // One button per colour: a player always takes every tile of that colour, and it gives a thumb-sized target.
  centre += [0, 1, 2, 3, 4].map((k) => {
    const n = d.center.filter((x) => x === k).length;
    if (!n) return '';
    const sel = ui.sel && ui.sel.src === 'c' && ui.sel.color === k;
    const dim = ui.sel && ui.sel.src === 'c' && !sel;
    return `<button class="cgrp ${sel ? 'sel' : ''} ${dim ? 'dim' : ''}" data-act="pick" data-src="c" data-k="${k}" ${active ? '' : 'disabled'} aria-pressed="${!!sel}" aria-label="Centre : ${tiles(n, k)}">${tile(k)}<b class="num">${n}</b></button>`;
  }).join('');
  if (!d.center.length) centre += '<span class="empty">Centre vide</span>';
  return `<div class="fabs">${fabs}</div><div class="centre" role="group" aria-label="Centre">${centre}</div>`;
}

// Always present, so nothing below moves when a turn ends.
function lastStripHTML(d, my) {
  const L = d.last;
  if (d.status !== 'play') return `<div class="last idle"><span>Fin de la manche ${d.round}</span></div>`;
  if (!L || L.round !== d.round) return `<div class="last idle"><span>Manche ${d.round} : ${d.turn === my ? 'tu commences' : esc(nm(d.turn)) + ' commence'}</span></div>`;
  const src = L.src === 'c' ? 'du centre' : `de F${+L.src.slice(1) + 1}`;
  const dest = L.line >= 0 ? `ligne ${L.line + 1}` : 'plancher';
  const extra = (L.over && L.line >= 0 ? ` (+${L.over} plancher)` : '') + (L.tookToken ? ', jeton 1er' : '');
  const txt = `${tile(L.color)}<span><b>${L.seat === my ? 'Toi' : esc(nm(L.seat))}</b> : ${tiles(L.count, L.color)} ${src} → ${dest}${extra}</span>`;
  return L.seat === my ? `<div class="last idle">${txt}</div>` : `<button class="last" data-act="opp">${txt}</button>`;
}

// While it is the other player's turn: send them a reminder through the phone's share sheet. Both games use it.
const nudgeHTML = (x) => `<div class="row"><button class="btn nudge" data-act="nudge">Prévenir ${esc(nm(x))}</button></div>`;
const roomURL = () => location.origin + location.pathname + '#' + roomCode;
async function shareLink(text, copyText, copied) {
  if (navigator.share) {
    try { await navigator.share({ title: BASE_TITLE, text, url: roomURL() }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  copy(copyText, copied);
}

function actionHTML(d, s) {
  const opp = nm(1 - s);
  const offline = conn ? '' : '<p class="msg warn">Hors ligne : reconnexion en cours…</p>';
  if (d.status === 'play') {
    if (d.turn !== s) return `${offline}<p class="msg muted">Au tour de ${esc(opp)}.</p>${nudgeHTML(1 - s)}`;
    if (!ui.sel) return `${offline}<p class="msg"><b class="you">À toi</b> Touche une fabrique ou une couleur du centre.</p>`;
    const n = Engine.countIn(d, ui.sel.src, ui.sel.color);
    if (!ui.staged) return `${offline}<p class="msg">${tiles(n, ui.sel.color)} : touche une ligne ou le plancher.</p><div class="row"><button class="btn" data-act="cancel">Annuler</button></div>`;
    const line = ui.staged.line;
    const room_ = line >= 0 ? line + 1 - d.boards[s].lines[line].n : 0;
    const over = line >= 0 ? Math.max(0, n - room_) : n;
    const dest = line >= 0 ? `ligne ${line + 1}${over ? `, ${over} au plancher` : ''}` : 'plancher';
    return `${offline}<p class="msg">${tiles(n, ui.staged.color)} → ${dest}</p><div class="row"><button class="btn" data-act="cancel">Annuler</button><button class="btn primary" data-act="confirm" ${ui.pending ? 'disabled' : ''}>${ui.pending ? 'Envoi…' : 'Valider'}</button></div>`;
  }
  if (d.status === 'decorate') {
    if (d.deco && d.deco[s]) return `${offline}<p class="msg muted">Mur envoyé. ${esc(cap(opp))} place encore ses tuiles.</p>${nudgeHTML(1 - s)}`;
    const st = decoState(d, s);
    if (st.cand) return `${offline}<p class="msg">Ligne ${st.cand.r + 1} : touche une case encadrée du mur.</p><div class="row"><button class="btn" data-act="decoReset">Recommencer</button></div>`;
    return `${offline}<p class="msg">Placement terminé.</p><div class="row"><button class="btn" data-act="decoReset">Recommencer</button><button class="btn primary" data-act="decoSubmit" ${ui.pending ? 'disabled' : ''}>${ui.pending ? 'Envoi…' : 'Valider le mur'}</button></div>`;
  }
  return '';
}

function zoomOV(d, active) {
  const i = ui.zoom;
  const f = d.factories[i];
  const pick = (k) => {
    const sel = ui.sel && ui.sel.src === 'f' + i && ui.sel.color === k;
    return `<button class="pick ${sel ? 'sel' : ''}" data-act="pick" data-src="f${i}" data-k="${k}" ${active ? '' : 'disabled'} aria-label="${ADJ[k][0]}">${tile(k)}</button>`;
  };
  const counts = [...new Set(f)].map((k) => tiles(f.filter((x) => x === k).length, k)).join(' · ');
  return `<div class="ov zoom" data-k="zoom" data-act="closeOv" role="dialog" aria-modal="true" aria-label="Fabrique ${i + 1}" tabindex="-1"><div class="zcap"><b>Fabrique ${i + 1}</b><span>${active ? 'Touche une couleur pour la prendre' : 'Ce n’est pas ton tour'}</span><span class="small">${counts}</span><span class="zclose">Touche en dehors pour fermer</span></div>
  <div class="zfab" data-act="noop">${f.map(pick).join('')}</div></div>`;
}

function oppOV(d, my) {
  const o = 1 - my;
  const L = d.last;
  const just = L && L.round === d.round && L.seat === o ? L.line : null;
  return dlg('opp', `Plateau de ${esc(nm(o))}`, 'plateau oppv', `
    <div class="gh"><span class="whoami sm">${em(o)}<b>${esc(nm(o))}</b></span><span class="num"><b>${d.boards[o].score}</b> pts</span>${CLOSE_BTN}</div>
    ${boardHTML(d.boards[o], { mode: d.mode, just, size: 'opp' })}
    ${just != null ? '<p class="small">Encadré orange : son dernier coup.</p>' : ''}`);
}

// Shared by both games.
function menuOV() {
  const ck = isCk();
  const row = (a, t, sub, cls = '', icon = ICON.next) => `<button class="mrow ${cls}" data-act="${a}"><span><b>${t}</b><span>${sub}</span></span>${icon}</button>`;
  const body = ui.confirmAbandon
    ? `<p>La partie s’arrête pour vous deux, sans vainqueur. Tu confirmes ?</p><div class="row"><button class="btn" data-act="abandonNo">Continuer la partie</button><button class="btn danger solid" data-act="abandonYes">Abandonner</button></div>`
    : `${row('rules', 'Règles et commandes', 'Comment jouer un tour')}
      ${row('home', 'Quitter l’écran de jeu', 'La partie est gardée, tu la reprends quand tu veux')}
      ${ck ? `<button class="mrow" data-act="signs" role="switch" aria-checked="${!!ui.signs}"><span><b>Signes sur les énergies</b><span>Un symbole par couleur, pour mieux les distinguer</span></span><span class="sw" aria-hidden="true"></span></button>` : ''}
      ${row('abandon', 'Abandonner la partie', 'Fin immédiate pour vous deux', 'danger')}`;
  return dlg('menu', 'Menu de la partie', 'menu', `<div class="card-h"><h2>${ui.confirmAbandon ? 'Abandonner ?' : 'Menu'}</h2><span class="small muted">Salon <span class="mono">${roomCode}</span></span>${CLOSE_BTN}</div>${body}`);
}
function rulesOV() {
  return dlg('rules', 'Règles et commandes', 'menu rules', `<div class="card-h"><button class="iconbtn" data-act="back" aria-label="Retour au menu">${ICON.back}</button><h2>Règles et commandes</h2>${CLOSE_BTN}</div>${isCk() ? ChakraUI.howHTML() : howHTML()}`);
}

function summaryOV(d, my) {
  const rs = d.roundSummary;
  const o = 1 - my;
  const col = (s) => ({ wall: rs.seats[s].gains.reduce((a, v) => a + (v || 0), 0), pen: rs.seats[s].penalty, end: rs.seats[s].end });
  const a = col(my), b = col(o);
  return dlg('summary', `Fin de la manche ${rs.round}`, '', `
    <h2>Fin de la manche ${rs.round}</h2>
    <table class="sum"><thead><tr><th></th><th>${esc(nm(my))}</th><th>${esc(nm(o))}</th></tr></thead><tbody>
    <tr><td>Tuiles posées</td><td>+${a.wall}</td><td>+${b.wall}</td></tr>
    <tr><td>Plancher</td><td>−${a.pen}</td><td>−${b.pen}</td></tr>
    <tr><td>Score</td><td>${a.end}</td><td>${b.end}</td></tr></tbody></table>
    <button class="btn primary" data-act="closeSummary">Commencer la manche ${d.round}</button>`, 'closeSummary');
}

function stageHTML() {
  if (isCk()) return ChakraUI.stageHTML();
  const d = game;
  const s = mySeat();
  const o = 1 - s;
  const active = conn && !ui.pending;
  const turn = d.status === 'play' ? d.turn : -1;
  const pill = (x) => pillHTML(x, { turn: turn === x, score: d.boards[x].score, unit: `${d.boards[x].score} points`, act: 'opp' });
  const src = d.status === 'play'
    ? sourcesHTML(d, active && d.turn === s)
    : `<div class="decohelp"><h2>Décoration du mur</h2><p class="small">Mur gris : pour chaque ligne complète, de haut en bas, touche la case où poser la tuile. Une couleur ne peut apparaître qu’une fois par ligne et par colonne.</p></div>`;
  let ov = '';
  if (ui.zoom != null && d.status === 'play' && d.factories[ui.zoom] && d.factories[ui.zoom].length) ov = zoomOV(d, active && d.turn === s);
  else if (ui.ov === 'opp') ov = oppOV(d, s);
  else if (ui.ov === 'menu') ov = menuOV();
  else if (ui.ov === 'rules') ov = rulesOV();
  else if (ui.ov === 'summary' && d.roundSummary) ov = summaryOV(d, s);
  return `<h1 class="sr">Partie de ${GAMES.azul.name}</h1><div class="g-left">${myBoardHTML(d, s, active)}</div>
  <div class="g-right">
    <div class="g-top">${pill(s)}${pill(o)}${MENU_BTN}</div>
    ${lastStripHTML(d, s)}
    <div class="g-src">${src}</div>
    <div class="g-act">${actionHTML(d, s)}</div>
  </div>${ov}`;
}

/* ---------- Render ---------- */
function screen() {
  if (!backend) return 'setup';
  if (!me() || ui.profileScreen) return 'profile';
  if (!roomCode) return ui.gameSel ? 'lobby' : 'chooser';
  if (room === undefined || !game) return 'loading';
  const s = mySeat();
  if (s < 0) return 'full';
  if (!players()[1]) return 'waiting';
  if (game.status === 'over') return 'result';
  return 'game';
}

// Replaces an area's content only when it changed, and keeps focus, caret and scroll across the swap.
const domKey = (el) => (el && el.dataset && el.dataset.act ? JSON.stringify({ ...el.dataset }) : null);
function setHTML(host, html) {
  if (host.__html === html) return;
  const ae = host.contains(document.activeElement) ? document.activeElement : null;
  const id = ae && ae.id, key = domKey(ae);
  const caret = ae && ae.tagName === 'INPUT' ? [ae.selectionStart, ae.selectionEnd] : null;
  const kind = (h) => { const o = h.querySelector('.ov'); return o ? o.dataset.k : null; };
  const before = kind(host);
  const scrolls = ['.g-src', '.ovp'].map((q) => { const e = host.querySelector(q); return [q, e ? e.scrollTop : 0]; });
  host.innerHTML = html;
  host.__html = html;
  const after = kind(host);
  const ov = host.querySelector('.ov');
  if (ov && after === before) ov.classList.add('still');
  scrolls.forEach(([q, y]) => { const e = y && (q !== '.ovp' || after === before) && host.querySelector(q); if (e) e.scrollTop = y; });
  // An open overlay owns the screen: everything behind it is out of reach for taps, Tab and screen readers.
  if (ov) [...ov.parentNode.children].forEach((e) => { if (e !== ov) e.inert = true; });
  const find = (k) => k && [...host.querySelectorAll('[data-act]')].find((e) => domKey(e) === k && !e.disabled && !e.closest('[inert]'));
  let to = id ? $(id) : find(key);
  if (after && after !== before) { if (!before) ui.opener = key; to = ov.matches('[role=dialog]') ? ov : ov.querySelector('[role=dialog]'); }
  else if (before && !after) { to = find(ui.opener) || null; ui.opener = null; }
  if (to) {
    to.focus({ preventScroll: true });
    if (caret && to.tagName === 'INPUT') { try { to.setSelectionRange(caret[0], caret[1]); } catch (e) { /* not a text field */ } }
  }
}

function render() {
  const sc = screen();
  const page = $('page'), stage = $('stage');
  const inGame = sc === 'game';
  document.body.classList.toggle('in-game', inGame);
  page.hidden = inGame;
  stage.hidden = !inGame;
  const host = inGame ? stage : document.body;
  if ($('toast').parentNode !== host) host.appendChild($('toast'));
  if (inGame) {
    setHTML(page, '');
    stage.classList.toggle('ck', isCk());
    setHTML($('stage-in'), stageHTML());
    layoutStage();
    if (ui.lastScreen !== 'game') rotateHint();
  } else {
    setHTML($('stage-in'), '');
    const html = {
      setup: setupHTML, profile: profileHTML, chooser: chooserHTML, lobby: lobbyHTML, waiting: waitingHTML, result: resultHTML, full: fullHTML,
      loading: () => `${barHTML(`Salon ${roomCode}`, { back: 'Retour' })}<p class="muted pad" role="status">Connexion au salon…</p><p class="small late">La connexion est lente. Tu peux attendre ici, ou revenir en arrière : la partie est gardée.</p>`,
    }[sc]();
    setHTML(page, `<main class="wrap">${html}</main>`);
    if (ui.lastScreen && ui.lastScreen !== sc) {
      window.scrollTo(0, 0);
      const h = page.querySelector('h1');
      if (h) h.focus({ preventScroll: true });
    }
  }
  ui.lastScreen = sc;
  // The phone's status bar takes the colour of what is under it.
  const bar = getComputedStyle(inGame ? stage : document.body).backgroundColor;
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { if (m.content !== bar) m.content = bar; });
  syncHistory();
}

// When rotation is locked the stage is drawn sideways: say so, the first few times.
function rotateHint() {
  if (window.innerHeight <= window.innerWidth) return;
  const n = LS.get('faience:rothint', 0);
  if (n >= 3) return;
  LS.set('faience:rothint', n + 1);
  toast('Tourne ton téléphone vers la gauche.');
}

/* ---------- Back button ---------- */
// The browser history mirrors what is open, so the phone's back button or gesture closes the last thing
// opened (overlay, selection, game, lobby) instead of leaving the app.
let histDepth = 0, histWait = null;
function navStack() {
  const st = [];
  if (ui.gameSel) st.push('lobby');
  if (backend && ui.profileScreen && me()) st.push('profile');
  if (roomCode) {
    st.push('room');
    if (ui.confirmClose && screen() === 'waiting') st.push('confirm');
    if (screen() === 'game') {
      const ck = isCk();
      if (ck ? ChakraUI.busy() : ui.sel) st.push('sel');
      if (ui.ov || ui.zoom != null || (ck && ChakraUI.overlay())) st.push('ov');
      if (ui.ov === 'rules') st.push('rules');
    }
  }
  return st;
}
// Closes the last thing opened. Changes state only; the caller renders.
function stepBack() {
  const top = navStack().pop();
  if (top === 'rules') ui.ov = 'menu';
  else if (top === 'ov') { if (ui.ov === 'summary') summarySeen(); ui.ov = null; ui.zoom = null; ui.confirmAbandon = false; ChakraUI.closeOverlays(); }
  else if (top === 'sel') { ui.sel = null; ui.staged = null; ChakraUI.cancel(); }
  else if (top === 'confirm') ui.confirmClose = false;
  else if (top === 'room') closeRoom();
  else if (top === 'profile') { ui.profileScreen = false; ui.confirmDel = null; }
  else if (top === 'lobby') ui.gameSel = null;
}
function syncHistory() {
  if (histWait) return;
  const d = navStack().length;
  try {
    while (histDepth < d) history.pushState({ d: ++histDepth }, '');
    if (histDepth > d) {
      // go() is asynchronous: nothing else touches the history until its popstate arrives.
      histWait = setTimeout(() => { histWait = null; histDepth = (history.state && history.state.d) || 0; syncHistory(); }, 500);
      history.go(d - histDepth);
    }
  } catch (e) { /* history unavailable */ }
}
window.addEventListener('popstate', (e) => {
  histDepth = (e.state && e.state.d) || 0;
  if (histWait) { clearTimeout(histWait); histWait = null; syncHistory(); return; }
  for (let i = 0; i < 8 && navStack().length > histDepth; i++) stepBack();
  render();
});

// The game is laid out in landscape. When the browser stays in portrait (rotation lock), the stage is
// rotated 90° so the player simply turns the phone to the left.
function layoutStage() {
  const st = $('stage');
  if (st.hidden) return;
  const w = window.innerWidth, h = window.innerHeight;
  const rot = h > w;
  const SW = rot ? h : w, SH = rot ? w : h;
  st.classList.toggle('rot', rot);
  st.style.width = SW + 'px';
  st.style.height = SH + 'px';
  st.style.transform = rot ? `translateX(${w}px) rotate(90deg)` : 'none';
  const cs = getComputedStyle(st);
  const AW = SW - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const AH = SH - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  st.style.setProperty('--AW', AW + 'px');
  st.style.setProperty('--AH', AH + 'px');
  st.classList.toggle('short', AH < 330);
}
let layoutTimer = null;
function relayout() { layoutStage(); clearTimeout(layoutTimer); layoutTimer = setTimeout(layoutStage, 250); }
window.addEventListener('resize', relayout);
window.addEventListener('orientationchange', relayout);

/* ---------- Room lifecycle ---------- */
function openRoom(code) {
  closeRoom();
  roomCode = code;
  room = undefined;
  game = null;
  rememberRoom(code);
  SS.set('faience:open', { code, gameSel: ui.gameSel });
  resetSel();
  unwatch = backend.watch(code, onRoom, () => toast('Connexion au salon perdue. Recharge la page.'));
  render();
}
function closeRoom() {
  if (unwatch) unwatch();
  if (roomCode) { SS.del('faience:open'); delete ui.roomInfo[roomCode]; }
  unwatch = null; roomCode = null; room = undefined; game = null;
  ChakraUI.closeOverlays(); ChakraUI.reset();
  resetSel();
  ui.ov = null; ui.zoom = null; ui.rematchMode = null; ui.confirmAbandon = false; ui.confirmClose = false; ui.myTurnPrev = false;
  document.title = BASE_TITLE;
}
function goHome() { closeRoom(); render(); refreshRooms(); }

function onRoom(r) {
  if (!r) {
    const code = roomCode;
    forgetRoom(code);
    closeRoom();
    toast(`Le salon ${code} n’existe plus.`);
    render();
    return;
  }
  room = r;
  try { game = JSON.parse(r.game); } catch (e) { game = null; }
  if (!game) { render(); return; }
  const key = roomCode + ':' + game.gameNo + ':' + game.seq;
  if (key !== ui.seqKey) { ui.seqKey = key; ui.sel = null; ui.staged = null; ui.zoom = null; ui.confirmAbandon = false; ChakraUI.reset(); ChakraUI.autoOverlay(); }
  const s = mySeat();
  const rs = game.roundSummary;
  const sumKey = `faience:sum:${roomCode}:${game.gameNo}:${rs && rs.round}`;
  if (s >= 0 && game.status === 'play' && rs && rs.round === game.round - 1 && !SS.get(sumKey, false) && !ui.ov) ui.ov = 'summary';
  if (game.status === 'over') ui.ov = null;
  recordHistory();
  notifyTurn();
  render();
}

function recordHistory() {
  const s = mySeat();
  if (s < 0 || !game || game.status !== 'over' || !game.result || game.result.abandoned) return;
  const key = roomCode + ':' + (game.gameNo || 1);
  const h = LS.get(histKey(), []);
  if (h.some((x) => x.key === key)) return;
  const o = 1 - s, w = game.result.winner;
  const P = players();
  h.unshift({ key, game: roomType(room, game), at: game.endedAt || Date.now(), mode: game.mode, opp: { name: P[o].name, k: P[o].k }, my: game.result.final[s], their: game.result.final[o], res: w === -1 ? 't' : w === s ? 'w' : 'l' });
  LS.set(histKey(), h.slice(0, 200));
}

function isMineIn(g, s, type) {
  if (!g || s < 0) return false;
  if (type === 'chakra') return ChakraUI.isMine(g, s);
  return (g.status === 'play' && g.turn === s) || (g.status === 'decorate' && !(g.deco && g.deco[s]));
}
function notifyTurn() {
  const s = mySeat();
  const mine = !!players()[1] && isMineIn(game, s, roomType(room, game));
  if (mine && !ui.myTurnPrev) { $('live').textContent = 'À toi de jouer.'; try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* unsupported */ } }
  if (!mine) $('live').textContent = '';
  ui.myTurnPrev = mine;
  document.title = mine ? '● À toi · ' + BASE_TITLE : BASE_TITLE;
}

// Runs fn(room, parsedGame) inside a transaction. fn returns the room to write or throws to abort.
async function roomTx(fn) {
  if (ui.pending) return false;
  ui.pending = true;
  render();
  let err = null, res = null;
  try {
    res = await txT(roomCode, (cur) => {
      err = null;
      if (!cur) return cur;
      try { return fn(cur, JSON.parse(cur.game)); } catch (e) { err = e.message || String(e); return undefined; }
    });
  } catch (e) { err = netErr(e); }
  ui.pending = false;
  if (err) toast(err);
  else if (res && res.committed && !res.room) toast('Ce salon n’existe plus.');
  render();
  return !!(res && res.committed && res.room && !err);
}

function writeGame(cur, st, prev) {
  st.seq = (prev.seq || 0) + 1;
  st.gameNo = prev.gameNo || 1;
  st.firstSeat = prev.firstSeat ?? 0;
  if (st.status === 'over' && prev.status !== 'over') {
    st.endedAt = Date.now();
    if (st.result && !st.result.abandoned) {
      const t = Object.assign({ w0: 0, w1: 0, t: 0 }, cur.tally || {});
      if (st.result.winner === -1) t.t += 1; else t['w' + st.result.winner] += 1;
      cur.tally = t;
    }
  }
  cur.game = JSON.stringify(st);
  cur.updatedAt = Date.now();
  return cur;
}

/* ---------- Actions ---------- */
async function createRoom() {
  const p = me();
  const startSeat = ui.newStart === 'me' ? 0 : ui.newStart === 'them' ? 1 : (Math.random() < 0.5 ? 0 : 1);
  const type = ui.gameSel || 'azul';
  const st = type === 'chakra' ? ChakraUI.newGame(startSeat) : Engine.newGame({ mode: ui.newMode, startSeat });
  Object.assign(st, { seq: 1, gameNo: 1, firstSeat: startSeat });
  ui.pending = true;
  render();
  for (let i = 0; i < 5; i++) {
    const code = rand(5, ALPHA);
    let res;
    try {
      res = await txT(code, (cur) => (cur ? undefined : {
        v: 1, code, type, createdAt: Date.now(), updatedAt: Date.now(),
        players: [{ id: p.id, name: p.name, k: p.k }], game: JSON.stringify(st), tally: { w0: 0, w1: 0, t: 0 },
      }));
    } catch (e) {
      ui.pending = false; toast(netErr(e)); render(); return;
    }
    if (res.committed) { ui.pending = false; openRoom(code); return; }
  }
  ui.pending = false;
  toast('Impossible de créer un salon. Réessaie.');
  render();
}

async function joinRoom(raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 5 || ![...code].every((c) => ALPHA.includes(c))) { fieldErr('jcode', 'Le code fait 5 lettres ou chiffres, sans I, O, 0 ni 1. Vérifie-le auprès de ton adversaire.'); return; }
  const p = me();
  let err = null, res = null;
  ui.pending = true;
  render();
  try {
    res = await txT(code, (cur) => {
      err = null;
      if (!cur) return cur;
      const P = Array.isArray(cur.players) ? cur.players : [cur.players && cur.players[0], cur.players && cur.players[1]];
      if ((P[0] && P[0].id === p.id) || (P[1] && P[1].id === p.id)) return undefined;
      if (P[1]) { err = 'Ce salon a déjà ses deux joueurs. Si c’est ta partie, ouvre-la depuis l’application où tu as créé ton profil.'; return undefined; }
      cur.players = [P[0], { id: p.id, name: p.name, k: p.k }];
      cur.updatedAt = Date.now();
      return cur;
    });
  } catch (e) { err = netErr(e); }
  ui.pending = false;
  if (err) { ui.joinCode = code; fieldErr('jcode', err); return; }
  if (!res || !res.room) { ui.joinCode = code; fieldErr('jcode', `Aucun salon ${code}. Vérifie le code, ou demande à ton adversaire s’il est toujours ouvert.`); return; }
  ui.joinCode = ''; ui.err = null;
  openRoom(code);
}

function commitMove() {
  const mv = { ...ui.staged };
  const seq = game.seq;
  const s = mySeat();
  roomTx((cur, g) => {
    if (g.seq !== seq) throw new Error('La partie a changé entre-temps. Rejoue ton coup.');
    return writeGame(cur, Engine.applyMove(g, s, mv), g);
  });
}

function summarySeen() {
  const rs = game && game.roundSummary;
  if (rs) SS.set(`faience:sum:${roomCode}:${game.gameNo}:${rs.round}`, true);
}
ui.signs = LS.get('faience:signs', false);
function applySigns() { document.body.classList.toggle('signs', !!ui.signs); }
applySigns();

const act = {
  noop() {},
  back() { stepBack(); render(); },
  undo() { const f = ui.undo; ui.undo = null; $('toast').hidden = true; if (f) f(); },
  rules() { ui.ov = 'rules'; render(); },
  signs() { ui.signs = !ui.signs; LS.set('faience:signs', ui.signs); applySigns(); render(); },
  useLocal() {
    SS.set('faience:local', true);
    backend = Backends.local();
    backend.onConn((c) => { conn = c; });
    if (!SS.get('faience:me', null)) meId = null;
    boot2();
  },
  leaveLocal() { SS.del('faience:local'); location.href = location.pathname; },
  setPk(el) { ui.pk = +el.dataset.v; render(); },
  createProfile() {
    const name = ui.pname.trim().replace(/\s+/g, ' ').slice(0, 18);
    if (!name) { fieldErr('pname', 'Donne un nom au profil.'); return; }
    if (profiles.some((p) => p.name.toLowerCase() === name.toLowerCase())) { fieldErr('pname', 'Un profil porte déjà ce nom sur ce téléphone.'); return; }
    const p = { id: 'p_' + rand(14, 'abcdefghijklmnopqrstuvwxyz0123456789'), name, k: ui.pk ?? 0, createdAt: Date.now() };
    profiles = [...profiles, p];
    LS.set('faience:profiles', profiles);
    setMe(p.id);
    ui.pname = ''; ui.pk = null; ui.profileScreen = false; ui.roomInfo = {};
    render();
    window.scrollTo(0, 0);
    afterProfile();
  },
  useProfile(el) { setMe(el.dataset.v); ui.profileScreen = false; ui.roomInfo = {}; ui.confirmDel = null; closeRoom(); render(); afterProfile(); },
  profile() { closeRoom(); ui.profileScreen = true; ui.confirmDel = null; ui.err = null; render(); },
  delAsk(el) { ui.confirmDel = el.dataset.v; render(); },
  delNo() { ui.confirmDel = null; render(); },
  delYes(el) {
    const id = el.dataset.v;
    profiles = profiles.filter((p) => p.id !== id);
    LS.set('faience:profiles', profiles);
    LS.del('faience:rooms:' + id);
    LS.del('faience:hist:' + id);
    if (meId === id) { meId = null; SS.del('faience:me'); LS.del('faience:last'); }
    ui.confirmDel = null;
    render();
  },
  set(el) {
    ui[el.dataset.key] = el.dataset.v;
    LS.set('faience:prefs', { newMode: ui.newMode, newStart: ui.newStart });
    render();
  },
  createRoom() { if (!ui.pending) createRoom(); },
  join() { if (!ui.pending) joinRoom(ui.joinCode); },
  resume(el) { openRoom(el.dataset.v); },
  forget(el) {
    const code = el.dataset.v, before = myRooms(), info = ui.roomInfo[code];
    forgetRoom(code);
    render();
    toast(`Salon ${code} retiré de la liste.`, { label: 'Annuler', run: () => { LS.set(roomsKey(), before); ui.roomInfo[code] = info; render(); } });
  },
  home() { goHome(); },
  share() { return shareLink(`Rejoins ma partie de ${GAMES[roomType(room, game)].name} : code ${roomCode}`, roomURL(), 'Lien copié.'); },
  copyCode() { copy(roomCode, 'Code copié.'); },
  closeAsk() {
    ui.confirmClose = true;
    render();
    const b = document.querySelector('[data-act=closeNo]');
    if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
  },
  closeNo() { ui.confirmClose = false; render(); },
  nudge() {
    const text = `${me().name} : à toi de jouer à ${GAMES[roomType(room, game)].name} (salon ${roomCode}).`;
    return shareLink(text, `${text} ${roomURL()}`, 'Rappel copié. Colle-le à ton adversaire.');
  },
  async cancelRoom() {
    const code = roomCode;
    let res;
    try { res = await txT(code, (cur) => { if (!cur) return cur; const P = Array.isArray(cur.players) ? cur.players : [cur.players[0], cur.players[1]]; return P[1] ? undefined : null; }); } catch (e) { toast(netErr(e)); return; }
    if (res.committed) { forgetRoom(code); goHome(); toast('Salon fermé.'); } else toast('Ton adversaire vient de rejoindre : la partie commence.');
  },
  zoom(el) { ui.zoom = +el.dataset.i; ui.ov = null; render(); },
  pick(el) {
    const src = el.dataset.src, k = +el.dataset.k;
    const fromZoom = ui.zoom != null;
    if (!fromZoom && ui.sel && ui.sel.src === src && ui.sel.color === k) { ui.sel = null; ui.staged = null; } else { ui.sel = { src, color: k }; ui.staged = null; }
    ui.zoom = null;
    render();
  },
  line(el) { if (!ui.sel) return; ui.staged = { ...ui.sel, line: +el.dataset.line }; render(); },
  cancel() { ui.sel = null; ui.staged = null; render(); },
  confirm() { if (ui.staged && !ui.pending) commitMove(); },
  decocell(el) { ui.plan[+el.dataset.r] = +el.dataset.c; render(); },
  decoReset() { ui.plan = null; render(); },
  decoSubmit() {
    const s = mySeat(), round = game.round, gameNo = game.gameNo;
    const plan = (ui.plan || []).map((x) => (x === undefined ? null : x));
    while (plan.length < 5) plan.push(null);
    roomTx((cur, g) => {
      if (g.status !== 'decorate' || g.round !== round || g.gameNo !== gameNo) throw new Error('Cette manche a déjà été décomptée.');
      const st = Engine.clone(g);
      st.deco = st.deco || {};
      st.deco[s] = plan;
      if (st.deco[0] && st.deco[1]) Engine.finishRound(st);
      return writeGame(cur, st, g);
    }).then((ok) => { if (ok) ui.plan = null; });
  },
  opp() { ui.ov = 'opp'; ui.zoom = null; render(); },
  menu() { ui.ov = 'menu'; ui.zoom = null; ui.confirmAbandon = false; render(); },
  closeOv() { ui.ov = null; ui.zoom = null; ui.confirmAbandon = false; ChakraUI.closeOverlays(); render(); },
  pickGame(el) { ui.gameSel = el.dataset.v; ui.err = null; render(); },
  closeSummary() { summarySeen(); ui.ov = null; render(); },
  abandon() { ui.confirmAbandon = true; render(); },
  abandonNo() { ui.confirmAbandon = false; render(); },
  abandonYes() {
    const s = mySeat();
    ui.ov = null;
    ChakraUI.closeOverlays();
    roomTx((cur, g) => {
      if (g.status === 'over') throw new Error('La partie est déjà terminée.');
      const st = JSON.parse(JSON.stringify(g));
      st.status = 'over';
      st.result = { abandoned: true, by: s };
      return writeGame(cur, st, g);
    });
  },
  rematch() {
    const mode = ui.rematchMode || game.mode;
    roomTx((cur, g) => {
      if (g.status !== 'over') throw new Error('La revanche a déjà commencé.');
      const first = 1 - (g.firstSeat ?? 0);
      const st = roomType(cur, g) === 'chakra' ? ChakraUI.newGame(first) : Engine.newGame({ mode, startSeat: first });
      Object.assign(st, { seq: 1, gameNo: (g.gameNo || 1) + 1, firstSeat: first });
      cur.game = JSON.stringify(st);
      cur.updatedAt = Date.now();
      return cur;
    }).then(() => { ui.rematchMode = null; });
  },
};

Object.assign(act, ChakraUI.actions);

async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch (e) { toast('Copie impossible ici. À recopier : ' + text); }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = act[el.dataset.act];
  if (fn) fn(el);
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t) return;
  if (ui.err && ui.err.id === t.id && t.id !== 'jcode') ui.err = null;
  if (t.id === 'pname') { ui.pname = t.value; if (t.hasAttribute('aria-invalid')) render(); }
  if (t.id === 'jcode') {
    // A pasted invitation link (or the whole shared message) works too.
    const link = /#([A-Za-z0-9]{5})\b/.exec(t.value);
    const v = (link ? link[1] : t.value).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (v !== t.value) t.value = v;
    ui.joinCode = v;
    if (ui.err && ui.err.id === 'jcode') { ui.err = null; render(); }
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ['ov', 'rules', 'sel', 'confirm'].includes(navStack().pop())) { stepBack(); render(); }
  if (e.key === 'Enter' && e.target && e.target.id === 'pname') { e.preventDefault(); act.createProfile(); }
  if (e.key === 'Enter' && e.target && e.target.id === 'jcode') { e.preventDefault(); act.join(); }
});

document.addEventListener('toggle', (e) => { const k = e.target.dataset && e.target.dataset.fold; if (k) ui.fold[k] = e.target.open; }, true);

/* ---------- Boot ---------- */
histDepth = (history.state && history.state.d) || 0;
const hashCode = (() => {
  const m = /^#([A-Za-z0-9]{5})$/.exec(location.hash || '');
  return m ? m[1].toUpperCase() : null;
})();
if (hashCode) {
  ui.joinCode = hashCode;
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { /* ignore */ }
}
function afterProfile() {
  if (ui.joinCode && hashCode && ui.joinCode === hashCode && backend) { const c = ui.joinCode; ui.joinCode = ''; joinRoom(c); }
}
// After a reload, or when the phone dropped the tab in the background, go straight back to the open game.
function boot2() {
  const open = SS.get('faience:open', null);
  if (open && me() && !hashCode) { ui.gameSel = open.gameSel || null; openRoom(open.code); return; }
  render();
  if (me()) afterProfile();
}
window.addEventListener('hashchange', () => { if (/^#[A-Za-z0-9]{5}$/.test(location.hash)) location.reload(); });
document.addEventListener('visibilitychange', refreshRooms);
setInterval(refreshRooms, 20000);
if (backend) backend.onConn((c) => { const was = conn; conn = c; if (was !== c) render(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) refreshRooms(); });
boot2();
