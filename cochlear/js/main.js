import * as H from './hero.js';
import { buildModels } from './viz.js';

const $ = s => document.querySelector(s);
const isTouch = matchMedia('(pointer: coarse)').matches;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/* stage nav */
const NAMES = [['Head', '01'], ['Ear', '02'], ['Cochlea', '03'], ['Array', '04']];
const CAPS = ['Spin the head with one finger. The implant hides behind the right ear.',
  'A slice through both ears: ear canal, eardrum and the snail-shaped cochlea.',
  'Cut-away cochlea, about 2.6 turns. The array slides into the lower duct.',
  'Contacts fire in turn. Membrane colour = S<sub>N</sub>: green covered, red dead zone.'];
const nav = $('#stages');
NAMES.forEach(([n, k], i) => { const b = document.createElement('button'); b.innerHTML = `<small>${k}</small>${n}`; b.onclick = () => H.goStage(i); nav.appendChild(b); });
function syncHud(st) {
  [...nav.children].forEach((b, i) => b.classList.toggle('on', i === st.stage));
  $('#cap').innerHTML = CAPS[st.stage];
  $('#ctrl2').hidden = st.stage !== 2; $('#ctrl3').hidden = st.stage !== 3;
  $('#nVal').textContent = st.N;
  const s = H.status(); if (s) $('#heroStatus').innerHTML =
    `<span class="chip ${s.okS ? 'ok' : 'bad'}">min S ${s.lowS.toFixed(2)} ${s.okS ? '≥' : '<'} S<sub>min</sub></span><span class="chip ${s.okR ? 'ok' : 'bad'}">max R ${s.maxR.toFixed(2)} ${s.okR ? '≤' : '>'} R<sub>max</sub></span>`;
}
H.state.listeners.push(syncHud);
$('#nMinus').onclick = () => { if (H.state.N > 3) H.setParams({ N: H.state.N - 1 }); buzz(); };
$('#nPlus').onclick = () => { if (H.state.N < 24) H.setParams({ N: H.state.N + 1 }); buzz(); };
const hl = $('#heroLam');
const setFill = r => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
hl.oninput = () => { $('#heroLamV').textContent = (+hl.value).toFixed(2); setFill(hl); H.setParams({ lam: +hl.value }); };
setFill(hl);
$('#btnInsert').onclick = () => { H.runInsertion(); buzz(); };
window.addEventListener('cim:depth', e => { $('#depth').textContent = 'depth ' + e.detail.toFixed(1) + ' mm'; });
window.addEventListener('cim:inserted', () => { $('#depth').textContent = '✓ fully inserted · 20 mm'; buzz(20); });
function buzz(ms = 8) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

/* free rotate (one finger can tilt vertically too; page scroll then needs the HUD/cue) */
$('#btnFree').onclick = e => { const on = !e.currentTarget.classList.contains('on'); e.currentTarget.classList.toggle('on', on); H.setFreeLook(on); };

/* tilt: Android needs no permission (auto on), iOS asks only when the button is tapped */
if ('DeviceOrientationEvent' in window && isTouch) {
  const b = $('#btnTilt'); b.hidden = false;
  b.onclick = () => {
    if (b.classList.contains('on')) { H.disableTilt(); b.classList.remove('on'); toast('Tilt off'); return; }
    H.enableTilt().then(r => {   // called straight from the tap so iPhone shows its motion prompt
      if (r === 'on') { b.classList.add('on'); toast('Tilt on · lean your phone to look around'); }
      else if (r === 'denied') toast(isIOS ? 'Motion access was declined. Reload, tap Tilt, then Allow.' : 'Motion sensors are blocked for this site. Tap ⓘ by the address → Permissions → Motion sensors → Allow, then tap Tilt.', 6000);
      else toast(isIOS ? 'No motion readings yet. Tap Tilt again and choose Allow.' : 'No motion readings. In Chrome: ⓘ by the address → Permissions → Motion sensors → Allow.', 6000);
    });
  };
}

/* full screen (Android/desktop; iPhone Safari does not allow it for pages) */
const fsOK = document.fullscreenEnabled && document.documentElement.requestFullscreen;
if (fsOK) { const b = $('#btnFull'); b.hidden = false; b.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); }

/* intro + loading */
const fill = $('#loadfill'); fill.style.width = '35%';
const btn = $('#btnBegin'); btn.disabled = true; btn.textContent = 'Loading…';
H.start().then(() => { fill.style.width = '100%'; btn.disabled = false; btn.textContent = 'Tap to begin'; syncHud(H.state); })
  .catch(err => { console.error(err); btn.disabled = false; btn.textContent = 'Continue'; $('#intro .hint').textContent = '3D could not start on this device. The math below still works.'; });
btn.onclick = async () => {
  $('#intro').classList.add('gone'); started = true;
  if (fsOK && isTouch && !isIOS) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  setTimeout(() => H.goStage(0), 50);
};

/* toast */
let tt; function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }

/* Scroll-driven unroll: the 3D view stays pinned while you scroll the first screen-length.
   Scrolling down unrolls the array into the 1-D model and holds it; scrolling back to the top rolls it back up. */
const pin = $('#heroPin'), hero = $('#hero'); let mode = 'rolled', homing = false, started = false;
function onScroll() {
  const r = pin.getBoundingClientRect(), zone = Math.max(1, r.height - innerHeight), p = -r.top / zone, hb = hero.getBoundingClientRect().bottom;
  if (homing) { if (scrollY < 4) { homing = false; mode = 'rolled'; hero.classList.remove('unrolling'); H.resetHero(); } return; }
  if (!started) return;
  const inZone = p > 0.04 && hb > innerHeight * 0.3;
  if (inZone && mode !== 'unrolled') { mode = 'unrolled'; hero.classList.add('unrolling'); H.unrollOn(); }
  else if (!inZone && mode === 'unrolled') { mode = 'rolled'; hero.classList.remove('unrolling'); H.unrollOff(p <= 0.04); }
}
let sq = 0; addEventListener('scroll', () => { if (!sq) sq = requestAnimationFrame(() => { sq = 0; onScroll(); }); }, { passive: true });
$('#scrollCue').onclick = e => { e.preventDefault(); const r = pin.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + (r.height - innerHeight) * 0.3, behavior: 'smooth' }); };
document.querySelector('.back').onclick = e => { e.preventDefault(); homing = true; hero.classList.remove('unrolling'); H.resetHero(); scrollTo({ top: 0, behavior: 'smooth' }); };

/* math sections */
const boot = () => buildModels($('#models'));
if (window.katex) boot(); else document.querySelector('script[src$="katex.min.js"]').addEventListener('load', boot);
