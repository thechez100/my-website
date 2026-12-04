// Interactive equation models. Canvas 2D, one shared animation loop, only visible cards animate.
const M = window.CIM;
const C = { cy: '#35e0f0', gr: '#3ef08a', rd: '#ff4d6d', au: '#ffcf5a', vi: '#b78cff', ink: '#e6f1f7', mute: '#7f93a3', grid: 'rgba(53,224,240,.08)', axis: 'rgba(180,220,235,.35)' };
const MONO = '"JetBrains Mono",ui-monospace,Menlo,monospace';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const fmt = (v, d = 2) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(d);
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

/* ---------- drawing kit ---------- */
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.min(Array.isArray(r) ? r[0] : r || 0, w / 2, Math.abs(h) / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); return this; };
function frameOf(W, H, x0, x1, y0, y1, pad = {}) {
  const p = { l: 38, r: 12, t: 14, b: 26, ...pad };
  const f = { W, H, x0, x1, y0, y1, p, X: x => p.l + (x - x0) / (x1 - x0) * (W - p.l - p.r), Y: y => H - p.b - (y - y0) / (y1 - y0) * (H - p.t - p.b) };
  f.ix = px => x0 + (px - p.l) / (W - p.l - p.r) * (x1 - x0); f.iy = py => y0 + (H - p.b - py) / (H - p.t - p.b) * (y1 - y0);
  return f;
}
function niceTicks(a, b, n = 5) { const span = b - a, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0))); const st = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= step0) || mag * 10; const out = []; for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) out.push(+v.toFixed(6)); return out; }
function axes(g, f, { xl = '', yl = '', xt, yt, grid = true } = {}) {
  g.save(); g.lineWidth = 1; g.font = `10px ${MONO}`; g.fillStyle = C.mute;
  const xs = xt || niceTicks(f.x0, f.x1, f.W < 420 ? 4 : 6), ys = yt || niceTicks(f.y0, f.y1, 4);
  if (grid) { g.strokeStyle = C.grid; g.beginPath(); xs.forEach(x => { g.moveTo(f.X(x), f.p.t); g.lineTo(f.X(x), f.H - f.p.b); }); ys.forEach(y => { g.moveTo(f.p.l, f.Y(y)); g.lineTo(f.W - f.p.r, f.Y(y)); }); g.stroke(); }
  g.strokeStyle = C.axis; g.beginPath(); g.moveTo(f.p.l, f.p.t); g.lineTo(f.p.l, f.H - f.p.b); g.lineTo(f.W - f.p.r, f.H - f.p.b); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'top'; xs.forEach(x => g.fillText(+x.toFixed(2), f.X(x), f.H - f.p.b + 5));
  g.textAlign = 'right'; g.textBaseline = 'middle'; ys.forEach(y => g.fillText(+y.toFixed(2), f.p.l - 6, f.Y(y)));
  if (xl) { g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText(xl, f.W - f.p.r, f.H - f.p.b - 3); }
  if (yl) { g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(yl, f.p.l + 5, f.p.t); }
  g.restore();
}
function path(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); }
function glow(g, pts, col, w = 2, k = 1) { g.save(); g.lineJoin = g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
  [[w * 7, .05 * k], [w * 3.2, .14 * k], [w * 1.6, .35 * k]].forEach(([lw, a]) => { g.strokeStyle = rgba(col, a); g.lineWidth = lw; path(g, pts); g.stroke(); });
  g.globalCompositeOperation = 'source-over'; g.strokeStyle = col; g.lineWidth = w; path(g, pts); g.stroke(); g.restore(); }
function dot(g, x, y, r, col, halo = 3) { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 0, x, y, r * halo * 2); gr.addColorStop(0, rgba(col, .55)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * halo * 2, 0, 7); g.fill(); g.restore(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function hline(g, f, y, col, label, dash = [6, 5]) { g.save(); g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = 1.4; g.beginPath(); g.moveTo(f.p.l, f.Y(y)); g.lineTo(f.W - f.p.r, f.Y(y)); g.stroke(); g.setLineDash([]); if (label) { g.font = `600 10.5px ${MONO}`; g.fillStyle = col; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText(label, f.W - f.p.r - 2, f.Y(y) - 3); } g.restore(); }
function pill(g, x, y, text, col, align = 'center') { g.save(); g.font = `600 10.5px ${MONO}`; const w = g.measureText(text).width + 12; const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; g.fillStyle = 'rgba(2,6,12,.85)'; g.strokeStyle = rgba(col, .7); g.lineWidth = 1; g.beginPath(); g.roundRect(x0, y - 9, w, 18, 9); g.fill(); g.stroke(); g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, x0 + 6, y + .5); g.restore(); }
const UNI = [[/_\{n\+1\}/g, 'ₙ₊₁'], [/_min/g, 'ₘᵢₙ'], [/_max/g, 'ₘₐₓ'], [/_\{?on\}?/g, 'ₒₙ'], [/_\{?off\}?/g, 'ₒff'], [/_N/g, 'ɴ'], [/_n/g, 'ₙ'], [/_i/g, 'ᵢ'], [/_k/g, 'ₖ'], [/_p/g, 'ₚ'], [/_1/g, '₁'], [/_∞/g, '∞']];
const uni = t => typeof t === 'string' && t.includes('_') ? UNI.reduce((a, [r, v]) => a.replace(r, v), t) : t;
const subs = h => h.replace(/([A-Za-zλτ])_\{([^}]+)\}/g, '$1<sub>$2</sub>').replace(/([A-Za-zλτ])_([A-Za-z0-9∞]+)/g, '$1<sub>$2</sub>');
const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

