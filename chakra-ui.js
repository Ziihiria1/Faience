/* Chakras — game screen. Loaded before app.js; uses the shell's globals (game, roomTx, writeGame, nm, em…) only at call time. */
const ChakraUI = (() => {
  const C = Chakra;
  const NAMES = ['violet', 'indigo', 'bleu clair', 'vert', 'jaune', 'orange', 'rouge', 'noir'];
  // energies are feminine: "une énergie verte", "des énergies vertes"
  const EF = ['violette', 'indigo', 'bleu clair', 'verte', 'jaune', 'orange', 'rouge', 'noire'];
  const EFP = ['violettes', 'indigo', 'bleu clair', 'vertes', 'jaunes', 'orange', 'rouges', 'noires'];
  const SANSKRIT = ['Sahasrara', 'Ajna', 'Vishuddha', 'Anahata', 'Manipura', 'Svadhisthana', 'Muladhara'];
  const MEANING = ['Spiritualité', 'Intuition', 'Communication', 'Amour', 'Discernement', 'Créativité', 'Courage'];
  const ACT_LABEL = ['3 × ↓1', '↓2 + ↓1', '↓3', '↑2', '2 × ↑1', '↓1 + ↑1', '↓1 ou ↑1', 'Terre → bulle'];
  const ACT_DESC = [
    'Descendre trois énergies d’un chakra chacune.',
    'Descendre une énergie de deux chakras, et une autre d’un chakra.',
    'Descendre une énergie de trois chakras.',
    'Remonter une énergie de deux chakras.',
    'Remonter deux énergies d’un chakra chacune.',
    'Descendre une énergie d’un chakra, et en remonter une autre d’un chakra.',
    'Descendre ou remonter une énergie d’un chakra.',
    'Remettre une énergie apaisée dans la boîte, et prendre l’énergie de ton choix dans le sac pour une bulle de Bhagya.',
  ];
  const where = (p) => (p === C.BUB ? 'les bulles' : p === C.TERRE ? 'la Terre' : `le chakra ${NAMES[p]}`);
  const fresh = () => ({ mode: null, cells: [], target: null, action: null, moves: [], pick: null, swapColor: null, medColor: null, exSel: null, ov: null, confirmAbandon: false });
  let ck = fresh();
  const reset = () => { const ov = ck.ov; ck = fresh(); if (ov === 'opp') ck.ov = ov; };

  const gem = (c, cls = '') => `<span class="gem g${c} ${cls}" role="img" aria-label="énergie ${EF[c]}"></span>`;
  const isMine = (g, s) => s >= 0 && g.status === 'play' && (g.pendingBy >= 0 ? g.pendingBy === s : g.turn === s);

  /* ---------- Previews ---------- */
  function movePreview(b0) {
    const b = C.clone(b0), moved = {};
    for (const m of ck.moves) C.stepInPlace(b, m, moved);
    return { b, moved };
  }
  // Directions the picked energy may take now, keeping the rest of the action possible.
  function optionsFor(b, moved, rest, pos, color) {
    const here = pos === C.BUB ? b.bubbles.filter((c) => c === color).length : b.chakras[pos].filter((c) => c === color).length;
    if (here - (moved[pos + ':' + color] || 0) < 1) return [];
    const out = [];
    const ds = [...new Set(rest.flatMap((s) => (s === 'pm' ? [1, -1] : [s])))];
    for (const d of ds) {
      const b2 = C.clone(b), m2 = { ...moved };
      if (!C.stepInPlace(b2, { pos, color, d }, m2)) continue;
      let i = rest.indexOf(d);
      if (i < 0) i = rest.indexOf('pm');
      const r2 = rest.slice(0, i).concat(rest.slice(i + 1));
      if (C.feasible(b2, r2, m2)) out.push(d);
    }
    return out;
  }
  const dirLabel = (d) => (d > 0 ? `Descendre de ${d}` : `Monter de ${-d}`);

  /* ---------- Board ---------- */
  // o: { mine, known (bool: show my plénitude values), dest: Set, preview row, gemOk(pos,color), picked, exColor, exSel }
  function boardHTML(b, o = {}) {
    const g = (pos, c, extra = '') => {
      if (o.exColor != null && c === o.exColor) {
        const sel = o.exSel && o.exSel.pos === pos ? 'sel' : '';
        return `<button class="gem g${c} pick ${sel} ${extra}" data-act="ckExPick" data-pos="${pos}" data-color="${c}" aria-label="Retirer cette énergie ${EF[c]}"></button>`;
      }
      if (o.gemOk && o.gemOk(pos, c)) {
        const sel = o.picked && o.picked.pos === pos && o.picked.color === c ? 'sel' : '';
        return `<button class="gem g${c} pick ${sel} ${extra}" data-act="ckGem" data-pos="${pos}" data-color="${c}" aria-label="Déplacer une énergie ${EF[c]} depuis ${where(pos)}"></button>`;
      }
      return gem(c, extra);
    };
    const slots = (arr, n, pos) => {
      let h = '';
      for (let i = 0; i < n; i++) h += i < arr.length ? g(pos, arr[i]) : '<span class="gslot"></span>';
      return h;
    };
    const rowTag = (key, inner, cls, label) => (o.dest && o.dest.has(key)
      ? `<button class="ckrow ${cls} dest ${o.chosen === key ? 'chosen' : ''}" data-act="ckDest" data-t="${key}" aria-label="Poser sur ${label}">${inner}</button>`
      : `<div class="ckrow ${cls} ${o.chosen === key ? 'chosen' : ''}">${inner}</div>`);
    let h = rowTag('b', `<span class="notch"></span><span class="bubbles" title="Bulles de Bhagya">${slots(b.bubbles, 3, C.BUB)}</span><span></span>`, 'bub', 'les bulles de Bhagya');
    for (let i = 0; i < 7; i++) {
      const harm = C.harmonized(b, i);
      const notchTok = b.notch[i] || (o.notchPreview === i);
      const medHas = b.med.includes(i);
      const val = medHas && o.known ? `<span class="pv">${game.karma[i]}</span>` : '';
      const med = medHas ? `<span class="medtok c${i}" title="Jeton Méditation ${NAMES[i]}">${val || '<span class="eye">◉</span>'}</span>` : '<span class="medtok none"></span>';
      h += rowTag(String(i), `<span class="notch">${notchTok ? `<span class="insp ${o.notchPreview === i ? 'ghost' : ''}" title="Jeton Inspiration"></span>` : ''}</span>
        <span class="ring c${i} ${harm ? 'harm' : ''}" title="${SANSKRIT[i]} · ${MEANING[i]}">${slots(b.chakras[i], 3, i)}</span>${med}`, `ch c${i} ${o.just === i ? 'just' : ''}`, `le chakra ${NAMES[i]}`);
    }
    const tn = b.terre;
    h += `<div class="ckrow terre"><span class="rlabel">Terre</span><span class="terre-g">${tn ? gem(7, 'sm') : ''}<b class="num">${tn}</b> apaisée${tn > 1 ? 's' : ''}</span></div>`;
    return `<div class="ckboard">${h}</div>`;
  }

  function actionsHTML(b, s, interactive) {
    const left = C.inspLeft(b);
    let dots = '';
    for (let i = 0; i < C.MAX_INSP; i++) dots += `<span class="insp ${i < left ? '' : 'used'}"></span>`;
    const tiles = C.ACTIONS.map((A, a) => {
      const covered = b.actions[a];
      const err = interactive && !covered ? C.actionError(game, s, a) : null;
      const can = interactive && !covered && !err;
      const sel = ck.mode === 'act' && ck.action === a;
      const inner = `<span class="al">${ACT_LABEL[a]}</span>${covered ? '<span class="insp on"></span>' : ''}`;
      return can
        ? `<button class="atile ${sel ? 'sel' : ''}" data-act="ckAction" data-a="${a}" aria-label="${ACT_DESC[a]}">${inner}</button>`
        : `<div class="atile ${covered ? 'covered' : 'off'}" title="${covered ? 'Déjà utilisée : médite pour libérer' : esc(err || ACT_DESC[a])}">${inner}</div>`;
    }).join('');
    return `<div class="ckacts"><div class="insprow" title="Jetons Inspiration disponibles">${dots}<span class="num">${left}</span></div><div class="agrid">${tiles}</div></div>`;
  }

  function lotusHTML(d, s, active) {
    const known = d.boards[s].med;
    const karma = [0, 1, 2, 3, 4, 5, 6].map((c) => `<span class="kt c${c}" title="Plénitude ${NAMES[c]}">${known.includes(c) ? d.karma[c] : '?'}</span>`).join('');
    const sel = new Set(ck.mode === 'take' ? ck.cells : []);
    const col = ck.mode === 'take' && ck.cells.length ? C.column(ck.cells[0]) : -1;
    const cols = [0, 1, 2].map((c) => {
      const cells = [0, 1, 2].map((r) => {
        const i = c * 3 + r, v = d.maya[i];
        if (v < 0) return '<span class="gslot big"></span>';
        return active
          ? `<button class="gem g${v} big pick ${sel.has(i) ? 'sel' : ''}" data-act="ckCell" data-i="${i}" aria-label="Énergie ${EF[v]}, courant ${c + 1}"></button>`
          : gem(v, 'big');
      }).join('');
      return `<div class="courant ${col === c ? 'on' : ''}">${cells}</div>`;
    }).join('');
    const bag = d.bag.reduce((a, x) => a + x, 0);
    return `<section class="lotus"><div class="karma" aria-label="Karma : valeurs de plénitude que tu connais">${karma}</div><div class="maya">${cols}</div><p class="bagline small">Sac : ${bag} énergie${bag > 1 ? 's' : ''}</p></section>`;
  }

  function lastHTML(d, s) {
    const L = d.last;
    if (!L || L.seat === s || d.status !== 'play') return '';
    let t;
    if (L.type === 'take') t = `a pris ${L.colors.map((c) => gem(c, 'xs')).join('')} → ${L.target === 'b' ? 'bulles' : 'chakra ' + NAMES[L.target]}`;
    else if (L.type === 'channel') t = `a canalisé : ${ACT_LABEL[L.action]}`;
    else if (L.type === 'swap') t = `a échangé une énergie apaisée contre ${gem(L.color, 'xs')}`;
    else t = `a médité${L.color != null ? ` (jeton ${NAMES[L.color]})` : ''}`;
    return `<button class="last cklast" data-act="ckOpp"><span><b>${esc(nm(L.seat))}</b> ${t}</span></button>`;
  }

  /* ---------- Dock ---------- */
  function dockHTML(d, s, active) {
    const opp = nm(1 - s);
    const off = conn ? '' : '<p class="msg warn">Hors ligne : reconnexion en cours…</p>';
    if (d.pendingBy >= 0) {
      if (d.pendingBy !== s) return `${off}<p class="msg muted">${esc(cap(opp))} choisit une de tes énergies ${EFP[d.pending[0].color]} en trop, qui retourne dans le sac.</p>`;
      return `${off}<p class="msg"><b>${esc(cap(opp))} a 4 énergies ${EFP[d.pending[0].color]}.</b> Choisis celle qui retourne dans le sac.</p><div class="row"><button class="btn primary" data-act="ckOpenEx">Choisir</button></div>`;
    }
    if (d.turn !== s) return `${off}<p class="msg muted">Au tour de ${esc(opp)}.</p>`;
    const b = d.boards[s];
    const pend = ui.pending;
    if (ck.mode === 'take') {
      const err = C.takeError(d.maya, ck.cells);
      const n = ck.cells.length;
      const list = ck.cells.map((i) => gem(d.maya[i], 'xs')).join('');
      if (err) return `${off}<p class="msg">${list} ${esc(err)}</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button></div>`;
      if (ck.target == null) return `${off}<p class="msg">${list} Touche les bulles ou un chakra de ton plateau${C.inspLeft(b) ? '' : ' (plus de jeton Inspiration : bulles seulement)'}.</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button></div>`;
      const dest = ck.target === 'b' ? 'bulles de Bhagya' : `chakra ${NAMES[ck.target]}, jeton Inspiration dans l’encoche`;
      return `${off}<p class="msg">${list} → ${dest}</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button><button class="btn primary" data-act="ckConfirm" ${pend ? 'disabled' : ''}>${pend ? 'Envoi…' : `Prendre ${n > 1 ? 'les ' + n : 'l’énergie'}`}</button></div>`;
    }
    if (ck.mode === 'act') {
      const a = ck.action;
      if (C.ACTIONS[a].swap) {
        const chips = d.bag.map((n, c) => (c < 7 && n > 0 ? `<button class="cchip ${ck.swapColor === c ? 'sel' : ''}" data-act="ckSwapColor" data-c="${c}" aria-label="${NAMES[c]}">${gem(c, 'xs')}</button>` : '')).join('');
        return `${off}<p class="msg">${ACT_DESC[a]}</p><div class="chips">${chips}</div><div class="row"><button class="btn" data-act="ckCancel">Annuler</button><button class="btn primary" data-act="ckConfirm" ${ck.swapColor == null || pend ? 'disabled' : ''}>Valider</button></div>`;
      }
      const rest = C.remainingSteps(a, ck.moves) || [];
      const chips = rest.map((x) => `<span class="step">${x === 'pm' ? '↓1 / ↑1' : (x > 0 ? '↓' + x : '↑' + -x)}</span>`).join('');
      if (!rest.length) return `${off}<p class="msg">${ACT_LABEL[a]} : déplacements prêts.</p><div class="row"><button class="btn" data-act="ckRedo">Recommencer</button><button class="btn primary" data-act="ckConfirm" ${pend ? 'disabled' : ''}>${pend ? 'Envoi…' : 'Valider'}</button></div>`;
      if (ck.pick) {
        const { b: pb, moved } = movePreview(b);
        const opts = optionsFor(pb, moved, rest, ck.pick.pos, ck.pick.color);
        return `${off}<p class="msg">Énergie ${EF[ck.pick.color]} : dans quel sens ?</p><div class="row">${opts.map((x) => `<button class="btn" data-act="ckDir" data-d="${x}">${dirLabel(x)}</button>`).join('')}</div><div class="row"><button class="btn" data-act="ckCancel">Annuler</button></div>`;
      }
      return `${off}<p class="msg">À faire : ${chips} Touche une énergie encadrée.</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button>${ck.moves.length ? '<button class="btn" data-act="ckRedo">Recommencer</button>' : ''}</div>`;
    }
    if (ck.mode === 'med') {
      const free = [0, 1, 2, 3, 4, 5, 6].filter((c) => !b.med.includes(c));
      const back = b.actions.filter(Boolean).length;
      const chips = free.map((c) => `<button class="cchip ${ck.medColor === c ? 'sel' : ''}" data-act="ckMedColor" data-c="${c}" aria-label="${NAMES[c]}"><span class="kt c${c}">?</span></button>`).join('');
      const ready = !free.length || ck.medColor != null;
      return `${off}<p class="msg">Tu récupères ${back} jeton${back > 1 ? 's' : ''} Inspiration${free.length ? ' et tu choisis un jeton Méditation : sa valeur de plénitude te sera révélée.' : '.'}</p>${free.length ? `<div class="chips">${chips}</div>` : ''}<div class="row"><button class="btn" data-act="ckCancel">Annuler</button><button class="btn primary" data-act="ckConfirm" ${!ready || pend ? 'disabled' : ''}>Méditer</button></div>`;
    }
    return `${off}<p class="msg"><b>À toi.</b> Prends des énergies dans un courant, choisis une action, ou médite.</p><div class="row"><button class="btn" data-act="ckMed" ${active ? '' : 'disabled'}>Méditer</button></div>`;
  }

  /* ---------- Overlays ---------- */
  function oppOV(d, s, exMode) {
    const o = 1 - s;
    const b = d.boards[o];
    const ex = exMode ? d.pending[0] : null;
    const L = d.last;
    const just = L && L.seat === o && L.type === 'take' && L.target !== 'b' ? +L.target : null;
    const meds = b.med.map((c) => `<span class="kt c${c}">?</span>`).join('');
    const head = ex
      ? `<p class="msg"><b>Choisis l’énergie ${EF[ex.color]} de ${esc(nm(o))} qui retourne dans le sac.</b></p>`
      : `<div class="gh"><span class="whoami sm">${em(o)}<b>${esc(nm(o))}</b></span><span class="small">${C.harmCount(b)}/5 harmonisés</span>${exMode ? '' : '<button class="iconbtn" data-act="closeOv" aria-label="Fermer">×</button>'}</div>`;
    const foot = ex
      ? `<div class="row"><button class="btn primary" data-act="ckExConfirm" ${ck.exSel && !ui.pending ? '' : 'disabled'}>Remettre dans le sac</button></div>`
      : `<p class="small">Jetons Méditation : ${meds || '–'} (valeurs secrètes)</p>`;
    return `<div class="ov" ${exMode ? '' : 'data-act="closeOv"'}><div class="ovp ckopp" data-act="noop">${head}
      <div class="ckopp-body">${boardHTML(b, { exColor: ex ? ex.color : null, exSel: ck.exSel, just })}${actionsHTML(b, o, false)}</div>${foot}</div></div>`;
  }
  function howHTML() {
    return `<div class="how"><ol>
      <li><b>Recevoir :</b> touche 1 à 3 énergies de couleurs différentes dans un même courant du Maya (une noire du courant est obligatoire), puis les bulles ou un chakra.</li>
      <li><b>Canaliser :</b> touche une action à gauche, puis les énergies à déplacer. Les chakras harmonisés sont sautés.</li>
      <li><b>Méditer :</b> tu récupères tes jetons des actions et découvres une valeur de plénitude.</li>
    </ol><p class="muted small">Un chakra est harmonisé avec 3 énergies de sa couleur. Les énergies noires apaisées descendent dans la Terre : 1 point chacune. La partie s’arrête quand quelqu’un harmonise 5 chakras, en finissant le tour.</p></div>`;
  }
  function menuOV() {
    const ab = ck.confirmAbandon
      ? `<p class="small">La partie sera close sans vainqueur. Confirmer ?</p><div class="row"><button class="btn" data-act="ckAbNo">Non</button><button class="btn danger" data-act="abandonYes">Abandonner</button></div>`
      : '<button class="btn danger" data-act="ckAb">Abandonner la partie</button>';
    return `<div class="ov" data-act="closeOv"><div class="ovp menu" data-act="noop"><div class="card-h"><h2>Salon <span class="mono">${roomCode}</span></h2><button class="iconbtn" data-act="closeOv" aria-label="Fermer">×</button></div>${howHTML()}<div class="row"><button class="btn" data-act="home">Accueil</button></div>${ab}</div></div>`;
  }

  /* ---------- Stage ---------- */
  function stageHTML() {
    const d = game, s = mySeat(), o = 1 - s;
    const mine = isMine(d, s);
    const active = mine && conn && !ui.pending && d.pendingBy < 0;
    const b = d.boards[s];
    let view = b, dest = null, gemOk = null, notchPreview = null, chosen = null;
    if (active && ck.mode === 'take' && ck.cells.length && !C.takeError(d.maya, ck.cells)) {
      dest = new Set(['b', '0', '1', '2', '3', '4', '5', '6'].filter((t) => !C.placeError(b, ck.cells.length, t === 'b' ? 'b' : +t)));
      if (ck.target != null) {
        view = C.clone(b);
        const cols = ck.cells.map((i) => d.maya[i]);
        if (ck.target === 'b') view.bubbles.push(...cols);
        else { view.chakras[ck.target].push(...cols); notchPreview = ck.target; }
        chosen = String(ck.target);
      }
    }
    if (active && ck.mode === 'act' && !C.ACTIONS[ck.action].swap) {
      const pv = movePreview(b);
      view = pv.b;
      const rest = C.remainingSteps(ck.action, ck.moves) || [];
      if (rest.length) gemOk = (pos, color) => optionsFor(pv.b, pv.moved, rest, pos, color).length > 0;
    }
    const pill = (x) => `<div class="pill ${d.status === 'play' && (d.pendingBy >= 0 ? d.pendingBy === x : d.turn === x) ? 'turn' : ''}">${em(x)}<span class="pn">${esc(nm(x))}</span><b class="num" title="Chakras harmonisés">${C.harmCount(d.boards[x])}<small>/5</small></b></div>`;
    let ov = '';
    if (mine && d.pendingBy === s && ck.ov === 'ex') ov = oppOV(d, s, true);
    else if (ck.ov === 'opp' || ui.ov === 'opp') ov = oppOV(d, s, false);
    else if (ui.ov === 'menu') ov = menuOV();
    return `<div class="ck-left"><div class="gh ckh"><span class="eyebrow">Ton plateau</span><span class="small">${C.harmCount(b)}/5</span></div>${boardHTML(view, { known: true, dest, gemOk, picked: ck.pick, notchPreview, chosen })}</div>
    <div class="ck-mid">${actionsHTML(b, s, active && (ck.mode === null || ck.mode === 'act'))}</div>
    <div class="g-right">
      <div class="g-top">${pill(s)}<button class="pill-btn" data-act="ckOpp" aria-label="Voir le plateau de ${esc(nm(o))}">${pill(o)}</button>
        <button class="iconbtn" data-act="ckOpp" aria-label="Voir le plateau de ${esc(nm(o))}">${OPP_ICON}</button>
        <button class="iconbtn" data-act="menu" aria-label="Menu">⋯</button></div>
      ${lastHTML(d, s)}
      <div class="g-src">${lotusHTML(d, s, active && (ck.mode === null || ck.mode === 'take'))}</div>
      <div class="g-act">${dockHTML(d, s, active)}</div>
    </div>${ov}`;
  }

  /* ---------- Results ---------- */
  function resultHTML() {
    const d = game;
    const s = Math.max(0, mySeat()), o = 1 - s;
    const t = room.tally || {};
    let card;
    if (d.result && d.result.abandoned) {
      card = `<div class="hero"><span class="eyebrow">Salon ${roomCode} · Chakras</span><h1>Partie abandonnée</h1></div><section class="card"><p>${d.result.by === s ? 'Tu as abandonné' : esc(cap(nm(d.result.by))) + ' a abandonné'} la partie.</p></section>`;
    } else {
      const r = d.result, D = r.detail;
      const head = r.winner === -1 ? 'Égalité parfaite' : r.winner === s ? 'Tu as gagné' : `${cap(nm(r.winner))} gagne`;
      const karma = [0, 1, 2, 3, 4, 5, 6].map((c) => `<span class="kt c${c}">${d.karma[c]}</span>`).join('');
      const row = (label, f) => `<tr><td>${label}</td><td>${f(s)}</td><td>${f(o)}</td></tr>`;
      const harm = (x) => `<span class="hgems">${D[x].harm.map((i) => gem(i, 'xs')).join('')}</span> ${D[x].chakraPts}`;
      card = `<div class="hero"><span class="eyebrow">Salon ${roomCode} · partie ${d.gameNo || 1} · Chakras</span><h1>${esc(head)}</h1><p class="score-line num">${r.final[s]} à ${r.final[o]}</p></div>
      <section class="card"><span class="eyebrow">Karma révélé</span><div class="karma big">${karma}</div>
      <table class="sum"><thead><tr><th></th><th>${esc(nm(s))}</th><th>${esc(nm(o))}</th></tr></thead><tbody>
      ${row('Chakras harmonisés', harm)}
      ${row('Énergies apaisées', (x) => '+' + D[x].terre)}
      ${row('Chakras alignés', (x) => `${D[x].aligned}${D[x].bonus ? ' · +2' : ''}`)}
      ${row('Plénitude', (x) => r.final[x])}</tbody></table>
      <div class="levels">${[s, o].map((x) => { const [n, txt] = C.level(r.final[x]); return `<p><b>${esc(nm(x))} : ${n}.</b> <span class="muted">${txt}</span></p>`; }).join('')}</div></section>`;
    }
    const tl = `<div class="tally"><div><div class="big">${t['w' + s] || 0}</div><div class="small">${esc(nm(s))}</div></div><div class="muted small">${t.t ? `${t.t} nul${t.t > 1 ? 's' : ''}` : 'dans ce salon'}</div><div><div class="big">${t['w' + o] || 0}</div><div class="small">${esc(nm(o))}</div></div></div>`;
    const canPlay = mySeat() >= 0;
    return `${card}<section class="card">${tl}
      ${canPlay ? `<button class="btn primary" data-act="rematch" ${ui.pending ? 'disabled' : ''}>Revanche</button><p class="small muted">${esc(cap(nm(1 - (d.firstSeat ?? 0))))} commencera.</p>` : ''}
      <button class="btn" data-act="home">Accueil</button></section>`;
  }

  /* ---------- Actions ---------- */
  function commit(make) {
    const seq = game.seq;
    roomTx((cur, g) => {
      if (g.seq !== seq) throw new Error('La partie a changé entre-temps. Rejoue ton coup.');
      return writeGame(cur, make(g), g);
    }).then((ok) => { if (ok) { reset(); render(); } });
  }
  const actions = {
    ckCell(el) {
      const i = +el.dataset.i;
      if (ck.mode !== 'take' || (ck.cells.length && C.column(ck.cells[0]) !== C.column(i))) { const ov = ck.ov; ck = fresh(); ck.ov = ov; ck.mode = 'take'; }
      ck.cells = ck.cells.includes(i) ? ck.cells.filter((x) => x !== i) : [...ck.cells, i];
      ck.target = null;
      if (!ck.cells.length) ck.mode = null;
      render();
    },
    ckDest(el) { const t = el.dataset.t; ck.target = t === 'b' ? 'b' : +t; render(); },
    ckAction(el) {
      const a = +el.dataset.a;
      if (ck.mode === 'act' && ck.action === a) { ck = fresh(); render(); return; }
      ck = fresh(); ck.mode = 'act'; ck.action = a; render();
    },
    ckGem(el) {
      const pos = +el.dataset.pos, color = +el.dataset.color;
      const s = mySeat();
      const { b, moved } = movePreview(game.boards[s]);
      const rest = C.remainingSteps(ck.action, ck.moves) || [];
      const opts = optionsFor(b, moved, rest, pos, color);
      if (opts.length === 1) { ck.moves.push({ pos, color, d: opts[0] }); ck.pick = null; }
      else if (opts.length > 1) ck.pick = { pos, color };
      render();
    },
    ckDir(el) { if (!ck.pick) return; ck.moves.push({ ...ck.pick, d: +el.dataset.d }); ck.pick = null; render(); },
    ckRedo() { ck.moves = []; ck.pick = null; render(); },
    ckSwapColor(el) { ck.swapColor = +el.dataset.c; render(); },
    ckMed() { ck = fresh(); ck.mode = 'med'; render(); },
    ckMedColor(el) { ck.medColor = +el.dataset.c; render(); },
    ckCancel() { if (ck.mode === 'act' && ck.pick) { ck.pick = null; } else { ck = fresh(); } render(); },
    ckConfirm() {
      if (ui.pending) return;
      const s = mySeat();
      if (ck.mode === 'take' && ck.target != null) { const arg = { cells: ck.cells.slice(), target: ck.target }; commit((g) => C.applyReceive(g, s, arg)); }
      else if (ck.mode === 'act') {
        const arg = C.ACTIONS[ck.action].swap ? { action: ck.action, color: ck.swapColor } : { action: ck.action, moves: ck.moves.slice() };
        commit((g) => C.applyChannel(g, s, arg));
      } else if (ck.mode === 'med') { const arg = { color: ck.medColor }; commit((g) => C.applyMeditate(g, s, arg)); }
    },
    ckOpp() { ck.ov = 'opp'; render(); },
    ckOpenEx() { ck.ov = 'ex'; ck.exSel = null; render(); },
    ckExPick(el) { ck.exSel = { pos: +el.dataset.pos, color: +el.dataset.color }; render(); },
    ckExConfirm() {
      if (!ck.exSel || ui.pending) return;
      const s = mySeat(), arg = { ...ck.exSel };
      commit((g) => C.resolveExcess(g, s, arg));
    },
    ckAb() { ck.confirmAbandon = true; render(); },
    ckAbNo() { ck.confirmAbandon = false; render(); },
  };
  const closeOverlays = () => { ck.ov = null; ck.confirmAbandon = false; };

  return {
    reset, stageHTML, resultHTML, actions, isMine, closeOverlays,
    newGame: (startSeat) => C.newGame({ startSeat }),
    autoOverlay() { const s = mySeat(); if (game && game.pendingBy === s && s >= 0 && game.status === 'play') ck.ov = 'ex'; },
  };
})();
