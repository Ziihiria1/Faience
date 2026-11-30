// Chakra — base game for 2 players. Pure rules: no DOM, no network.
// Colors 0..6 are the chakras from top to bottom (violet, indigo, bleu clair, vert, jaune, orange, rouge); 7 is black.
// Positions on a board: -1 = Bhagya bubbles (above violet), 0..6 = chakras, 7 = Terre (below red, black only).
const Chakra = (() => {
  const BLACK = 7, BUB = -1, TERRE = 7, MAX_INSP = 5;
  const ACTIONS = [
    { steps: [1, 1, 1] },   // descendre trois énergies d'un chakra
    { steps: [2, 1] },      // descendre une énergie de deux chakras et une autre d'un chakra
    { steps: [3] },         // descendre une énergie de trois chakras
    { steps: [-2] },        // remonter une énergie de deux chakras
    { steps: [-1, -1] },    // remonter deux énergies d'un chakra
    { steps: [1, -1] },     // descendre une énergie d'un chakra et en remonter une autre d'un chakra
    { steps: ['pm'] },      // descendre OU remonter une énergie d'un chakra
    { swap: true },         // remettre une énergie apaisée dans la boîte, prendre une énergie au choix -> bulle
  ];
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  const emptyBoard = () => ({
    bubbles: [], chakras: [[], [], [], [], [], [], []], notch: Array(7).fill(false),
    terre: 0, actions: Array(8).fill(false), med: [],
  });
  const harmonized = (b, i) => b.chakras[i].length === 3 && b.chakras[i].every((c) => c === i);
  const harmCount = (b) => [0, 1, 2, 3, 4, 5, 6].filter((i) => harmonized(b, i)).length;
  const inspLeft = (b) => MAX_INSP - b.actions.filter(Boolean).length - b.notch.filter(Boolean).length;
  const aligned = (b) => { let n = 0; for (let i = 6; i >= 0 && harmonized(b, i); i--) n++; return n; };

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function draw(st, rng) {
    const total = sum(st.bag);
    if (!total) return -1;
    let x = Math.floor(rng() * total);
    for (let k = 0; k < 8; k++) { if (x < st.bag[k]) { st.bag[k]--; return k; } x -= st.bag[k]; }
    return -1;
  }
  function refill(st, rng) { for (let i = 0; i < 9; i++) if (st.maya[i] === -1) st.maya[i] = draw(st, rng); }

  function newGame({ startSeat }, rng = Math.random) {
    const st = {
      game: 'chakra', status: 'play', turn: startSeat, firstSeat: startSeat, turnNo: 1,
      bag: Array(8).fill(6), // 3 energies of each of the 8 colors per player
      maya: Array(9).fill(-1), // index = column * 3 + row
      karma: shuffle([1, 1, 2, 2, 3, 3, 4, 4], rng).slice(0, 7), // plénitude value of each chakra color
      boards: [emptyBoard(), emptyBoard()],
      box: 0, endTriggered: false, pending: [], pendingBy: -1, afterPending: -1, last: null, result: null,
    };
    refill(st, rng);
    st.boards.forEach((b) => b.med.push(Math.floor(rng() * 7)));
    return st;
  }

  /* ---------- Receiving ---------- */
  const column = (i) => Math.floor(i / 3);
  function takeError(maya, cells) {
    if (!cells.length || cells.length > 3) return 'Prends 1, 2 ou 3 énergies.';
    if (new Set(cells).size !== cells.length) return 'Sélection invalide.';
    if (cells.some((i) => i < 0 || i > 8 || maya[i] === -1)) return 'Emplacement vide.';
    const col = column(cells[0]);
    if (cells.some((i) => column(i) !== col)) return 'Toutes les énergies viennent du même courant.';
    const colors = cells.map((i) => maya[i]);
    if (new Set(colors).size !== colors.length) return 'Les énergies prises doivent être de couleurs différentes.';
    const colHasBlack = [0, 1, 2].some((r) => maya[col * 3 + r] === BLACK);
    if (colHasBlack && !colors.includes(BLACK)) return 'Ce courant contient une énergie noire : tu dois la prendre.';
    return null;
  }
  function placeError(b, n, target) {
    if (target === 'b') return 3 - b.bubbles.length >= n ? null : 'Pas assez de bulles libres.';
    const i = +target;
    if (!(i >= 0 && i <= 6)) return 'Destination invalide.';
    if (b.notch[i]) return 'Un jeton Inspiration occupe déjà l’encoche de ce chakra.';
    if (inspLeft(b) < 1) return 'Plus de jeton Inspiration disponible.';
    if (b.chakras[i].length + n > 3) return 'Ce chakra ne peut pas contenir autant d’énergies.';
    return null;
  }
  function checkHarmony(b, i) { if (i >= 0 && i <= 6 && harmonized(b, i) && b.notch[i]) b.notch[i] = false; }

  function excessColors(b) {
    const cnt = Array(7).fill(0);
    b.bubbles.forEach((c) => { if (c < 7) cnt[c]++; });
    b.chakras.forEach((ch) => ch.forEach((c) => { if (c < 7) cnt[c]++; }));
    return cnt.map((n, c) => (n >= 4 ? c : -1)).filter((c) => c >= 0);
  }
  function finishAction(st, seat, rng) {
    const ex = excessColors(st.boards[seat]);
    if (ex.length) {
      st.pending = ex.map((color) => ({ victim: seat, color }));
      st.pendingBy = 1 - seat;
      st.afterPending = seat;
      return st;
    }
    return endTurn(st, seat, rng);
  }

  function applyReceive(st0, seat, { cells, target }, rng = Math.random) {
    const st = clone(st0);
    guard(st, seat);
    const err = takeError(st.maya, cells);
    if (err) throw new Error(err);
    const b = st.boards[seat];
    const perr = placeError(b, cells.length, target);
    if (perr) throw new Error(perr);
    const colors = cells.map((i) => st.maya[i]);
    cells.forEach((i) => (st.maya[i] = -1));
    if (target === 'b') b.bubbles.push(...colors);
    else {
      const i = +target;
      b.notch[i] = true;
      b.chakras[i].push(...colors);
      checkHarmony(b, i);
    }
    refill(st, rng);
    st.last = { seat, type: 'take', colors, target, turnNo: st.turnNo };
    return finishAction(st, seat, rng);
  }

  /* ---------- Channelling ---------- */
  // Where an energy of `color` at `pos` lands when moved by d (positive = down). null when not allowed.
  function moveTarget(b, pos, color, d) {
    if (!d || pos === TERRE) return null;
    if (pos >= 0 && harmonized(b, pos)) return null; // harmonized chakras are locked
    const dir = Math.sign(d);
    let steps = Math.abs(d);
    let p = pos;
    while (steps > 0) {
      p += dir;
      if (p < 0) return null; // nothing above violet can be entered by moving up
      if (p === TERRE) {
        if (color !== BLACK || steps !== 1) return null;
        return TERRE;
      }
      if (p > TERRE) return null;
      if (harmonized(b, p)) continue; // jumped over, not counted
      if (b.chakras[p].length >= 3) return null;
      steps--;
    }
    return p;
  }
  function removeAt(b, pos, color) {
    const arr = pos === BUB ? b.bubbles : b.chakras[pos];
    const i = arr.indexOf(color);
    if (i < 0) return false;
    arr.splice(i, 1);
    return true;
  }
  // Applies one move in place. `moved` maps "pos:color" -> number of energies already moved there this action.
  function stepInPlace(b, mv, moved) {
    const { pos, color, d } = mv;
    const key = pos + ':' + color;
    const here = pos === BUB ? b.bubbles.filter((c) => c === color).length
      : pos === TERRE ? 0 : b.chakras[pos].filter((c) => c === color).length;
    if (here - (moved[key] || 0) < 1) return false;
    const dest = moveTarget(b, pos, color, d);
    if (dest == null) return false;
    removeAt(b, pos, color);
    if (dest === TERRE) b.terre++;
    else { b.chakras[dest].push(color); checkHarmony(b, dest); }
    const dk = dest + ':' + color;
    moved[dk] = (moved[dk] || 0) + 1;
    return true;
  }
  function sources(b) {
    const out = [];
    [...new Set(b.bubbles)].forEach((c) => out.push({ pos: BUB, color: c }));
    b.chakras.forEach((ch, i) => { if (!harmonized(b, i)) [...new Set(ch)].forEach((c) => out.push({ pos: i, color: c })); });
    return out;
  }
  const stepDs = (s) => (s === 'pm' ? [1, -1] : [s]);
  // Can the remaining steps all be performed (any order, distinct energies)?
  function feasible(b, steps, moved) {
    if (!steps.length) return true;
    const tried = new Set();
    for (let i = 0; i < steps.length; i++) {
      if (tried.has(String(steps[i]))) continue;
      tried.add(String(steps[i]));
      const rest = steps.slice(0, i).concat(steps.slice(i + 1));
      for (const d of stepDs(steps[i])) {
        for (const s of sources(b)) {
          const b2 = clone(b), m2 = { ...moved };
          if (stepInPlace(b2, { pos: s.pos, color: s.color, d }, m2) && feasible(b2, rest, m2)) return true;
        }
      }
    }
    return false;
  }
  function actionError(st, seat, a) {
    const b = st.boards[seat];
    const A = ACTIONS[a];
    if (!A) return 'Action inconnue.';
    if (b.actions[a]) return 'Cet emplacement porte déjà un jeton Inspiration.';
    if (inspLeft(b) < 1) return 'Plus de jeton Inspiration : médite pour les récupérer.';
    if (A.swap) {
      if (b.terre < 1) return 'Il faut une énergie apaisée dans la Terre.';
      if (b.bubbles.length >= 3) return 'Aucune bulle de Bhagya libre.';
      if (!st.bag.some((n, c) => c < 7 && n > 0)) return 'Le sac ne contient plus d’énergie de couleur.';
      return null;
    }
    return feasible(b, A.steps, {}) ? null : 'Ces déplacements sont impossibles sur ton plateau.';
  }
  // Steps still to do after the moves already made, or null if the moves don't fit the action.
  function remainingSteps(a, moves) {
    let rest = ACTIONS[a].steps.slice();
    for (const m of moves) {
      let i = rest.indexOf(m.d);
      if (i < 0 && Math.abs(m.d) === 1) i = rest.indexOf('pm');
      if (i < 0) return null;
      rest.splice(i, 1);
    }
    return rest;
  }
  function applyChannel(st0, seat, { action, moves = [], color }, rng = Math.random) {
    const st = clone(st0);
    guard(st, seat);
    const a = +action;
    const err = actionError(st, seat, a);
    if (err) throw new Error(err);
    const b = st.boards[seat];
    b.actions[a] = true;
    if (ACTIONS[a].swap) {
      if (!(color >= 0 && color < 7) || st.bag[color] < 1) throw new Error('Cette couleur n’est plus dans le sac.');
      b.terre--; st.box++; st.bag[color]--; b.bubbles.push(color);
      st.last = { seat, type: 'swap', color, turnNo: st.turnNo };
      return finishAction(st, seat, rng);
    }
    const rest = remainingSteps(a, moves);
    if (!rest || rest.length) throw new Error('Les déplacements ne correspondent pas à l’action.');
    const moved = {};
    for (const m of moves) if (!stepInPlace(b, m, moved)) throw new Error('Déplacement impossible.');
    st.last = { seat, type: 'channel', action: a, moves, turnNo: st.turnNo };
    return endTurn(st, seat, rng);
  }

  /* ---------- Meditating ---------- */
  function applyMeditate(st0, seat, { color }, rng = Math.random) {
    const st = clone(st0);
    guard(st, seat);
    const b = st.boards[seat];
    b.actions = Array(8).fill(false);
    let took = null;
    if (b.med.length < 7) {
      if (!(color >= 0 && color < 7) || b.med.includes(color)) throw new Error('Choisis un jeton Méditation d’une nouvelle couleur.');
      b.med.push(color);
      took = color;
    }
    st.last = { seat, type: 'med', color: took, turnNo: st.turnNo };
    return endTurn(st, seat, rng);
  }

  /* ---------- Too many energies of one color ---------- */
  function resolveExcess(st0, seat, { pos, color }, rng = Math.random) {
    const st = clone(st0);
    if (st.status !== 'play') throw new Error('La partie est terminée.');
    if (st.pendingBy !== seat || !st.pending.length) throw new Error('Rien à choisir.');
    const p = st.pending[0];
    if (color !== p.color) throw new Error('Choisis une énergie de la couleur en trop.');
    const b = st.boards[p.victim];
    if (pos === TERRE || !removeAt(b, pos, color)) throw new Error('Énergie introuvable.');
    st.bag[color]++;
    st.pending.shift();
    if (st.pending.length) return st;
    st.pendingBy = -1;
    const victim = st.afterPending;
    st.afterPending = -1;
    return endTurn(st, victim, rng);
  }

  function guard(st, seat) {
    if (st.status !== 'play') throw new Error('La partie est terminée.');
    if (st.pendingBy >= 0) throw new Error('Une énergie en trop doit d’abord être retirée.');
    if (st.turn !== seat) throw new Error('Ce n’est pas ton tour.');
  }

  function endTurn(st, seat) {
    if (harmCount(st.boards[seat]) >= 5) st.endTriggered = true;
    if (sum(st.bag) === 0 && st.maya.every((x) => x === -1)) st.endTriggered = true;
    const next = 1 - seat;
    if (st.endTriggered && next === st.firstSeat) { finish(st); return st; }
    st.turn = next;
    st.turnNo++;
    return st;
  }

  function scoreBoard(st, b) {
    const harm = [0, 1, 2, 3, 4, 5, 6].filter((i) => harmonized(b, i));
    const chakraPts = sum(harm.map((i) => st.karma[i]));
    return { harm, chakraPts, terre: b.terre, aligned: aligned(b), bonus: 0, total: chakraPts + b.terre };
  }
  function finish(st) {
    const det = st.boards.map((b) => scoreBoard(st, b));
    const best = Math.max(...det.map((d) => d.aligned));
    if (best > 0) det.forEach((d) => { if (d.aligned === best) { d.bonus = 2; d.total += 2; } });
    const final = det.map((d) => d.total);
    st.result = { final, detail: det, winner: final[0] === final[1] ? -1 : final[0] > final[1] ? 0 : 1 };
    st.status = 'over';
  }
  function level(p) {
    if (p >= 17) return ['Grand sage', 'Tu as atteint l’éveil.'];
    if (p >= 15) return ['Disciple', 'L’élève va bientôt dépasser le maître.'];
    if (p >= 13) return ['Papillon bleu', 'Prêt pour l’envol.'];
    if (p >= 10) return ['Chrysalide', 'Prête à l’éclosion.'];
    if (p >= 8) return ['Petit cocon', 'Processus de réalisation en cours.'];
    return ['Tisane', 'Lavande, camomille, bain chaud : détends-toi.'];
  }

  function energyCount(st) {
    let n = sum(st.bag) + st.box + st.maya.filter((x) => x >= 0).length;
    st.boards.forEach((b) => { n += b.bubbles.length + b.terre; b.chakras.forEach((c) => (n += c.length)); });
    return n;
  }

  return {
    BLACK, BUB, TERRE, MAX_INSP, ACTIONS, clone, newGame, takeError, placeError, applyReceive, moveTarget, stepInPlace,
    sources, feasible, actionError, remainingSteps, applyChannel, applyMeditate, resolveExcess, harmonized, harmCount,
    inspLeft, aligned, scoreBoard, level, energyCount, excessColors, column,
  };
})();
if (typeof module !== 'undefined') module.exports = Chakra;