/* ---------- the models ---------- */
const L = 20;
const MODELS = [
{ id: 'one', part: '(a)', title: 'One electrode', h: .62,
  blurb: 'Each electrode is loudest at its own spot and fades exponentially. Bigger λ means a tighter, sharper field. Drag the electrode.',
  tex: String.raw`E_i(x)=\htmlClass{v-E}{E_0}\,e^{-\htmlClass{v-l}{\lambda}\,|x-x_i|}`,
  params: [{ k: 'lam', n: 'λ', min: .2, max: 2, step: .01, v: .75, u: 'mm⁻¹' }, { k: 'E0', n: 'E₀', min: .5, max: 2, step: .05, v: 1 }],
  scale: P => ({ l: .8 + .6 * (P.lam - .2) / 1.8, E: .8 + .5 * (P.E0 - .5) / 1.5 }),
  init: S => { S.xi = 0; S.parts = []; },
  ro: P => [[`half-distance ln2/λ = <b>${fmt(Math.LN2 / P.lam)} mm</b>`], [`2 mm away: <b>${fmt(P.E0 * Math.exp(-2 * P.lam))} E₀</b>`]],
  pointer(e, f, P, S) { if (e.type !== 'up') S.xi = clamp(S.f.ix(e.x), -5.5, 5.5); },
  draw(g, W, H, P, t, dt, S) {
    const strip = H * .34, f = frameOf(W, H, -6, 6, 0, 2.1, { t: strip + 16 }); S.f = f;
    const E = x => P.E0 * Math.exp(-P.lam * Math.abs(x - S.xi));
    // nerve strip: fibres light up with E
    for (let k = 0; k <= 90; k++) { const x = -6 + 12 * k / 90, v = E(x) / 2; const px = f.X(x); g.strokeStyle = rgba(C.cy, .07 + .85 * v); g.lineWidth = 1.6; g.beginPath(); g.moveTo(px, 10); g.bezierCurveTo(px + 4, strip * .4, px - 4, strip * .7, px, strip); g.stroke(); }
    const ex = f.X(S.xi), ey = strip * .55, rad = (f.X(1 / P.lam) - f.X(0)) * 1.4;
    const gr = g.createRadialGradient(ex, ey, 0, ex, ey, rad); gr.addColorStop(0, rgba(C.cy, .45 * P.E0 / 2 + .15)); gr.addColorStop(1, rgba(C.cy, 0));
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(0, 0, W, strip + 6);
    if (S.parts.length < 70 && rand() < .9) S.parts.push({ x: S.xi, v: (rand() < .5 ? -1 : 1) * (1.2 + rand() * 2), y: ey + (rand() - .5) * strip * .7, life: 1 });
    S.parts = S.parts.filter(p => { p.x += p.v * dt; p.life = Math.exp(-P.lam * Math.abs(p.x - S.xi)); g.fillStyle = rgba('#bff8ff', p.life * .9); g.beginPath(); g.arc(f.X(p.x), p.y, 1.6, 0, 7); g.fill(); return p.life > .04 && Math.abs(p.x) < 6.5; });
    g.restore();
    dot(g, ex, ey, 6, C.au, 2.4); g.fillStyle = '#02050a'; g.font = `700 9px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('i', ex, ey + .5);
    axes(g, f, { xl: 'x (mm)', yl: 'E/E₀' });
    const pts = []; for (let k = 0; k <= 240; k++) { const x = -6 + 12 * k / 240; pts.push([f.X(x), f.Y(E(x))]); }
    const fill = g.createLinearGradient(0, f.Y(2), 0, f.Y(0)); fill.addColorStop(0, rgba(C.cy, .35)); fill.addColorStop(1, rgba(C.cy, 0));
    g.fillStyle = fill; path(g, pts); g.lineTo(f.X(6), f.Y(0)); g.lineTo(f.X(-6), f.Y(0)); g.fill();
    glow(g, pts, C.cy, 2);
    const hd = Math.LN2 / P.lam; hline(g, f, P.E0 / 2, rgba(C.au, .9), 'half');
    [-1, 1].forEach(s => { const x = S.xi + s * hd; if (Math.abs(x) < 6) dot(g, f.X(x), f.Y(P.E0 / 2), 3.5, C.au, 2); });
    if (Math.abs(S.xi + hd) < 6 && Math.abs(S.xi - hd) < 6 || true) pill(g, f.X(S.xi), f.Y(P.E0 / 2) + 18, `ln2/λ = ${fmt(hd)} mm`, C.au);
  } },

{ id: 'pow', part: '(b)', title: 'Equal spacing turns every sum into powers of r', h: .6,
  blurb: 'Neighbours k spacings away add rᵏ. Tap an electrode to see what everyone else sends it; the stack shows the geometric series.',
  tex: String.raw`\begin{gathered}E_j(x_i)=E_0\,\htmlClass{v-r}{r}^{\,|i-j|},\qquad r=e^{-\lambda d},\ d=\tfrac{L}{\htmlClass{v-N}{N}-1}\\[2pt] \sum_{k=1}^{m}\htmlClass{v-r}{r}^{k}=\frac{r\,(1-r^{m})}{1-r}\end{gathered}`,
  params: [{ k: 'N', n: 'N', min: 3, max: 24, step: 1, v: 12 }, { k: 'lam', n: 'λ', min: .2, max: 2, step: .01, v: .75, u: 'mm⁻¹' }],
  scale: P => { const r = M.r(P.N, L, P.lam); return { r: .75 + .9 * r, N: .8 + .5 * (P.N - 3) / 21 }; },
  init: S => { S.i = 4; S.h = []; },
  ro: (P, S) => { const r = M.r(P.N, L, P.lam), i = Math.min(S.i, P.N); return [[`d = <b>${fmt(L / (P.N - 1))} mm</b>`], [`r = e^(−λd) = <b>${fmt(r, 3)}</b>`], [`R_${i} = <b>${fmt(M.R(i, P.N, L, P.lam), 3)}</b>`]]; },
  pointer(e, f, P, S) { if (e.type !== 'down') return; const fr = S.f; const x = fr.ix(e.x); S.i = clamp(Math.round(x / (L / (P.N - 1))) + 1, 1, P.N); },
  draw(g, W, H, P, t, dt, S) {
    const colW = Math.min(110, W * .22), f = frameOf(W - colW, H, -0.8, L + .8, 0, 1.12, { l: 14, b: 34, t: 22 }); S.f = f;
    const N = P.N, d = L / (N - 1), r = M.r(N, L, P.lam); S.i = Math.min(S.i, N);
    g.strokeStyle = C.axis; g.beginPath(); g.moveTo(f.X(-.8), f.Y(0)); g.lineTo(f.X(L + .8), f.Y(0)); g.stroke();
    const bw = Math.max(4, Math.min(22, (f.X(d) - f.X(0)) * .55));
    for (let j = 1; j <= N; j++) {
      const k = Math.abs(j - S.i), target = j === S.i ? 1 : Math.pow(r, k); S.h[j] = lerp(S.h[j] ?? 0, target, Math.min(1, dt * 7));
      const x = f.X((j - 1) * d), y = f.Y(S.h[j]);
      const col = j === S.i ? C.au : C.cy; const gr = g.createLinearGradient(0, y, 0, f.Y(0)); gr.addColorStop(0, rgba(col, .95)); gr.addColorStop(1, rgba(col, .12));
      g.fillStyle = gr; g.beginPath(); g.roundRect(x - bw / 2, y, bw, f.Y(0) - y, [4, 4, 0, 0]); g.fill();
      if (j !== S.i && k <= 3 && W > 340) { g.fillStyle = C.ink; g.font = `10px ${MONO}`; g.textAlign = 'center'; g.fillText(k === 1 ? 'r' : 'r' + '⁰¹²³'[k], x, y - 7); }
      dot(g, x, f.Y(0) + 12, j === S.i ? 5 : 3.2, j === S.i ? C.au : C.cy, 1.6);
    }
    g.fillStyle = C.mute; g.font = `10px ${MONO}`; g.textAlign = 'left'; g.fillText('tap an electrode', f.p.l, 12);
    // stacked geometric series column
    const cx = W - colW + 14, cw = colW - 30, lim = 2 * r / (1 - r), top = Math.max(lim, 1) * 1.08, Yc = v => f.Y(0) - v / top * (f.Y(0) - 22);
    let acc = 0; const terms = [];
    for (let k = 1; k < Math.max(S.i, N - S.i + 1); k++) { if (S.i - k >= 1) terms.push(Math.pow(r, k)); if (S.i + k <= N) terms.push(Math.pow(r, k)); }
    terms.sort((a, b) => b - a);
    terms.forEach((v, n) => { const y0 = Yc(acc), y1 = Yc(acc + v); g.fillStyle = rgba(n % 2 ? C.vi : C.cy, .25 + .55 * Math.min(1, v / r)); g.fillRect(cx, y1 + .5, cw, Math.max(0, y0 - y1 - 1)); acc += v; });
    g.save(); g.setLineDash([4, 4]); g.strokeStyle = C.au; g.beginPath(); g.moveTo(cx - 4, Yc(lim)); g.lineTo(cx + cw + 4, Yc(lim)); g.stroke(); g.restore();
    g.fillStyle = C.au; g.font = `600 10px ${MONO}`; g.textAlign = 'center'; g.fillText('2r/(1−r)', cx + cw / 2, Yc(lim) - 6);
    g.fillStyle = C.ink; g.fillText('Σ = ' + fmt(acc, 3), cx + cw / 2, f.Y(0) + 14);
  } },

{ id: 'sum', part: '(b)', title: 'Superposition S_N: the total signal', h: .62, tag: 'S_N(x) · live',
  blurb: 'Add every electrode together. Wherever the total drops below S_min the nerve goes quiet: a dead zone. Drag the dashed line to move S_min.',
  tex: String.raw`S_N(x)=\sum_{i=1}^{\htmlClass{v-N}{N}}E_0\,e^{-\htmlClass{v-l}{\lambda}\,|x-x_i|}\;\ge\;\htmlClass{v-s}{S_{\min}}`,
  params: [{ k: 'N', n: 'N', min: 2, max: 30, step: 1, v: 12 }, { k: 'lam', n: 'λ', min: .2, max: 2, step: .01, v: .75, u: 'mm⁻¹' }, { k: 'Smin', n: 'S_min', min: .3, max: 2.5, step: .05, v: 1 }],
  scale: P => ({ N: .75 + .7 * (P.N - 2) / 28, l: .8 + .6 * (P.lam - .2) / 1.8, s: .8 + .6 * (P.Smin - .3) / 2.2 }),
  init: S => {},
  status: P => { const m = M.lowestS(P.N, L, P.lam); return m >= P.Smin; },
  ro: P => { const m = M.lowestS(P.N, L, P.lam); let dead = 0; for (let k = 0; k <= 400; k++) if (M.S(L * k / 400, P.N, L, P.lam) < P.Smin) dead++; const ok = m >= P.Smin;
    return [[`min S_N = <b>${fmt(m, 3)} E₀</b>`], [ok ? '✓ no dead zones' : `✗ dead zone ${Math.round(dead / 4.01)}% of array`, ok ? 'ok' : 'bad']]; },
  grab: (e, P, S) => S.f && Math.abs(S.f.Y(P.Smin) - e.y) < 36,
  pointer(e, f, P, S, set) { if (S.grab && e.type !== 'up') set('Smin', clamp(Math.round(S.f.iy(e.y) / .05) * .05, .3, 2.5)); },
  draw(g, W, H, P, t, dt, S) {
    const N = P.N, d = L / (N - 1), Sx = x => M.S(x, N, L, P.lam), ymax = Math.max(M.highestS(N, L, P.lam) * 1.12, P.Smin * 1.45, 1.4);
    const f = frameOf(W, H, 0, L, 0, ymax, { b: 30 }); S.f = f;
    axes(g, f, { xl: 'x (mm)', yl: 'S/E₀' });
    // individual tents
    g.lineWidth = 1; for (let i = 0; i < N; i++) { const xi = i * d; g.strokeStyle = rgba(C.cy, .16); g.beginPath(); for (let k = 0; k <= 60; k++) { const x = clamp(xi - 6 + 12 * k / 60, 0, L); const px = f.X(x), py = f.Y(Math.exp(-P.lam * Math.abs(x - xi))); k ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
    const n = 360, pts = []; for (let k = 0; k <= n; k++) { const x = L * k / n; pts.push([f.X(x), f.Y(Sx(x)), Sx(x)]); }
    // dead zones (red, pulsing)
    const pulse = .28 + .14 * Math.sin(t * 5);
    g.fillStyle = rgba(C.rd, pulse); let inDead = false, deadStart = 0, widest = [0, 0];
    for (let k = 0; k <= n; k++) { const below = pts[k][2] < P.Smin; if (below && !inDead) { inDead = true; deadStart = k; } if ((!below || k === n) && inDead) { inDead = false; const a = deadStart, b = k; g.beginPath(); g.moveTo(pts[a][0], f.Y(P.Smin)); for (let j = a; j <= b; j++) g.lineTo(pts[j][0], pts[j][1]); g.lineTo(pts[b][0], f.Y(P.Smin)); g.fill(); if (b - a > widest[1] - widest[0]) widest = [a, b]; } }
    hline(g, f, P.Smin, C.au, ''); g.font = `600 10.5px ${MONO}`; g.fillStyle = C.au; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText('S_min = ' + fmt(P.Smin), f.p.l + 6, f.Y(P.Smin) - 3);
    // wave: each electrode sends out ripples in turn; a soft crest travels along S_N
    const per = 2.4, ph = t % per;
    for (let i = 0; i < N; i++) {
      const xi = i * d, t0 = ph - (i / N) * per * .55; if (t0 < 0) continue;
      for (let r = 0; r < 2; r++) { const age = t0 - r * .35; if (age < 0 || age > 1.2) continue;
        const rad = (f.X(age * 3.2 / P.lam) - f.X(0)), a = .32 * Math.exp(-age * 2.6);
        g.strokeStyle = rgba(C.cy, a); g.lineWidth = 1.4; g.beginPath(); g.ellipse(f.X(xi), f.Y(0), rad, rad * .55, 0, Math.PI, 2 * Math.PI); g.stroke(); }
    }
    glow(g, pts.map(p => [p[0], p[1]]), C.cy, 2.1, 1.05);
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const crest = (t * .28) % 1.3 - .15;
    for (let k = 0; k < n; k++) { const u = k / n, w = Math.exp(-Math.pow((u - crest) / .07, 2)) + .35 * Math.exp(-Math.pow((u - crest + .5) / .06, 2));
      if (w < .03) continue; g.strokeStyle = rgba('#d8fbff', .75 * w); g.lineWidth = 2 + 4 * w; g.beginPath(); g.moveTo(pts[k][0], pts[k][1]); g.lineTo(pts[k + 1][0], pts[k + 1][1]); g.stroke(); }
    g.restore();
    for (let i = 0; i < N; i++) { const xi = i * d, t0 = ph - (i / N) * per * .55, act = t0 > 0 && t0 < .25 ? 1 - t0 / .25 : 0; dot(g, f.X(xi), f.Y(0), 3 + 2 * act, act > .1 ? '#e8fdff' : C.cy, 1.4 + 2 * act); }
    // weakest point
    // S_N is mirror-symmetric, so the left and right dips are equal up to rounding noise. Treat near-ties as ties and stick with
    // the previous pick (else the leftmost), so the arrow only moves when the weakest point really moves.
    let km = 0; pts.forEach((p, k) => { if (p[2] < pts[km][2]) km = k; });
    const tie = pts[km][2] + 1e-6 * Math.max(1, pts[km][2]);
    if (S.km != null && S.km < pts.length && pts[S.km][2] <= tie) km = S.km; else km = pts.findIndex(p => p[2] <= tie);
    S.km = km;
    const ok = pts[km][2] >= P.Smin; const [mx, my] = pts[km];
    g.fillStyle = ok ? C.gr : C.rd; g.beginPath(); g.moveTo(mx, my + 5); g.lineTo(mx - 6, my + 15); g.lineTo(mx + 6, my + 15); g.fill();
    if (widest[1] - widest[0] > 6) { const k = (widest[0] + widest[1]) >> 1; pill(g, pts[k][0], f.Y(P.Smin) + 26, 'DEAD ZONE', C.rd); }
    else pill(g, clamp(mx, 60, W - 60), my + 30, 'weakest ' + fmt(pts[km][2]), ok ? C.gr : C.rd);
  } },

{ id: 'xt', part: '(c)–(d)', title: 'Cross-talk R_i at every electrode', h: .6, tag: 'R_i · equalizer',
  blurb: 'R_i is how much the others leak onto electrode i. The middle one has neighbours on both sides, so it always peaks there. Drag the line to move R_max.',
  tex: String.raw`\begin{gathered}R_i=\frac{\htmlClass{v-r}{r}\,\big(2-r^{\,i-1}-r^{\,N-i}\big)}{1-r}\;\le\;\htmlClass{v-R}{R_{\max}}\\[2pt] \max R_i=R_{\lceil N/2\rceil}\end{gathered}`,
  params: [{ k: 'N', n: 'N', min: 3, max: 30, step: 1, v: 12 }, { k: 'lam', n: 'λ', min: .2, max: 2, step: .01, v: .75, u: 'mm⁻¹' }, { k: 'Rmax', n: 'R_max', min: .2, max: 3, step: .05, v: 1 }],
  scale: P => ({ r: .75 + .9 * M.r(P.N, L, P.lam), R: .8 + .6 * (P.Rmax - .2) / 2.8 }),
  init: S => { S.v = []; S.peak = []; },
  status: P => M.Rmax(P.N, L, P.lam) <= P.Rmax,
  ro: P => { const m = M.Rmax(P.N, L, P.lam), over = M.Rall(P.N, L, P.lam).filter(v => v > P.Rmax).length; return [[`max R_i = <b>${fmt(m, 3)}</b> (i = ${Math.ceil(P.N / 2)})`], [over ? `✗ ${over} electrode${over > 1 ? 's' : ''} over R_max` : '✓ all under R_max', over ? 'bad' : 'ok']]; },
  grab: (e, P, S) => S.f && Math.abs(S.f.Y(P.Rmax) - e.y) < 36,
  pointer(e, f, P, S, set) { if (S.grab && e.type !== 'up') set('Rmax', clamp(Math.round(S.f.iy(e.y) / .05) * .05, .2, 3)); },
  draw(g, W, H, P, t, dt, S) {
    const N = P.N, R = M.Rall(N, L, P.lam), top = Math.max(Math.max(...R) * 1.15, P.Rmax * 1.3, 1.2);
    const f = frameOf(W, H, .5, N + .5, 0, top, { b: 28 }); S.f = f;
    axes(g, f, { yl: 'R_i', xt: N <= 16 ? Array.from({ length: N }, (_, k) => k + 1) : [1, Math.ceil(N / 2), N] });
    const bw = (f.X(1.5) - f.X(.5)) * .7, seg = 7, gap = 2;
    for (let i = 1; i <= N; i++) {
      const target = R[i - 1] * (1 + .015 * Math.sin(t * 9 + i * 1.7)); S.v[i] = lerp(S.v[i] ?? 0, target, Math.min(1, dt * 8));
      S.peak[i] = Math.max((S.peak[i] ?? 0) - dt * .25 * top, S.v[i]);
      const x = f.X(i) - bw / 2, yBase = f.Y(0), yTop = f.Y(S.v[i]), yLim = f.Y(P.Rmax);
      for (let y = yBase - seg; y >= yTop - .1; y -= seg + gap) {
        const over = y < yLim; const a = .35 + .65 * (1 - (y - f.p.t) / (yBase - f.p.t)) * .6 + .25;
        g.fillStyle = over ? rgba(C.rd, Math.min(1, a + .2)) : rgba(C.gr, a); g.fillRect(x, Math.max(y, yTop), bw, Math.min(seg, y + seg - Math.max(y, yTop)));
        if (over) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(C.rd, .15); g.fillRect(x - 3, y - 3, bw + 6, seg + 6); g.restore(); }
      }
      g.fillStyle = S.peak[i] * 1 > P.Rmax ? C.rd : '#c9ffe0'; g.fillRect(x, f.Y(S.peak[i]) - 2, bw, 2);
    }
    hline(g, f, P.Rmax, C.au, 'R_max = ' + fmt(P.Rmax));
    const ic = Math.ceil(N / 2); pill(g, f.X(ic), f.Y(R[ic - 1]) - 16, 'max', R[ic - 1] > P.Rmax ? C.rd : C.gr);
  } },

{ id: 'thm', part: '(e)', title: 'Theorem 1: where the weakest point hides', h: .82, tag: 'balance of pulls',
  blurb: 'Inside one gap, purple is the pull from every electrode on the left (A_k) and gold from the right (B_k). S_N is their sum, and its dip sits exactly where the two pulls are equal.',
  tex: String.raw`\begin{gathered}\underbrace{\htmlClass{v-A}{A_k}\,e^{-\lambda t}}_{\text{left pull}}=\underbrace{\htmlClass{v-B}{B_k}\,e^{-\lambda(d-t)}}_{\text{right pull}}\ \Longrightarrow\ t_k^{*}=\frac{d}{2}+\frac{1}{2\lambda}\ln\frac{A_k}{B_k}\\[2pt] \min_{[x_k,x_{k+1}]}S_N=2E_0e^{-\lambda d/2}\sqrt{A_kB_k}\end{gathered}`,
  params: [{ k: 'k', n: 'gap k', min: 1, max: 11, step: 1, v: 1 }, { k: 'N', n: 'N', min: 3, max: 24, step: 1, v: 12 }, { k: 'lam', n: 'λ', min: .2, max: 2, step: .01, v: .75, u: 'mm⁻¹' }],
  scale: P => { const G = M.gap(Math.min(P.k, P.N - 1), P.N, L, P.lam), s = G.A / (G.A + G.B); return { A: .7 + 1.0 * s, B: .7 + 1.0 * (1 - s) }; },
  link: (P, set, el) => { const mx = P.N - 1; el.k.max = mx; if (P.k > mx) set('k', mx); },
  init: S => { S.ph = 0; },
  ro: P => { const G = M.gap(Math.min(P.k, P.N - 1), P.N, L, P.lam), d = L / (P.N - 1); return [[`A_k = <b>${fmt(G.A)}</b>`], [`B_k = <b>${fmt(G.B)}</b>`], [`t* = <b>${fmt(G.t, 3)} mm</b> vs d/2 = ${fmt(d / 2, 3)}`], G.clamped ? ['pulls never balance here: minimum at the end of the gap', 'bad'] : [`min = <b>${fmt(G.val, 3)} E₀</b>`]]; },
  pointer(e, f, P, S, set) { if (e.type !== 'down' || e.y > S.strip) return; const x = S.fo.ix(e.x), d = L / (P.N - 1); set('k', clamp(Math.floor(x / d) + 1, 1, P.N - 1)); },
  draw(g, W, H, P, t, dt, S) {
    const N = P.N, k = Math.min(P.k, N - 1), d = L / (N - 1), G = M.gap(k, N, L, P.lam), xk = (k - 1) * d;
    // overview strip (tap to pick a gap)
    const strip = 40; S.strip = strip + 6; const fo = frameOf(W, strip, 0, L, 0, 1, { l: 14, r: 14, t: 6, b: 10 }); S.fo = fo;
    g.fillStyle = rgba(C.cy, .14); g.fillRect(fo.X(xk), 4, fo.X(xk + d) - fo.X(xk), strip - 8);
    g.strokeStyle = rgba(C.cy, .5); g.beginPath(); for (let q = 0; q <= 200; q++) { const x = L * q / 200, y = strip - 8 - (M.S(x, N, L, P.lam) / M.highestS(N, L, P.lam)) * (strip - 16); q ? g.lineTo(fo.X(x), y) : g.moveTo(fo.X(x), y); } g.stroke();
    for (let i = 0; i < N; i++) { g.fillStyle = C.cy; g.beginPath(); g.arc(fo.X(i * d), strip - 5, 2, 0, 7); g.fill(); }
    g.fillStyle = C.mute; g.font = `10px ${MONO}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(`gap ${k}: [x${k}, x${k + 1}] · tap the strip to pick`, 14, strip + 1);
    // zoomed gap: left pull, right pull, and their sum
    const Lp = tt => G.A * Math.exp(-P.lam * tt), Rp = tt => G.B * Math.exp(-P.lam * (d - tt)), Sx = tt => Lp(tt) + Rp(tt);
    const top = Math.max(Sx(0), Sx(d)) * 1.12;
    const f = frameOf(W, H, 0, d, 0, top, { t: strip + 62, b: 30, l: 40, r: 16 });
    axes(g, f, { xl: 't (mm)', xt: [0, +(d / 2).toFixed(2), +d.toFixed(2)], yt: [0, +(top / 2).toFixed(2)] });
    const line = (fn, n = 120) => { const a = []; for (let q = 0; q <= n; q++) { const tt = d * q / n; a.push([f.X(tt), f.Y(fn(tt))]); } return a; };
    const fillUnder = (fn, col) => { const a = line(fn); const gr = g.createLinearGradient(0, f.p.t, 0, f.Y(0)); gr.addColorStop(0, rgba(col, .22)); gr.addColorStop(1, rgba(col, .02)); g.fillStyle = gr; path(g, a); g.lineTo(f.X(d), f.Y(0)); g.lineTo(f.X(0), f.Y(0)); g.fill(); };
    fillUnder(Lp, C.vi); fillUnder(Rp, C.au);
    glow(g, line(Lp), C.vi, 1.8, .8); glow(g, line(Rp), C.au, 1.8, .8); glow(g, line(Sx), C.cy, 2.3, 1.1);
    g.save(); g.setLineDash([3, 5]); g.strokeStyle = rgba(C.ink, .3); g.beginPath(); g.moveTo(f.X(d / 2), f.p.t); g.lineTo(f.X(d / 2), H - f.p.b); g.stroke(); g.restore();
    g.font = `600 11px ${MONO}`; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = C.vi; g.fillText('left pull', f.X(0) + 6, f.Y(Lp(d * .08)) + 8); g.textAlign = 'right'; g.fillStyle = C.au; g.fillText('right pull', f.X(d) - 6, f.Y(Rp(d * .92)) + 8);
    g.textBaseline = 'bottom'; g.fillStyle = C.cy; g.textAlign = 'center'; g.fillText('S_N = left + right', f.X(d / 2), f.Y(Sx(d / 2)) - 8);
    // scanner: compare the two pulls at a moving t, and flash when they balance
    S.ph = (S.ph + dt * .22) % 2; const u = S.ph < 1 ? S.ph : 2 - S.ph, ts = d * (.04 + .92 * u);
    const lv = Lp(ts), rv = Rp(ts), bal = Math.abs(lv - rv) / (lv + rv) < .06;
    g.strokeStyle = rgba('#ffffff', .35); g.lineWidth = 1; g.beginPath(); g.moveTo(f.X(ts), f.p.t); g.lineTo(f.X(ts), f.Y(0)); g.stroke();
    dot(g, f.X(ts), f.Y(lv), 3.5, C.vi, 1.6); dot(g, f.X(ts), f.Y(rv), 3.5, C.au, 1.6); dot(g, f.X(ts), f.Y(Sx(ts)), 3.5, '#ffffff', 1.6);
    const bx = 14, by = strip + 20, bw = W - 14 - 58 - 70, mx = Math.max(lv, rv, 1e-6);
    g.fillStyle = bal ? C.gr : C.mute; g.font = `600 10px ${MONO}`; g.textAlign = 'right'; g.textBaseline = 'top'; g.fillText(bal ? 'EQUAL' : 'at the line', W - 14, by + 8);
    g.fillStyle = C.vi; g.fillRect(bx + 44, by + 2, bw * lv / mx, 9); g.fillStyle = C.au; g.fillRect(bx + 44, by + 17, bw * rv / mx, 9);
    g.font = `10px ${MONO}`; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = C.vi; g.fillText('left', bx, by + 1); g.fillStyle = C.au; g.fillText('right', bx, by + 16);
    // the balance point = the minimum
    if (!G.clamped) { const X = f.X(G.t); g.save(); g.setLineDash([4, 4]); g.strokeStyle = bal ? C.gr : rgba(C.gr, .6); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X, f.Y(Lp(G.t))); g.lineTo(X, f.Y(G.val)); g.stroke(); g.restore();
      dot(g, X, f.Y(Lp(G.t)), bal ? 6 : 4, C.gr, bal ? 3 : 1.8); dot(g, X, f.Y(G.val), bal ? 7 : 5, C.gr, bal ? 3.2 : 2);
      pill(g, clamp(X, 80, W - 80), Math.min(H - f.p.b - 12, f.Y(Lp(G.t)) + 24), bal ? 'equal pulls → minimum' : 't* = ' + fmt(G.t, 3) + ' mm', C.gr); }
    else { const X = f.X(G.t); dot(g, X, f.Y(G.val), 5, C.rd, 2); pill(g, clamp(X, 80, W - 80), f.Y(G.val) - 18, 'no balance: endpoint', C.rd); }
  } },

