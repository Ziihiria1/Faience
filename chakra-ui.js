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
  const ACT_VERB = ['Descendre', 'Descendre', 'Descendre', 'Monter', 'Monter', 'Les deux', 'Au choix', 'Échanger'];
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
  const fresh = () => ({ mode: null, cells: [], target: null, action: null, moves: [], pick: null, swapColor: null, medColor: null, exSel: null, why: null, ov: null });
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
      const med = medHas ? `<span class="medtok c${i}" title="Jeton Méditation ${NAMES[i]}">${val || `<span class="eye">${ICON.eye}</span>`}</span>` : '<span class="medtok none"></span>';
      h += rowTag(String(i), `<span class="notch">${notchTok ? `<span class="insp ${o.notchPreview === i ? 'ghost' : ''}" title="Jeton Inspiration"></span>` : ''}</span>
        <span class="ring c${i} ${harm ? 'harm' : ''}" title="${SANSKRIT[i]} · ${MEANING[i]}">${slots(b.chakras[i], 3, i)}</span>${med}`, `ch c${i} ${o.just === i ? 'just' : ''}`, `le chakra ${NAMES[i]}`);
    }
    const tn = b.terre;
    h += `<div class="ckrow terre"><span class="rlabel">Terre</span><span class="terre-g" role="img" aria-label="${tn} énergie${tn > 1 ? 's' : ''} apaisée${tn > 1 ? 's' : ''}">${gem(7, 'sm calm')}<b class="num">× ${tn}</b></span></div>`;
    return `<div class="ckboard">${h}</div>`;
  }

  // mine: the player's own actions. Unavailable ones stay tappable and explain themselves in the dock.
  function actionsHTML(b, s, interactive, mine) {
    const left = C.inspLeft(b);
    let dots = '';
    for (let i = 0; i < C.MAX_INSP; i++) dots += `<span class="insp ${i < left ? '' : 'used'}"></span>`;
    const tiles = C.ACTIONS.map((A, a) => {
      const covered = b.actions[a];
      const can = interactive && !covered && !C.actionError(game, s, a);
      const sel = (ck.mode === 'act' && ck.action === a) || (mine && ck.why === a);
      const inner = `<span class="av">${ACT_VERB[a]}</span><span class="al">${ACT_LABEL[a]}</span>${covered ? '<span class="insp on"></span>' : ''}`;
      const cls = `atile ${covered ? 'covered' : can || !mine ? '' : 'off'} ${sel ? 'sel' : ''}`;
      if (!mine) return `<div class="${cls}" role="img" aria-label="${ACT_DESC[a]}${covered ? ' Déjà utilisée.' : ''}">${inner}</div>`;
      return `<button class="${cls}" data-act="${can ? 'ckAction' : 'ckWhy'}" data-a="${a}" aria-pressed="${sel}" aria-label="${ACT_DESC[a]}${can ? '' : ' Indisponible.'}">${inner}</button>`;
    }).join('');
    return `<div class="ckacts"><div class="insprow" role="img" aria-label="${left} jeton${left > 1 ? 's' : ''} Inspiration sur ${C.MAX_INSP}"><span class="zt">Canaliser</span><span class="dots">${dots}</span></div><div class="agrid">${tiles}</div></div>`;
  }

  // Colour choices take the place of the Maya: big targets, and the dock below keeps its height.
  function pickerHTML(d, s) {
    if (ck.mode === 'med') {
      const med = d.boards[s].med;
      return `<div class="picker">${[0, 1, 2, 3, 4, 5, 6].map((c) => (med.includes(c)
        ? `<div class="pk known"><span class="kt c${c}">${d.karma[c]}</span><span>${NAMES[c]}</span></div>`
        : `<button class="pk ${ck.medColor === c ? 'sel' : ''}" data-act="ckMedColor" data-c="${c}" aria-pressed="${ck.medColor === c}"><span class="kt c${c}">?</span><span>${NAMES[c]}</span></button>`)).join('')}</div>`;
    }
    return `<div class="picker">${[0, 1, 2, 3, 4, 5, 6].map((c) => `<button class="pk ${ck.swapColor === c ? 'sel' : ''}" data-act="ckSwapColor" data-c="${c}" aria-pressed="${ck.swapColor === c}" ${d.bag[c] > 0 ? '' : 'disabled'}>${gem(c)}<span>${NAMES[c]}</span></button>`).join('')}</div>`;
  }
  function whyHTML(d, s) {
    const a = ck.why, b = d.boards[s];
    const err = b.actions[a] ? 'Déjà utilisée : médite pour récupérer son jeton.' : d.turn === s ? C.actionError(d, s, a) : null;
    return `<section class="lotus"><div class="lhead"><span class="zt">Canaliser</span></div><div class="explain" role="status"><b>${ACT_LABEL[a]}</b><p>${ACT_DESC[a]}</p>${err ? `<p class="why">${esc(err)}</p>` : ''}</div></section>`;
  }
  function lotusHTML(d, s, active) {
    if (ck.why != null) return whyHTML(d, s);
    const known = d.boards[s].med;
    const picking = ck.mode === 'med' || (ck.mode === 'act' && C.ACTIONS[ck.action].swap);
    const karma = [0, 1, 2, 3, 4, 5, 6].map((c) => `<span class="kt c${c}" role="img" aria-label="${NAMES[c]} : ${known.includes(c) ? d.karma[c] : 'inconnue'}">${known.includes(c) ? d.karma[c] : '?'}</span>`).join('');
    const sel = new Set(ck.mode === 'take' ? ck.cells : []);
    const col = ck.mode === 'take' && ck.cells.length ? C.column(ck.cells[0]) : -1;
    const cols = [0, 1, 2].map((c) => {
      const cells = [0, 1, 2].map((r) => {
        const i = c * 3 + r, v = d.maya[i];
        if (v < 0) return '<span class="mcell"><span class="gslot big"></span></span>';
        return active
          ? `<button class="mcell ${sel.has(i) ? 'sel' : ''}" data-act="ckCell" data-i="${i}" aria-pressed="${sel.has(i)}" aria-label="Énergie ${EF[v]}, courant ${c + 1}">${gem(v, 'big')}</button>`
          : `<span class="mcell">${gem(v, 'big')}</span>`;
      }).join('');
      return `<div class="courant ${col === c ? 'on' : ''}" role="group" aria-label="Courant ${c + 1}">${cells}</div>`;
    }).join('');
    const bag = d.bag.reduce((a, x) => a + x, 0);
    const title = ck.mode === 'med' ? 'Méditer' : picking ? 'Choisir' : 'Recevoir';
    return `<section class="lotus"><div class="lhead"><span class="zt">${title}</span>${ck.mode === 'med' ? '' : `<div class="karma" role="group" aria-label="Valeurs de plénitude que tu connais">${karma}</div>`}<span class="zt bag">Sac ${bag}</span></div>${picking ? pickerHTML(d, s) : `<div class="maya">${cols}</div>`}</section>`;
  }

  // Always present, so nothing below moves when a turn ends.
  function lastHTML(d, s) {
    const L = d.last;
    if (!L) return `<div class="last idle"><span>Début de la partie : ${d.turn === s ? 'tu commences' : esc(nm(d.turn)) + ' commence'}</span></div>`;
    const me_ = L.seat === s, v = me_ ? 'as' : 'a';
    let t;
    if (L.type === 'take') t = `${v} pris ${L.colors.map((c) => gem(c, 'xs')).join('')} → ${L.target === 'b' ? 'bulles' : 'chakra ' + NAMES[L.target]}`;
    else if (L.type === 'channel') t = `${v} canalisé : ${ACT_LABEL[L.action]}`;
    else if (L.type === 'swap') t = `${v} échangé une énergie apaisée contre ${gem(L.color, 'xs')}`;
    else t = `${v} médité${L.color != null ? ` (jeton ${NAMES[L.color]})` : ''}`;
    return me_ ? `<div class="last cklast idle"><span><b>Tu</b> ${t}</span></div>` : `<button class="last cklast" data-act="ckOpp"><span><b>${esc(nm(L.seat))}</b> ${t}</span></button>`;
  }

  /* ---------- Dock ---------- */
  function dockHTML(d, s, active) {
    const opp = nm(1 - s);
    const off = conn ? '' : '<p class="msg warn">Hors ligne : reconnexion en cours…</p>';
    if (d.pendingBy >= 0) {
      if (d.pendingBy !== s) return `${off}<p class="msg muted">${esc(cap(opp))} choisit une de tes énergies ${EFP[d.pending[0].color]} en trop, qui retourne dans le sac.</p>${nudgeHTML(1 - s)}`;
      return `${off}<p class="msg"><b>${esc(cap(opp))} a 4 énergies ${EFP[d.pending[0].color]}.</b> Choisis celle qui retourne dans le sac.</p><div class="row"><button class="btn primary" data-act="ckOpenEx">Choisir</button></div>`;
    }
    const b = d.boards[s];
    if (ck.why != null) {
      return `${off}<p class="msg ${d.turn === s ? '' : 'muted'}">${d.turn === s ? 'Tu peux toujours prendre des énergies ou méditer.' : `Au tour de ${esc(opp)}.`}</p><div class="row"><button class="btn" data-act="ckCancel">Compris</button></div>`;
    }
    if (d.turn !== s) return `${off}<p class="msg muted">Au tour de ${esc(opp)}.</p>${nudgeHTML(1 - s)}`;
    const pend = ui.pending;
    if (ck.mode === 'take') {
      const err = C.takeError(d.maya, ck.cells);
      const n = ck.cells.length;
      const list = ck.cells.map((i) => gem(d.maya[i], 'xs')).join('');
      if (err) return `${off}<p class="msg">${list} ${esc(err)}</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button></div>`;
      if (ck.target == null) return `${off}<p class="msg">${list} Touche les bulles ou un chakra de ton plateau${C.inspLeft(b) ? '' : ' (plus de jeton : bulles seulement)'}.</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button></div>`;
      const dest = ck.target === 'b' ? 'bulles de Bhagya' : `chakra ${NAMES[ck.target]}, avec un jeton Inspiration`;
      return `${off}<p class="msg">${list} → ${dest}</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button><button class="btn primary" data-act="ckConfirm" ${pend ? 'disabled' : ''}>${pend ? 'Envoi…' : `Prendre ${n > 1 ? 'les ' + n : 'l’énergie'}`}</button></div>`;
    }
    if (ck.mode === 'act') {
      const a = ck.action;
      if (C.ACTIONS[a].swap) {
        return `${off}<p class="msg">Ton énergie apaisée retourne dans la boîte. Choisis la couleur à prendre dans le sac.</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button><button class="btn primary" data-act="ckConfirm" ${ck.swapColor == null || pend ? 'disabled' : ''}>Valider</button></div>`;
      }
      const rest = C.remainingSteps(a, ck.moves) || [];
      const chips = rest.map((x) => `<span class="step">${x === 'pm' ? '↓1 / ↑1' : (x > 0 ? '↓' + x : '↑' + -x)}</span>`).join('');
      if (!rest.length) return `${off}<p class="msg">${ACT_LABEL[a]} : déplacements prêts.</p><div class="row"><button class="btn" data-act="ckRedo">Recommencer</button><button class="btn primary" data-act="ckConfirm" ${pend ? 'disabled' : ''}>${pend ? 'Envoi…' : 'Valider'}</button></div>`;
      if (ck.pick) {
        const { b: pb, moved } = movePreview(b);
        const opts = optionsFor(pb, moved, rest, ck.pick.pos, ck.pick.color);
        return `${off}<p class="msg">Énergie ${EF[ck.pick.color]} : dans quel sens ?</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button>${opts.map((x) => `<button class="btn primary" data-act="ckDir" data-d="${x}">${dirLabel(x)}</button>`).join('')}</div>`;
      }
      return `${off}<p class="msg">${ck.moves.length ? `Reste ${chips}` : ACT_DESC[a]} Touche une énergie entourée.</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button>${ck.moves.length ? '<button class="btn" data-act="ckRedo">Recommencer</button>' : ''}</div>`;
    }
    if (ck.mode === 'med') {
      const free = [0, 1, 2, 3, 4, 5, 6].filter((c) => !b.med.includes(c));
      const back = b.actions.filter(Boolean).length;
      const ready = !free.length || ck.medColor != null;
      const got = back ? `Tu récupères ${back} jeton${back > 1 ? 's' : ''} Inspiration. ` : '';
      return `${off}<p class="msg">${got}${free.length ? 'Choisis le chakra dont tu veux connaître la valeur.' : 'Tu connais déjà toutes les valeurs.'}</p><div class="row"><button class="btn" data-act="ckCancel">Annuler</button><button class="btn primary" data-act="ckConfirm" ${!ready || pend ? 'disabled' : ''}>${pend ? 'Envoi…' : 'Méditer'}</button></div>`;
    }
    // Only offer what can be done on this board right now. Meditating is always possible.
    const canTake = d.maya.some((v) => v >= 0) && ['b', 0, 1, 2, 3, 4, 5, 6].some((t) => !C.placeError(b, 1, t));
    const canChannel = C.ACTIONS.some((_, a) => !C.actionError(d, s, a));
    const hint = canTake && canChannel ? 'Prends des énergies, canalise-les, ou médite.' : canTake ? 'Prends 1 à 3 énergies d’une même colonne, ou médite.' : canChannel ? 'Canalise une action, ou médite.' : 'Médite pour récupérer tes jetons.';
    return `${off}<p class="msg"><b class="you">À toi</b> ${hint}</p><div class="row"><button class="btn" data-act="ckMed" ${active ? '' : 'disabled'}>Méditer</button></div>`;
  }

  /* ---------- Overlays ---------- */
  function oppOV(d, s, exMode) {
    const o = 1 - s;
    const b = d.boards[o];
    const ex = exMode ? d.pending[0] : null;
    const L = d.last;
    const just = L && L.seat === o && L.type === 'take' && L.target !== 'b' ? +L.target : null;
    const meds = b.med.map((c) => `<span class="kt c${c}">?</span>`).join('');
    const head = `<div class="gh"><span class="whoami sm">${em(o)}<b>${esc(nm(o))}</b></span><span class="small">${C.harmCount(b)}/5 harmonisés</span>${CLOSE_BTN}</div>`;
    const foot = ex
      ? `<div class="row"><button class="btn primary" data-act="ckExConfirm" ${ck.exSel && !ui.pending ? '' : 'disabled'}>Remettre dans le sac</button></div>`
      : `<p class="small">Jetons Méditation : ${meds || '–'} (valeurs secrètes)</p>`;
    // Mandatory choice: the board takes the whole height so each energy is easy to hit.
    if (ex) return dlg('ex', `Énergie en trop chez ${esc(nm(o))}`, 'ckex', `${boardHTML(b, { exColor: ex.color, exSel: ck.exSel })}<div class="ckex-t"><h2>${esc(nm(o))} a 4 énergies ${EFP[ex.color]}</h2><p>La limite est de 3 par couleur. Touche celle qui retourne dans le sac.</p>${foot}</div>`, '');
    return dlg('opp', `Plateau de ${esc(nm(o))}`, 'ckopp', `${head}
      <div class="ckopp-body">${boardHTML(b, { just })}${actionsHTML(b, o, false, false)}</div>${foot}`);
  }
  function howHTML() {
    return `<div class="how"><ol>
      <li><b>Recevoir :</b> touche 1 à 3 énergies de couleurs différentes dans un même courant du Maya (une noire du courant est obligatoire), puis les bulles ou un chakra.</li>
      <li><b>Canaliser :</b> touche une action, puis les énergies à déplacer. ↓2 veut dire « descendre de deux chakras ». Les chakras harmonisés sont sautés. Une action en pointillés t’explique pourquoi quand tu la touches.</li>
      <li><b>Méditer :</b> tu récupères tes jetons des actions et découvres une valeur de plénitude.</li>
    </ol><p class="muted small">Les ronds « ? » en haut du lotus sont les valeurs de plénitude des sept chakras. Un chakra est harmonisé avec 3 énergies de sa couleur. Les énergies noires apaisées descendent dans la Terre : 1 point chacune. La partie s’arrête quand quelqu’un harmonise 5 chakras, en finissant le tour.</p></div>`;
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
    const pill = (x) => {
      const n = C.harmCount(d.boards[x]);
      return pillHTML(x, { turn: d.status === 'play' && (d.pendingBy >= 0 ? d.pendingBy === x : d.turn === x), score: `${n}<small>/5</small>`, unit: `${n} chakras harmonisés sur 5`, act: 'ckOpp' });
    };
    let ov = '';
    if (mine && d.pendingBy === s && ck.ov === 'ex') ov = oppOV(d, s, true);
    else if (ck.ov === 'opp' || ui.ov === 'opp') ov = oppOV(d, s, false);
    else if (ui.ov === 'menu') ov = menuOV();
    else if (ui.ov === 'rules') ov = rulesOV();
    return `<h1 class="sr">Partie de ${GAMES.chakra.name}</h1><div class="ck-left">${boardHTML(view, { known: true, dest, gemOk, picked: ck.pick, notchPreview, chosen })}</div>
    <div class="ck-mid">${actionsHTML(b, s, active && !(ck.mode === 'act' && ck.moves.length), true)}</div>
    <div class="g-right">
      <div class="g-top">${pill(s)}${pill(o)}${MENU_BTN}</div>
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
    let card, head_;
    if (d.result && d.result.abandoned) {
      head_ = endPosterHTML('Partie abandonnée', '', s, null, d.result.by);
      card = `<section class="card"><p>${d.result.by === s ? 'Tu as abandonné' : esc(cap(nm(d.result.by))) + ' a abandonné'} la partie.</p></section>`;
    } else {
      const r = d.result, D = r.detail;
      const head = r.winner === -1 ? 'Égalité parfaite' : r.winner === s ? 'Tu as gagné' : `${cap(nm(r.winner))} gagne`;
      const karma = [0, 1, 2, 3, 4, 5, 6].map((c) => `<span class="kt c${c}">${d.karma[c]}</span>`).join('');
      const row = (label, f) => `<tr><td>${label}</td><td>${f(s)}</td><td>${f(o)}</td></tr>`;
      const harm = (x) => `<span class="hgems">${D[x].harm.map((i) => gem(i, 'xs')).join('')}</span> ${D[x].chakraPts}`;
      head_ = endPosterHTML(esc(head), scoreLine(r, s), s, r.winner);
      card = `<section class="card"><h2>Détail du score</h2><span class="lbl">Valeur de chaque chakra</span><div class="karma big">${karma}</div>
      <table class="sum"><thead><tr><th></th><th>${esc(nm(s))}</th><th>${esc(nm(o))}</th></tr></thead><tbody>
      ${row('Chakras harmonisés', harm)}
      ${row('Énergies apaisées', (x) => '+' + D[x].terre)}
      ${row('Chakras alignés', (x) => `${D[x].aligned}${D[x].bonus ? ' · +2' : ''}`)}
      ${row('Plénitude', (x) => r.final[x])}</tbody></table>
      <div class="levels">${[s, o].map((x) => { const [n, txt] = C.level(r.final[x]); return `<p><b>${esc(nm(x))} : ${n}.</b> <span class="muted">${txt}</span></p>`; }).join('')}</div></section>`;
    }
    const tl = `<div class="tally"><div><div class="big">${t['w' + s] || 0}</div><div class="small">${esc(nm(s))}</div></div><div class="muted small">${t.t ? `${t.t} nul${t.t > 1 ? 's' : ''}` : 'dans ce salon'}</div><div><div class="big">${t['w' + o] || 0}</div><div class="small">${esc(nm(o))}</div></div></div>`;
    const canPlay = mySeat() >= 0;
    return `${barHTML(`${GAMES.chakra.name} · partie ${d.gameNo || 1}`, { back: 'Quitter le salon' })}${head_}<section class="card">${tl}
      ${canPlay ? `<button class="btn primary" data-act="rematch" ${ui.pending ? 'disabled' : ''}>Revanche</button><p class="small muted">${esc(cap(nm(1 - (d.firstSeat ?? 0))))} commencera.</p>` : ''}
      <button class="btn" data-act="home">Quitter le salon</button></section>${card}`;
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
    ckWhy(el) { const a = +el.dataset.a, was = ck.why; ck = fresh(); ck.why = was === a ? null : a; render(); },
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
  };
  const closeOverlays = () => { ck.ov = null; };

  return {
    howHTML, busy: () => ck.mode !== null || ck.why != null, overlay: () => ck.ov !== null,
    cancel() { const ov = ck.ov; ck = fresh(); ck.ov = ov; },
    reset, stageHTML, resultHTML, actions, isMine, closeOverlays,
    newGame: (startSeat) => C.newGame({ startSeat }),
    autoOverlay() { const s = mySeat(); if (game && game.pendingBy === s && s >= 0 && game.status === 'play') ck.ov = 'ex'; },
  };
})();
