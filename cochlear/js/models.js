/* Cochlear-implant model math. Pure functions, no DOM. Shared by the poster page and the node tests. */
(function (root) {
  const M = {};
  M.spacing = (N, L) => L / (N - 1);
  M.positions = (N, L) => Array.from({ length: N }, (_, i) => i * L / (N - 1));
  M.r = (N, L, lam) => Math.exp(-lam * L / (N - 1));

  // (a) one electrode
  M.E = (x, xi, lam, E0 = 1) => E0 * Math.exp(-lam * Math.abs(x - xi));
  // total stimulation S_N(x)
  M.S = (x, N, L, lam, E0 = 1) => {
    const d = L / (N - 1); let s = 0;
    for (let i = 0; i < N; i++) s += Math.exp(-lam * Math.abs(x - i * d));
    return E0 * s;
  };
  // (c)/(d) cross-talk ratio at electrode i (1-based), geometric-series closed form
  M.R = (i, N, L, lam) => {
    const r = M.r(N, L, lam);
    return r * (2 - Math.pow(r, i - 1) - Math.pow(r, N - i)) / (1 - r);
  };
  M.Rdirect = (i, N, L, lam) => { // brute force sum, for checking
    const d = L / (N - 1); let s = 0;
    for (let j = 1; j <= N; j++) if (j !== i) s += Math.exp(-lam * Math.abs(i - j) * d);
    return s;
  };
  M.Rall = (N, L, lam) => Array.from({ length: N }, (_, k) => M.R(k + 1, N, L, lam));
  M.Rmax = (N, L, lam) => M.R(Math.ceil(N / 2), N, L, lam);
  // (e) minimum inside gap k (between electrode k and k+1), k = 1..N-1
  M.gap = (k, N, L, lam, E0 = 1) => {
    const d = L / (N - 1), r = Math.exp(-lam * d);
    const A = (1 - Math.pow(r, k)) / (1 - r), B = (1 - Math.pow(r, N - k)) / (1 - r);
    const tRaw = d / 2 + Math.log(A / B) / (2 * lam);
    const t = Math.min(d, Math.max(0, tRaw));
    const val = E0 * (A * Math.exp(-lam * t) + B * Math.exp(-lam * (d - t)));
    return { A, B, tRaw, t, x: (k - 1) * d + t, val, mid: (k - 1) * d + d / 2, shift: t - d / 2, clamped: t !== tRaw,
      naive: 2 * E0 * Math.exp(-lam * d / 2) * Math.sqrt(A * B) };
  };
  M.lowestS = (N, L, lam, E0 = 1) => { let m = Infinity; for (let k = 1; k < N; k++) m = Math.min(m, M.gap(k, N, L, lam, E0).val); return m; };
  M.naiveLowestS = (N, L, lam, E0 = 1) => M.gap(1, N, L, lam, E0).naive; // first attempt: always use the unclamped formula
  M.highestS = (N, L, lam, E0 = 1) => { let m = -Infinity; for (let i = 0; i < N; i++) m = Math.max(m, M.S(i * L / (N - 1), N, L, lam, E0)); return m; };
  // (f)
  M.feasible = (N, L, lam, Smin, Rmax, E0 = 1) => N >= 2 && M.lowestS(N, L, lam, E0) >= Smin && M.Rmax(N, L, lam) <= Rmax;
  M.window = (L, lam, Smin, Rmax, E0 = 1, Nmax = 60) => { const ok = []; for (let N = 2; N <= Nmax; N++) if (M.feasible(N, L, lam, Smin, Rmax, E0)) ok.push(N); return ok; };
  // range of lambda for which a given N stays feasible
  M.lamBand = (N, L, Smin, Rmax, E0 = 1) => { // feasible lambda interval [lamR, lamS] for fixed N, by bisection
    const sOK = l => M.lowestS(N, L, l, E0) >= Smin, rOK = l => M.Rmax(N, L, l) <= Rmax;
    const bis = (f, lo, hi) => { for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (f(m)) hi = m; else lo = m; } return hi; };
    const lo = 1e-4, hi = 20;
    if (!sOK(lo) || !rOK(hi)) return null;
    const lamSedge = sOK(hi) ? hi : bis(l => !sOK(l), lo, hi); // first lambda where coverage fails
    const lamRedge = rOK(lo) ? lo : bis(rOK, lo, hi);           // first lambda where cross-talk passes
    return lamRedge < lamSedge ? [lamRedge, lamSedge] : null;
  };
  // (g)
  M.I = (N, L, lam, E0 = 1) => { const r = M.r(N, L, lam); return 2 * E0 / lam * (N - (1 - Math.pow(r, N)) / (1 - r)); };
  M.Inumeric = (N, L, lam, E0 = 1, n = 200000) => { const h = L / n; let s = 0; for (let k = 0; k <= n; k++) { const w = (k === 0 || k === n) ? 0.5 : 1; s += w * M.S(k * h, N, L, lam, E0); } return s * h; };
  // (h) electrode moved by eps toward a target D away
  M.dElin = (D, eps, lam, E0 = 1) => lam * E0 * Math.exp(-lam * D) * eps;
  M.dEexact = (D, eps, lam, E0 = 1) => E0 * Math.exp(-lam * D) * (Math.exp(lam * eps) - 1);
  // (i)
  M.pulse = (t, tau, E = 1, R0 = 0) => E - (E - R0) * Math.exp(-t / tau);
  M.tP = (p, tau) => -tau * Math.log(1 - p);
  // (j) pulse train, exact piecewise solution
  M.trainLimit = (Ton, Toff, tau, E = 1) => { const a = Math.exp(-Ton / tau), b = Math.exp(-Toff / tau), q = a * b, c = b * E * (1 - a); return { a, b, q, c, Rinf: c / (1 - q), Pinf: E * (1 - a) / (1 - q), P1: E * (1 - a) }; };
  M.trainCurve = (Ton, Toff, tau, tEnd, E = 1, n = 1200) => {
    const pts = []; const T = Ton + Toff;
    let R = 0, t0 = 0, on = true, segEnd = Ton;
    for (let k = 0; k <= n; k++) {
      const t = tEnd * k / n;
      while (t > segEnd + 1e-12) { // advance segment
        const dur = segEnd - t0; R = on ? E - (E - R) * Math.exp(-dur / tau) : R * Math.exp(-dur / tau);
        t0 = segEnd; on = !on; segEnd = t0 + (on ? Ton : Toff);
      }
      const dt = t - t0; const v = on ? E - (E - R) * Math.exp(-dt / tau) : R * Math.exp(-dt / tau);
      pts.push([t, v]);
    }
    return pts;
  };
  M.trainIterate = (Ton, Toff, tau, n, E = 1) => { const { q, c } = M.trainLimit(Ton, Toff, tau, E); const out = [0]; for (let k = 1; k < n; k++) out.push(c + q * out[k - 1]); return out; };
  // brute-force global minimum on a grid, for checking (e)/(f)
  M.gridMin = (N, L, lam, E0 = 1, n = 200000) => { let m = Infinity, at = 0; for (let k = 0; k <= n; k++) { const x = L * k / n, v = M.S(x, N, L, lam, E0); if (v < m) { m = v; at = x; } } return { m, at }; };

  if (typeof module !== 'undefined') module.exports = M; else root.CIM = M;
})(this);