{ id: 'map', part: '(f)', title: 'The design space: which N work?', h: .74, tag: 'drag the crosshair',
  blurb: 'Every (N, λ) pair is tested against both rules. Teal passes. Drag the crosshair: the bright bar shows how much λ can be wrong before that N fails.',
  tex: String.raw`\mathcal F=\big\{N:\ \min S_N\ge\htmlClass{v-s}{S_{\min}},\ \ \max R_i\le\htmlClass{v-R}{R_{\max}}\big\}`,
  params: [{ k: 'Smin', n: 'S_min', min: .5, max: 1.6, step: .05, v: 1 }, { k: 'Rmax', n: 'R_max', min: .4, max: 2.5, step: .05, v: 1 }],
  scale: P => ({ s: .8 + .6 * (P.Smin - .5) / 1.1, R: .8 + .6 * (P.Rmax - .4) / 2.1 }),
  init: S => { S.N = 12; S.lam = .75; S.key = ''; S.sweep = 0; },
  ro: (P, S) => { const w = M.window(L, S.lam, P.Smin, P.Rmax, 1, 30), b = M.lamBand(S.N, L, P.Smin, P.Rmax); const ok = M.feasible(S.N, L, S.lam, P.Smin, P.Rmax);
    return [[`λ = ${fmt(S.lam)}: 𝓕 = <b>${w.length ? (w.length > 1 ? `{${w[0]}…${w[w.length - 1]}}` : `{${w[0]}}`) : '∅'}</b>`], [b ? `N = ${S.N} passes λ ∈ <b>[${fmt(b[0])}, ${fmt(b[1])}]</b>` : `N = ${S.N} never passes`], [ok ? `✓ N = ${S.N} works here` : `✗ N = ${S.N} fails here`, ok ? 'ok' : 'bad']]; },
  grab: (e, P, S) => S.f && Math.hypot(e.x - S.f.X(S.N), e.y - S.f.Y(S.lam)) < 48,
  pointer(e, f, P, S) { const place = () => { S.N = clamp(Math.round(S.f.ix(e.x)), 2, 30); S.lam = clamp(S.f.iy(e.y), .2, 1.5); };
    if (e.type === 'down') { S.dn = e; if (S.grab) place(); return; }
    if (e.type === 'up') { if (!S.grab && S.dn && Math.hypot(e.x - S.dn.x, e.y - S.dn.y) < 12) place(); return; }
    if (S.grab) place(); },
  draw(g, W, H, P, t, dt, S) {
    const f = frameOf(W, H, 1.5, 30.5, .2, 1.5, { b: 30, l: 40 }); S.f = f;
    const key = P.Smin + '|' + P.Rmax + '|' + W + '|' + H;
    if (S.key !== key) { S.key = key; const off = S.off || (S.off = document.createElement('canvas')); const dpr = g.getTransform().a; off.width = W * dpr; off.height = H * dpr; const o = off.getContext('2d'); o.scale(dpr, dpr);
      const nl = 66; for (let N = 2; N <= 30; N++) for (let j = 0; j < nl; j++) { const lam = .2 + 1.3 * (j + .5) / nl; const s = M.lowestS(N, L, lam) >= P.Smin, r = M.Rmax(N, L, lam) <= P.Rmax;
        o.fillStyle = s && r ? 'rgba(47,214,200,.62)' : !s ? 'rgba(255,77,109,.30)' : 'rgba(255,207,90,.30)';
        const x0 = f.X(N - .5), x1 = f.X(N + .5), y0 = f.Y(.2 + 1.3 * (j + 1) / nl), y1 = f.Y(.2 + 1.3 * j / nl); o.fillRect(x0 + .4, y0 + .2, x1 - x0 - .8, y1 - y0 - .2); }
      S.bands = []; for (let N = 2; N <= 30; N++) S.bands[N] = M.lamBand(N, L, P.Smin, P.Rmax); }
    g.drawImage(S.off, 0, 0, W, H);
    axes(g, f, { xl: 'electrodes N', yl: 'λ (mm⁻¹)', grid: false });
    S.sweep = (S.sweep + dt * .35) % 1.4; const sx = f.p.l + (W - f.p.l) * (S.sweep - .2); const sg = g.createLinearGradient(sx - 40, 0, sx + 40, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(190,250,255,.10)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = sg; g.fillRect(f.p.l, f.p.t, W - f.p.l - f.p.r, H - f.p.t - f.p.b);
    g.font = `600 10px ${MONO}`; g.textAlign = 'left'; g.fillStyle = C.rd; g.fillText('dead zones', f.X(5), f.Y(1.36)); g.fillStyle = C.au; g.textAlign = 'right'; g.fillText('cross-talk', f.X(30), f.Y(.34));
    const b = S.bands[S.N]; const X = f.X(S.N), Yl = f.Y(S.lam);
    if (b) { const y0 = f.Y(Math.min(1.5, b[1])), y1 = f.Y(Math.max(.2, b[0])); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(62,240,138,.35)'; g.fillRect(X - 7, y0, 14, y1 - y0); g.restore(); g.strokeStyle = C.gr; g.lineWidth = 1.5; g.strokeRect(X - 7, y0, 14, y1 - y0);
      const up = (b[1] - S.lam) / S.lam * 100, dn = (S.lam - b[0]) / S.lam * 100; if (S.lam >= b[0] && S.lam <= b[1]) { pill(g, X + 12, y0 + 2, `+${fmt(up, 0)}%`, C.gr, 'left'); pill(g, X + 12, y1 - 2, `−${fmt(dn, 0)}%`, C.gr, 'left'); } }
    g.save(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(f.p.l, Yl); g.lineTo(W - f.p.r, Yl); g.moveTo(X, f.p.t); g.lineTo(X, H - f.p.b); g.stroke(); g.restore();
    const ok = M.feasible(S.N, L, S.lam, P.Smin, P.Rmax); const pr = 7 + 3 * Math.sin(t * 5);
    g.strokeStyle = ok ? C.gr : C.rd; g.lineWidth = 2; g.beginPath(); g.arc(X, Yl, pr, 0, 7); g.stroke(); dot(g, X, Yl, 3, ok ? C.gr : C.rd, 2);
    pill(g, Math.max(f.p.l + 90, X - 14), Math.min(H - f.p.b - 12, Yl + 24), `N=${S.N}, λ=${fmt(S.lam)}`, ok ? C.gr : C.rd, 'right');
  } },

{ id: 'dose', part: '(g)', title: 'Electrical dose I_N', h: .55, tag: 'area = charge',
  blurb: 'The area under S_N is the total stimulation delivered. More electrodes or a slower fade both pour in more charge.',
  tex: String.raw`I_N=\int_0^L S_N\,dx=\frac{2E_0}{\htmlClass{v-l}{\lambda}}\Big[\htmlClass{v-N}{N}-\frac{1-r^{N}}{1-r}\Big]`,
  params: [{ k: 'N', n: 'N', min: 2, max: 30, step: 1, v: 12 }, { k: 'lam', n: 'λ', min: .2, max: 2, step: .01, v: .75, u: 'mm⁻¹' }],
  scale: P => ({ N: .75 + .7 * (P.N - 2) / 28, l: .8 + .6 * (P.lam - .2) / 1.8 }),
  init: S => { S.p = []; S.shown = 0; },
  ro: P => [[`I_N = <b>${fmt(M.I(P.N, L, P.lam), 2)} mV·mm</b>`], [`per electrode ≈ <b>${fmt(M.I(P.N, L, P.lam) / P.N, 2)}</b>`]],
  draw(g, W, H, P, t, dt, S) {
    const N = P.N, ymax = Math.max(M.highestS(N, L, P.lam) * 1.15, 1.2), f = frameOf(W, H, 0, L, 0, ymax, { b: 28 });
    axes(g, f, { xl: 'x (mm)', yl: 'S_N' });
    const pts = []; for (let k = 0; k <= 240; k++) { const x = L * k / 240; pts.push([f.X(x), f.Y(M.S(x, N, L, P.lam))]); }
    const gr = g.createLinearGradient(0, f.p.t, 0, f.Y(0)); gr.addColorStop(0, rgba(C.vi, .45)); gr.addColorStop(1, rgba(C.cy, .08));
    g.fillStyle = gr; path(g, pts); g.lineTo(f.X(L), f.Y(0)); g.lineTo(f.X(0), f.Y(0)); g.fill();
    while (S.p.length < 140) S.p.push({ x: rand() * L, u: rand(), v: .8 + rand() * 1.6 });
    g.save(); g.globalCompositeOperation = 'lighter';
    S.p.forEach(p => { p.x += p.v * dt * 2; if (p.x > L) { p.x = 0; p.u = rand(); } const top = M.S(p.x, N, L, P.lam); const y = f.Y(top * p.u); g.fillStyle = rgba('#d9c8ff', .65); g.fillRect(f.X(p.x), y, 2, 2); });
    g.restore();
    glow(g, pts, C.vi, 2);
    const I = M.I(N, L, P.lam); S.shown = lerp(S.shown, I, Math.min(1, dt * 6));
    g.fillStyle = 'rgba(2,6,12,.75)'; g.beginPath(); g.roundRect(W - 150, 10, 138, Math.min(34, W * .08) + 26, 10); g.fill(); g.font = `700 ${Math.min(34, W * .08)}px ${MONO}`; g.fillStyle = '#efe6ff'; g.textAlign = 'right'; g.textBaseline = 'top'; g.shadowColor = C.vi; g.shadowBlur = 18; g.fillText(fmt(S.shown, 1), W - 16, 18); g.shadowBlur = 0;
    g.font = `10px ${MONO}`; g.fillStyle = C.mute; g.fillText('I_N (mV·mm)', W - 16, 18 + Math.min(34, W * .08) + 4);
  } },

{ id: 'mis', part: '(h)', title: 'Misplaced electrode: linear estimate vs truth', h: .66,
  blurb: 'Nudge the electrode by ε toward a target D mm away. The tangent line (linearization) is close for small ε and drifts as ε grows.',
  tex: String.raw`\begin{gathered}\Delta E\;\approx\;\htmlClass{v-l}{\lambda}\,E_0\,e^{-\lambda \htmlClass{v-D}{D}}\;\htmlClass{v-e}{\varepsilon}\\[2pt] \small \varepsilon>0\ \text{means toward the target}\end{gathered}`,
  params: [{ k: 'D', n: 'D', min: .5, max: 4, step: .05, v: 2, u: 'mm' }, { k: 'lam', n: 'λ', min: .2, max: 2, step: .01, v: .75, u: 'mm⁻¹' }, { k: 'eps', n: 'ε', min: -1, max: 1, step: .01, v: .1, u: 'mm' }],
  scale: P => ({ l: .8 + .6 * (P.lam - .2) / 1.8, D: .8 + .5 * (P.D - .5) / 3.5, e: .75 + .85 * Math.abs(P.eps) }),
  ro: P => { const lin = M.dElin(P.D, P.eps, P.lam), ex = M.dEexact(P.D, P.eps, P.lam), err = ex ? Math.abs((ex - lin) / ex) * 100 : 0; return [[`exact ΔE = <b>${fmt(ex, 4)}</b>`], [`linear = <b>${fmt(lin, 4)}</b>`], [`error ${fmt(err, 1)}% (≈ λ|ε|/2)`, err < 10 ? 'ok' : 'bad']]; },
  pointer(e, f, P, S, set) { if (e.type === 'up' || (e.type === 'down' && e.y > S.strip + 10)) { S.drag = false; return; } if (e.type === 'down') S.drag = true; if (S.drag) set('eps', clamp(Math.round(S.f0.ix(e.x) / .01) * .01, -1, 1)); },
  draw(g, W, H, P, t, dt, S) {
    const strip = 64; S.strip = strip;
    const f0 = frameOf(W, strip, -0.6, P.D + 1.25, 0, 1, { l: 24, r: 24, t: 8, b: 14 }); S.f0 = { ix: px => P.D - f0.ix(px) };
    const yy = strip / 2 + 2;
    g.strokeStyle = rgba(C.cy, .25); g.beginPath(); g.moveTo(f0.X(-0.6), yy); g.lineTo(f0.X(P.D + 1.25), yy); g.stroke();
    // target cell at distance D to the left of the original electrode (electrode at 0 -> drawn on the right)
    const Xp = x => f0.X(P.D - x); // x = position along line measured from the target... simple mirrored scale
    const tx = Xp(P.D), e0 = Xp(0), e1 = Xp(P.eps);
    dot(g, tx, yy, 6, C.gr, 2.6); g.fillStyle = C.gr; g.font = `600 10px ${MONO}`; g.textAlign = 'center'; g.fillText('target', tx, yy - 14);
    g.strokeStyle = rgba(C.ink, .4); g.setLineDash([3, 3]); g.beginPath(); g.arc(e0, yy, 6, 0, 7); g.stroke(); g.setLineDash([]);
    dot(g, e1, yy, 6, C.au, 2.4); g.fillStyle = C.au; g.fillText('electrode', e1, yy - 14);
    g.strokeStyle = C.au; g.lineWidth = 1.5; g.beginPath(); g.moveTo(e0, yy + 12); g.lineTo(e1, yy + 12); g.stroke(); if (Math.abs(e1 - e0) > 6) { const s = Math.sign(e1 - e0); g.beginPath(); g.moveTo(e1, yy + 12); g.lineTo(e1 - s * 5, yy + 8); g.lineTo(e1 - s * 5, yy + 16); g.fill(); }
    g.fillStyle = C.ink; g.fillText('ε = ' + fmt(P.eps), e0, yy + 26);
    g.fillStyle = C.mute; g.fillText('D = ' + fmt(P.D) + ' mm', (tx + e0) / 2, yy + 26);
    // plot change vs eps
    const ex = e => M.dEexact(P.D, e, P.lam), li = e => M.dElin(P.D, e, P.lam);
    const ys = [ex(-1), ex(1), li(-1), li(1)], lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * .12 + 1e-3;
    const f = frameOf(W, H, -1, 1, lo - pad, hi + pad, { t: strip + 12, b: 28, l: 46 }); axes(g, f, { xl: 'ε (mm)', yl: 'ΔE/E₀' });
    const pe = [], pl = []; for (let k = 0; k <= 120; k++) { const e = -1 + 2 * k / 120; pe.push([f.X(e), f.Y(ex(e))]); pl.push([f.X(e), f.Y(li(e))]); }
    g.fillStyle = rgba(C.rd, .22); g.beginPath(); const e = P.eps, n = 40; for (let k = 0; k <= n; k++) { const v = e * k / n; const px = f.X(v); k ? g.lineTo(px, f.Y(ex(v))) : g.moveTo(px, f.Y(ex(v))); } for (let k = n; k >= 0; k--) { const v = e * k / n; g.lineTo(f.X(v), f.Y(li(v))); } g.fill();
    glow(g, pe, C.cy, 2); g.save(); g.setLineDash([7, 5]); g.strokeStyle = C.au; g.lineWidth = 2; path(g, pl); g.stroke(); g.restore();
    dot(g, f.X(e), f.Y(ex(e)), 4.5, C.cy, 2); dot(g, f.X(e), f.Y(li(e)), 4, C.au, 2);
    g.font = `10px ${MONO}`; g.textAlign = 'left'; g.fillStyle = C.cy; g.fillText('— exact', f.p.l + 6, f.p.t + 10); g.fillStyle = C.au; g.fillText('- - linear', f.p.l + 6, f.p.t + 24);
  } },

{ id: 'ode', part: '(i)', title: 'One pulse: the tissue charges up', h: .58, tag: 'scope · R(t)',
  blurb: 'Starting from rest, the tissue charges toward E with time constant τ. T_p is how long it takes to reach a fraction p.',
  tex: String.raw`\begin{gathered}\frac{dR}{dt}=\frac{E-R}{\htmlClass{v-t}{\tau}},\ \ R(0)=0\\[2pt] R(t)=E\big(1-e^{-t/\tau}\big),\quad T_p=-\htmlClass{v-t}{\tau}\,\ln(1-\htmlClass{v-p}{p})\end{gathered}`,
  params: [{ k: 'tau', n: 'τ', min: .02, max: .4, step: .005, v: .1, u: 'ms' }, { k: 'p', n: 'p', min: .5, max: .99, step: .01, v: .95 }],
  scale: P => ({ t: .75 + .8 * (P.tau - .02) / .38, p: .8 + .6 * (P.p - .5) / .49 }),
  init: S => { S.sw = 0; },
  ro: P => [[`T_p = <b>${fmt(M.tP(P.p, P.tau), 3)} ms</b>`], [`= <b>${fmt(-Math.log(1 - P.p), 2)} τ</b>`]],
  draw(g, W, H, P, t, dt, S) {
    const f = frameOf(W, H, 0, 1, 0, 1.12, { b: 28 }); const off = S.off || (S.off = document.createElement('canvas'));
    const dpr = g.getTransform().a; if (off.width !== Math.round(W * dpr) || off.height !== Math.round(H * dpr)) { off.width = W * dpr; off.height = H * dpr; }
    const o = off.getContext('2d'); o.setTransform(dpr, 0, 0, dpr, 0, 0);
    // phosphor persistence
    o.globalCompositeOperation = 'destination-out'; o.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 1.6)})`; o.fillRect(0, 0, W, H); o.globalCompositeOperation = 'lighter';
    const prev = S.sw; S.sw = (S.sw + dt * .45) % 1.15; const a = Math.min(prev, 1), b = Math.min(S.sw, 1);
    if (S.sw > prev && b > a) { o.strokeStyle = 'rgba(120,250,255,.9)'; o.lineWidth = 2.2; o.shadowColor = C.cy; o.shadowBlur = 10; o.beginPath(); for (let k = 0; k <= 12; k++) { const tt = a + (b - a) * k / 12; const px = f.X(tt), py = f.Y(M.pulse(tt, P.tau)); k ? o.lineTo(px, py) : o.moveTo(px, py); } o.stroke(); o.shadowBlur = 0; }
    // grid like a scope
    g.strokeStyle = 'rgba(53,224,240,.10)'; g.lineWidth = 1; for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(f.X(i / 10), f.p.t); g.lineTo(f.X(i / 10), H - f.p.b); g.stroke(); }
    axes(g, f, { xl: 't (ms)', yl: 'R/E', grid: false });
    const ghost = []; for (let k = 0; k <= 160; k++) { const tt = k / 160; ghost.push([f.X(tt), f.Y(M.pulse(tt, P.tau))]); } g.strokeStyle = rgba(C.cy, .22); g.lineWidth = 1.2; path(g, ghost); g.stroke();
    g.drawImage(off, 0, 0, W, H);
    if (b < 1) dot(g, f.X(b), f.Y(M.pulse(b, P.tau)), 3.5, '#ffffff', 3);
    hline(g, f, P.p, C.au, `${Math.round(P.p * 100)}% of E`); hline(g, f, 1, rgba(C.ink, .35), '');
    const Tp = M.tP(P.p, P.tau); if (Tp <= 1) { g.save(); g.setLineDash([4, 4]); g.strokeStyle = C.gr; g.beginPath(); g.moveTo(f.X(Tp), f.Y(P.p)); g.lineTo(f.X(Tp), f.Y(0)); g.stroke(); g.restore(); dot(g, f.X(Tp), f.Y(P.p), 4.5, C.gr, 2.4); pill(g, clamp(f.X(Tp), 50, W - 50), f.Y(P.p) + 22, 'T_p = ' + fmt(Tp, 3) + ' ms', C.gr); }
    else pill(g, W - 80, f.Y(P.p) + 22, 'T_p off screen', C.rd);
  } },

{ id: 'rec', part: '(j)', title: 'Pulse trains: charge piles up, then levels off', h: .66, tag: 'cobweb + scope',
  blurb: 'The tissue never fully drains between pulses. Each pulse maps R_n to R_{n+1}; the staircase walks to the fixed point c/(1−q).',
  tex: String.raw`\begin{gathered}R_{n+1}=\htmlClass{v-c}{c}+\htmlClass{v-q}{q}\,R_n,\ \ R_1=0\\[2pt] R_n\to\frac{c}{1-q},\quad q=e^{-(T_{\rm on}+T_{\rm off})/\tau}\\[2pt] c=e^{-T_{\rm off}/\tau}E\big(1-e^{-T_{\rm on}/\tau}\big)\end{gathered}`,
  params: [{ k: 'Ton', n: 'T_on', min: .02, max: .3, step: .01, v: .1, u: 'ms' }, { k: 'Toff', n: 'T_off', min: .02, max: .6, step: .01, v: .1, u: 'ms' }, { k: 'tau', n: 'τ', min: .03, max: .4, step: .01, v: .1, u: 'ms' }],
  scale: P => { const T = M.trainLimit(P.Ton, P.Toff, P.tau); return { q: .7 + .9 * T.q, c: .7 + 1.4 * T.c }; },
  init: S => { S.n = 0; S.tt = 0; },
  ro: P => { const T = M.trainLimit(P.Ton, P.Toff, P.tau); return [[`q = <b>${fmt(T.q, 3)}</b>`], [`c = <b>${fmt(T.c, 3)}</b>`], [`R_∞ = c/(1−q) = <b>${fmt(T.Rinf, 3)} E</b>`]]; },
  draw(g, W, H, P, t, dt, S) {
    const T = M.trainLimit(P.Ton, P.Toff, P.tau), wide = W > 520, cw = wide ? W * .5 : W, ch = wide ? H : H * .58;
    const f = frameOf(cw, ch, 0, 1, 0, 1, { b: 26, l: 36, r: wide ? 18 : 12 });
    axes(g, f, { xl: 'R_n', yl: 'R_{n+1}', xt: [0, .5, 1], yt: [0, .5, 1] });
    g.strokeStyle = rgba(C.ink, .3); g.beginPath(); g.moveTo(f.X(0), f.Y(0)); g.lineTo(f.X(1), f.Y(1)); g.stroke();
    glow(g, [[f.X(0), f.Y(T.c)], [f.X(1), f.Y(T.c + T.q)]], C.cy, 1.8);
    S.tt += dt; if (S.tt > .45) { S.tt = 0; S.n = (S.n + 1) % 14; }
    let R = 0; const web = [[f.X(0), f.Y(0)]]; for (let k = 0; k < Math.min(S.n, 12); k++) { const Rn = T.c + T.q * R; web.push([f.X(R), f.Y(Rn)], [f.X(Rn), f.Y(Rn)]); R = Rn; }
    glow(g, web, C.au, 1.4, .9);
    dot(g, f.X(T.Rinf), f.Y(T.Rinf), 5, C.gr, 2.6 + Math.sin(t * 6)); pill(g, clamp(f.X(T.Rinf) + 34, 40, cw - 40), f.Y(T.Rinf) + 20, 'R∞ ' + fmt(T.Rinf, 3), C.gr);
    // scope of the actual train
    const ox = wide ? cw : 0, oy = wide ? 0 : ch, sw = wide ? W - cw : W, sh = wide ? H : H - ch;
    g.save(); g.translate(ox, oy); const f2 = frameOf(sw, sh, 0, 2.2, 0, 1.05, { l: 36, b: 24, t: 10 }); axes(g, f2, { xl: 't (ms)', yt: [0, 1], grid: false });
    const per = P.Ton + P.Toff, pts = []; let r = 0, tc = 0; const dtp = 2.2 / 500;
    for (let k = 0; k <= 500; k++) { const tm = k * dtp; const ph = tm % per; const on = ph < P.Ton; r = on ? 1 - (1 - r) * Math.exp(-dtp / P.tau) : r * Math.exp(-dtp / P.tau); pts.push([f2.X(tm), f2.Y(r)]); }
    hline(g, f2, T.Rinf, rgba(C.gr, .8), ''); glow(g, pts, C.cy, 1.5); g.restore();
  } },
];

/* ---------- mounting ---------- */
const live = [];
export function buildModels(root) {
  MODELS.forEach((m, idx) => mount(root, m, idx));
  const io = new IntersectionObserver(es => es.forEach(e => { const L = live.find(l => l.card === e.target); if (L) { L.vis = e.isIntersecting; if (e.isIntersecting) L.card.classList.add('in'); } }), { rootMargin: '80px 0px' });
  live.forEach(l => io.observe(l.card));
  let last = performance.now();
  const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; for (const l of live) if (l.vis) l.frame(now / 1000, dt); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
function mount(root, m, idx) {
  const P = {}; m.params.forEach(p => P[p.k] = p.v); const S = {}; m.init && m.init(S);
  const card = document.createElement('section'); card.className = 'model'; card.id = 'm-' + m.id;
  card.innerHTML = `<div class="mh"><span class="num">${String(idx + 1).padStart(2, '0')}</span><h3></h3><span class="part">${m.part}</span></div><p class="blurb"></p><div class="eq"></div><div class="cv">${m.tag ? `<span class="tag">${m.tag}</span>` : ''}<canvas></canvas></div><div class="ro"></div><div class="sl"></div>`;
  card.querySelector('h3').innerHTML = subs(m.title); card.querySelector('.blurb').innerHTML = subs(m.blurb);
  root.appendChild(card);
  const eq = card.querySelector('.eq');
  try { katex.render(m.tex, eq, { displayMode: true, trust: c => c.command === '\\htmlClass', strict: false, throwOnError: false }); } catch (e) { eq.textContent = m.tex; }
  const cv = card.querySelector('.cv'), canvas = cv.querySelector('canvas'), g = canvas.getContext('2d');
  const ft = g.fillText.bind(g), mt = g.measureText.bind(g); g.fillText = (t, x, y, w) => ft(uni(t), x, y, w); g.measureText = t => mt(uni(t));
  let fitQ = 0; const fit = () => { eq.style.fontSize = ''; const bs = eq.querySelectorAll('.katex-html > .base'); if (!bs.length) return; let need = 0; bs.forEach(b => need += b.getBoundingClientRect().width); need *= 1.1; const have = eq.clientWidth - 14; if (need > have) eq.style.fontSize = Math.max(0.6, have / need) * 1.12 + 'rem'; };
  const refit = () => { if (fitQ) return; fitQ = requestAnimationFrame(() => { fitQ = 0; fit(); }); };
  new ResizeObserver(() => refit()).observe(eq); if (document.fonts) document.fonts.ready.then(refit); window.addEventListener('load', refit); setTimeout(refit, 800);
  const ro = card.querySelector('.ro'), sl = card.querySelector('.sl'); const inputs = {};
  const set = (k, v) => { P[k] = v; if (inputs[k]) { inputs[k].value = v; syncInput(k); } update(); };
  const syncInput = k => { const r = inputs[k], p = m.params.find(q => q.k === k); r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); r._v.textContent = (p.step >= 1 ? (+r.value).toFixed(0) : (+r.value).toFixed(p.step < .01 ? 3 : 2)) + (p.u ? ' ' + p.u : ''); };
  m.params.forEach(p => { const lab = document.createElement('label'); lab.innerHTML = `<span class="n">${subs(p.n)}</span><input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${p.v}" aria-label="${p.n}"><span class="v"></span>`;
    const r = lab.querySelector('input'); r._v = lab.querySelector('.v'); inputs[p.k] = r; r.addEventListener('input', () => { P[p.k] = +r.value; syncInput(p.k); update(); }); sl.appendChild(lab); syncInput(p.k); });
  let W = 0, H = 0;
  const size = () => { W = cv.clientWidth; H = Math.round(clamp(W * m.h, 230, 420)); cv.style.height = H + 'px'; const dpr = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  new ResizeObserver(size).observe(cv); size();
  function update() {
    m.link && m.link(P, set, inputs);
    const sc = m.scale ? m.scale(P) : {};
    for (const k in sc) eq.querySelectorAll('.v-' + k).forEach(el => { el.style.setProperty('--s', clamp(sc[k], .6, 1.9).toFixed(3)); el.classList.add('hl'); });
    const ok = m.status ? m.status(P) : null;
    if (ok !== null) eq.querySelectorAll('[class*="v-"]').forEach(el => el.classList.toggle('bad', !ok));
    refit();
    ro.innerHTML = m.ro(P, S).map(([h, cls]) => `<span class="k ${cls || ''}">${subs(h)}</span>`).join('');
  }
  if (m.pointer) {
    const ev = (e, type) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, type }; };
    let down = false;
    canvas.addEventListener('pointerdown', e => { down = true; const p = ev(e, 'down'); S.grab = m.grab ? !!m.grab(p, P, S) : false; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} m.pointer(p, null, P, S, set); update(); });
    canvas.addEventListener('pointermove', e => { if (!down) return; m.pointer(ev(e, 'move'), null, P, S, set); update(); });
    const up = e => { if (down) { m.pointer(ev(e, 'up'), null, P, S, set); update(); } down = false; S.grab = false; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    if (m.grab) { // a finger on a handle drags it; anywhere else the page still scrolls
      let hold = false; const tp = t => { const r = canvas.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; };
      canvas.addEventListener('touchstart', e => { hold = e.touches.length === 1 && !!m.grab(tp(e.touches[0]), P, S); if (hold) e.preventDefault(); }, { passive: false });
      canvas.addEventListener('touchmove', e => { if (hold) e.preventDefault(); }, { passive: false });
      canvas.addEventListener('touchend', () => { hold = false; });
    }
    cv.style.touchAction = 'pan-y'; cv.style.cursor = 'crosshair';
  }
  update();
  let lastRo = 0;
  live.push({ card, vis: false, frame(t, dt) { if (!W) return; g.clearRect(0, 0, W, H); m.draw(g, W, H, P, t, dt, S); if (m.id === 'map' && t - lastRo > .2) { lastRo = t; update(); } } });
}
