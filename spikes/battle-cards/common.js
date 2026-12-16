// Shared by the throwaway battle prototypes. All numbers are guesses.
const UNITS = {
  velites:     { name: 'Velites', cls: 'missile', men: 150, atk: 35, morale: 50 },
  hastati:     { name: 'Hastati', cls: 'heavy', men: 300, atk: 60, morale: 70 },
  legionaries: { name: 'Legionaries', cls: 'heavy', men: 400, atk: 65, morale: 80 },
  equites:     { name: 'Equites', cls: 'cavalry', men: 200, atk: 55, morale: 70 },
  hoplites:    { name: 'Hoplites', cls: 'spear', men: 300, atk: 60, morale: 70 },
  peltasts:    { name: 'Peltasts', cls: 'missile', men: 150, atk: 40, morale: 45 },
  gcav:        { name: 'Greek cavalry', cls: 'cavalry', men: 200, atk: 55, morale: 60 },
};
const MATCH = {
  spear: { cavalry: 1.6 },
  cavalry: { spear: 0.5, missile: 1.8 },
  heavy: { missile: 1.3 },
  missile: { heavy: 1.4, spear: 1.2, cavalry: 0.7 },
};
const match = (a, d) => MATCH[a]?.[d] ?? 1;
const mk = (id, extra) => ({ id, ...UNITS[id], max: UNITS[id].men, mor: UNITS[id].morale, ...extra });
/** Men lost by `to` when `from` strikes it. Weakened units hit less hard. */
const damage = (from, to, mul = 1) => Math.round(from.atk * (0.4 + 0.6 * from.men / from.max) * match(from.cls, to.cls) * mul);
/** Losses also cost morale. */
function hurt(u, dmg, shock = 0) {
  const lost = Math.min(u.men, dmg);
  u.men -= lost;
  u.mor -= Math.round(lost / u.max * 120) + shock;
}
const broken = u => u.men <= 0 || u.mor <= 0;
const fate = u => u.men <= 0 ? 'destroyed' : 'routed';
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const say = (S, t) => S.log.unshift(t);
const stats = u => `<b>${u.name}</b><br>Men ${Math.max(0, u.men)}/${u.max}<br>Morale ${Math.max(0, u.mor)}`;
const box = (key, html, cls = '') => `<div class="box ${cls}" data-k="${key}">${html}</div>`;

/**
 * A game is { title, help, init(), moves(S), apply(S, move), view(S), score(S) }.
 * A move is { a, b? }: click `a`, or click `a` then `b`. Elements name themselves with data-k.
 */
function run(G) {
  globalThis.GAME = G;
  if (typeof document === 'undefined') return;
  let S, sel = null, frame = null;
  const app = document.getElementById('app');
  document.title = G.title;
  app.innerHTML = `<a href="index.html">← all versions</a> · <button id="again">Restart</button><h1>${G.title}</h1><details><summary>How to play</summary>${G.help}</details><div id="game"></div>`;
  const game = document.getElementById('game');
  function draw() {
    const shown = frame ?? S;
    game.innerHTML = (S.over && !frame ? `<h2>${S.over}</h2>` : '') + G.view(shown) + `<div class="log">${S.log.join('<br>')}</div>`;
    if (frame || S.over) return;
    const moves = G.moves(S);
    for (const el of game.querySelectorAll('[data-k]')) {
      const k = el.dataset.k;
      if (k === sel) el.classList.add('sel');
      else if (moves.some(m => sel ? m.a === sel && m.b === k : m.a === k)) el.classList.add('can');
    }
  }
  /** Autobattler only: play the recorded frames before showing the result. */
  function play(frames) {
    frame = frames.shift() ?? null;
    draw();
    if (frame) setTimeout(() => play(frames), 260);
  }
  game.onclick = e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (!k || frame || S.over) return;
    const moves = G.moves(S);
    let move = sel ? moves.find(m => m.a === sel && m.b === k) : moves.find(m => m.a === k && !m.b);
    if (move) {
      G.apply(S, move);
      sel = null;
      if (S.frames) { const f = S.frames; delete S.frames; return play(f); }
    } else sel = sel !== k && moves.some(m => m.a === k && m.b) ? k : null;
    draw();
  };
  const start = () => { S = G.init(); sel = null; frame = null; draw(); };
  document.getElementById('again').onclick = start;
  start();
}
