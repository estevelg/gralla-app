import { parseMusicXML, transposeScore } from './musicxml.js';
import { renderScore } from './render.js';
import { getFingering, inRange, SO_REAL, LOWEST, HIGHEST } from './fingerings.js';
import { fingeringSVG } from './fingering-svg.js';
import { Player } from './player.js';
import { buildMidi, downloadMidi } from './midi-export.js';
import { loadCatalog, fetchPiece, renderCatalog, markSelected, fitMeta } from './library.js';
import { iniciaAfinador } from './afinador.js';
import { creaVistaDinamica } from './dinamica.js';
import { iniciaContacte } from './contacte.js';

const $ = (sel) => document.querySelector(sel);

const els = {
  llista: $('#llista'),
  llistaBuida: $('#llista-buida'),
  cerca: $('#cerca'),
  error: $('#error'),
  obra: $('#obra'),
  titol: $('#titol'),
  estat: $('#estat'),
  play: $('#play'),
  atura: $('#atura'),
  tempo: $('#tempo'),
  tempoValor: $('#tempo-valor'),
  tempoNegra: $('#tempo-negra'),
  bucle: $('#bucle'),
  timbre: $('#timbre'),
  midi: $('#midi'),
  avis: $('#avis'),
  partitura: $('#partitura'),
  dins: $('#partitura-dins'),
  taula: $('#taula-graella'),
  transposa: $('#transposa'),
  veus: $('#veus'),
  vista: $('#vista'),
  imprimeix: $('#imprimeix'),
  impressio: $('#impressio'),
  llegenda: $('#llegenda'),
  midaMenys: $('#mida-menys'),
  midaMes: $('#mida-mes'),
  mesBoto: $('#mes-boto'),
  mesOpcions: $('#mes-opcions'),
  reproductor: $('#reproductor'),
  dinamica: $('#dinamica'),
  vistaDinamica: $('#vista-dinamica'),
  benvinguda: $('#benvinguda'),
};

// En recarregar, el navegador restauraria l'scroll anterior per sobre del que posem nosaltres (p. ex. la vista dinàmica
// alineada sota la barra): la posició la decideix l'app.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// Pantalles estretes o baixes (mòbil, tauleta vertical, mòbil apaisat): la llibreria i la cançó són dues
// vistes separades. Han de coincidir amb les consultes de css/styles.css.
const narrow = window.matchMedia('(max-width: 899px), (max-height: 500px)');
// Mòbil apaisat: barra d'una fila i opcions en un panell flotant.
const landscape = window.matchMedia('(orientation: landscape) and (max-height: 500px)');

let piece = null;      // cançó tal com s'ha llegit: { title, voices: [{ nom, score }] }
let selection = 0;     // veu que es mostra: índex de veu o 'totes'
let shown = [];        // veus que es mostren i sonen (transposades si cal)
let index = new Map(); // id de nota → elements dibuixats
let active = [];

const player = new Player({
  onMark: highlight,
  onState: (state) => {
    if (state !== 'playing') followedRow = null;
    els.play.classList.toggle('sonant', state === 'playing');
    els.play.setAttribute('aria-label', state === 'playing' ? 'Pausa' : 'Reprodueix');
  },
  onStatus: (text) => { els.estat.textContent = text || ''; }, // sota el títol, només avisos (càrrega del so)
});

const dinamica = creaVistaDinamica({ container: els.dinamica, player, getShown: () => shown });

const baseTempo = () => shown[0].score.tempo;

// Velocitat de la negra, al costat del control de velocitat (♩ una mica més gran perquè es llegeixi bé).
function showTempo() {
  els.tempoNegra.innerHTML = shown.length ? `<span class="negra">♩</span> = ${Math.round(baseTempo() * player.tempoFactor)}` : '';
}

// ---------- Càrrega ----------

function showError(msg) {
  els.error.textContent = msg;
  els.error.hidden = !msg;
}

let catalog = [];

// Identificadors de nota únics per veu (les veus comparteixen la mateixa pàgina).
function tagVoice(score, v) {
  for (const m of score.measures) for (const n of m.notes) n.id = `v${v}-${n.id}`;
  return score;
}

function hashFor(entry, sel) {
  const suffix = sel === 'totes' ? '/totes' : sel > 0 ? `/${sel + 1}` : '';
  return `#/${entry.id}${suffix}`;
}

async function loadFromLibrary(entry, { scroll = true, voice = 0 } = {}) {
  try {
    showError('');
    const loaded = await fetchPiece(entry);
    const voices = loaded.map(({ nom, xml }, i) => ({ nom, score: tagVoice(parseMusicXML(xml), i) }));
    if (voices.some((v) => v.score.measures.length !== voices[0].score.measures.length)) {
      throw new Error(`Les veus de «${entry.titol}» no tenen el mateix nombre de compassos.`);
    }
    currentEntry = entry;
    if (location.hash !== hashFor(entry, voice)) history.replaceState(null, '', hashFor(entry, voice));
    markSelected(els.llista, entry.id);
    setPiece({ title: entry.titol, icon: entry.icona, voices }, voice, { scroll });
  } catch (err) {
    console.error(err);
    showError(err.message);
  }
}

let currentEntry = null;

// Troba la cançó i la veu d'un enllaç: #/<id>, #/<id>/2 o #/<id>/totes
// (també s'accepta l'id antic d'una veu, p. ex. #/polca-dours-2a-gralla).
function parseHash() {
  const [id, veu] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  if (!id) return null;
  let entry = catalog.find((e) => e.id === id);
  let voice = 0;
  if (entry) {
    const n = entry.veus?.length || 1;
    if (veu === 'totes' && n > 1) voice = 'totes';
    else if (Number(veu) >= 1 && Number(veu) <= n) voice = Number(veu) - 1;
  } else {
    entry = catalog.find((e) => e.veus?.some((v) => v.id === id));
    if (entry) voice = entry.veus.findIndex((v) => v.id === id);
  }
  return entry ? { entry, voice } : null;
}

function openFromHash({ scroll = true } = {}) {
  const target = parseHash();
  if (!target) { showLibrary(); return; }
  if (target.entry === currentEntry && piece) {
    selectVoice(target.voice);
  } else {
    loadFromLibrary(target.entry, { scroll, voice: target.voice });
  }
}

async function initLibrary() {
  try {
    catalog = await loadCatalog();
    const filter = renderCatalog(els.llista, els.llistaBuida, catalog, (entry) => loadFromLibrary(entry));
    els.cerca.addEventListener('input', () => filter(els.cerca.value));
    fitMeta(els.llista);
    alignWelcome();
    openFromHash();
  } catch (err) {
    console.error(err);
    showError(err.message);
  }
}

// A l'ordinador, el requadre «Tria una cançó de la llista…» comença a la mateixa alçada que la primera cançó
// de la llista de l'esquerra (les dues columnes comencen al mateix punt; la diferència és la capçalera de la llista).
function alignWelcome() {
  els.benvinguda.style.marginTop = '';
  const first = els.llista.querySelector('.targeta');
  if (narrow.matches || !first) return;
  const llibreria = els.llista.closest('.llibreria');
  els.benvinguda.style.marginTop = `${Math.round(first.getBoundingClientRect().top - llibreria.getBoundingClientRect().top)}px`;
}

function setPiece(p, voice = 0, { scroll = true } = {}) {
  piece = p;
  selection = voice;
  els.transposa.value = 0;
  els.obra.hidden = false;
  document.body.classList.add('amb-obra');
  resetBar();
  buildVoiceSelector();
  applyTransposition(0);
  if (dynamicOn) requestAnimationFrame(() => dinamica.alinea()); // la gralla gran, sencera sota la barra
  else if (narrow.matches) window.scrollTo({ top: 0 }); // vista pròpia: es comença per dalt
  else if (scroll) els.obra.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Torna a la llista (al mòbil, amb «← Cançons»). A l'ordinador la llista sempre es veu al costat.
function showLibrary() {
  if (!document.body.classList.contains('amb-obra')) return;
  player.pause();
  document.body.classList.remove('amb-obra');
  resetBar();
  fitMeta(els.llista); // al mòbil la llista estava amagada
  if (narrow.matches) window.scrollTo({ top: 0 });
}

// Selector de veu: 1a gralla, 2a gralla o totes alhora.
function buildVoiceSelector() {
  const n = piece.voices.length;
  els.veus.hidden = n < 2;
  els.veus.innerHTML = '';
  if (n < 2) return;
  const options = piece.voices.map((v, i) => [i, v.nom]);
  options.push(['totes', n === 2 ? 'Les dues' : 'Totes']);
  for (const [value, label] of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.dataset.sel = value;
    btn.textContent = label;
    btn.addEventListener('click', () => selectVoice(value));
    els.veus.append(btn);
  }
  markVoiceSelector();
}

function markVoiceSelector() {
  for (const btn of els.veus.querySelectorAll('button')) {
    btn.setAttribute('aria-checked', String(btn.dataset.sel === String(selection)));
  }
}

function selectVoice(value) {
  if (!piece || value === selection) return;
  selection = value;
  markVoiceSelector();
  if (currentEntry && location.hash !== hashFor(currentEntry, selection)) {
    history.replaceState(null, '', hashFor(currentEntry, selection));
  }
  applyTransposition(Number(els.transposa.value) || 0);
}

// ---------- Mode de visualització ----------

// Què es mostra de cada nota. Només canvia classes de #obra (el CSS amaga el que toca),
// així no cal tornar a dibuixar ni afecta la reproducció. Es recorda entre cançons i visites.
const VIEW_KEY = 'gralla-vista';
const view = { pentagrama: true, noms: true, digitacio: true };

function loadView() {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) || '{}');
    for (const key of Object.keys(view)) if (typeof saved[key] === 'boolean') view[key] = saved[key];
  } catch { /* sense emmagatzematge: es queda la vista completa */ }
  if (!Object.values(view).some(Boolean)) Object.keys(view).forEach((key) => { view[key] = true; });
}

function applyView() {
  els.obra.classList.toggle('sense-pentagrama', !view.pentagrama);
  els.obra.classList.toggle('sense-noms', !view.noms);
  els.obra.classList.toggle('sense-digitacio', !view.digitacio);
  for (const box of els.vista.querySelectorAll('input')) box.checked = view[box.dataset.vista];
}

els.vista.addEventListener('change', (e) => {
  const key = e.target.dataset.vista;
  if (!(key in view)) return;
  view[key] = e.target.checked;
  if (!Object.values(view).some(Boolean)) view[key] = true; // almenys una casella marcada
  applyView();
  try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { /* no es pot desar */ }
});

// ---------- Impressió ----------

// A5 apaisat amb marges de 8 mm: 194 × 132 mm útils.
const mmToPx = (mm) => (mm * 96) / 25.4;
const PRINT_WIDTH = mmToPx(194);
const PRINT_HEIGHT = mmToPx(132);
// Mides de la partitura per imprimir (1 = la de la pantalla), de més gran a més petita: s'agafa la
// més gran que fa que tota la cançó càpiga en un sol full. Si ni amb la més petita hi cap, s'usa
// una mida intermèdia i la cançó ocupa diversos fulls (les files no es parteixen).
const PRINT_SCALES = [0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35];
const PRINT_MULTIPAGE_SCALE = 0.5;

// Dibuixa una còpia de la partitura pensada per a paper (amb la vista, la veu i la
// transposició actuals) dins #impressio, que només es veu en imprimir (css/print.css).
function preparePrint() {
  const out = els.impressio;
  out.innerHTML = '';
  if (!piece || !shown.length) return;
  // Mateixa vista (sense-pentagrama, sense-noms, sense-digitacio); amb pentagrama, més compacte per estalviar paper.
  out.className = `${els.obra.className}${view.pentagrama ? ' compacte' : ''}`;

  const title = document.createElement('h1');
  title.className = 'impressio-titol';
  title.textContent = piece.title || 'Partitura';
  out.append(title);
  if (piece.voices.length > 1) { // només si la cançó té diverses veus: «1a veu», «2a veu», «1a + 2a veu»
    const voices = document.createElement('p');
    voices.className = 'impressio-subtitol';
    voices.textContent = `${shown.map((v) => v.nom.split(/\s+/)[0]).join(' + ')} veu`;
    out.append(voices);
  }

  const sheet = document.createElement('div');
  sheet.className = 'impressio-partitura';
  out.append(sheet);
  // Alçada que queda per a la partitura al full. Es deixa un marge de seguretat: mesurat en proves, amb
  // un total de 468 px encara hi cap en un full A5 (499 px teòrics) però amb 481 px el navegador afegeix un full en blanc.
  const room = PRINT_HEIGHT - out.offsetHeight - 28;
  // Sense targetes de digitació, les notes no necessiten tant d'espai i hi caben més compassos per fila.
  const noteWidth = view.digitacio ? 46 : view.noms ? 38 : 28;

  // Dibuixa a mida real i retorna l'alçada que tindria un cop reduïda. Com més petita és la mida,
  // més ample és la fila virtual i més compassos hi caben (menys files).
  const draw = (scale) => {
    const width = Math.floor(PRINT_WIDTH / scale);
    sheet.style.zoom = 1;
    sheet.style.width = `${width}px`;
    renderScore(sheet, shown, { width, noteWidth });
    return sheet.offsetHeight * scale;
  };
  let scale = null;
  if (draw(PRINT_SCALES[PRINT_SCALES.length - 1]) <= room) { // si no hi cap ni a la més petita, no cal provar-les totes
    scale = PRINT_SCALES.find((s) => draw(s) <= room);
  }
  if (scale === null) {
    scale = PRINT_MULTIPAGE_SCALE;
    draw(scale);
    out.classList.add('diversos-fulls');
  }
  sheet.style.zoom = scale;
}

window.addEventListener('beforeprint', preparePrint);
window.addEventListener('afterprint', () => { els.impressio.innerHTML = ''; });
els.imprimeix.addEventListener('click', () => window.print());

function applyTransposition(semitones) {
  const voices = selection === 'totes' ? piece.voices : [piece.voices[selection] ?? piece.voices[0]];
  shown = voices.map(({ nom, score }) => ({ nom, score: transposeScore(score, semitones) }));
  player.setScore(shown.map((v) => v.score), SO_REAL);
  dinamica.reinicia();
  els.titol.textContent = piece.title || 'Partitura';
  if (piece.icon) {
    const ic = document.createElement('span');
    ic.className = 'icona-titol';
    ic.setAttribute('aria-hidden', 'true');
    ic.textContent = piece.icon;
    els.titol.prepend(ic);
  }
  showTempo();
  draw();
  checkRange();
}

// ---------- Mida de la partitura ----------

// La partitura es dibuixa més ampla del que és la pantalla i es redueix amb el zoom de CSS: el pentagrama,
// els noms i les digitacions s'encongeixen alhora i caben més compassos a cada fila (al mòbil, 2 o 3).
// Si es tria una mida amb A− / A+, es recorda entre visites.
const ZOOM_KEY = 'gralla-mida';
const ZOOMS = [0.45, 0.5, 0.56, 0.62, 0.7, 0.8, 0.9, 1, 1.15, 1.3];
let savedZoom = null;
try { savedZoom = Number(localStorage.getItem(ZOOM_KEY)) || null; } catch { /* sense emmagatzematge */ }

function defaultZoom() {
  if (landscape.matches) return 0.62; // poca alçada: que hi càpiga una fila sencera amb digitació
  const w = window.innerWidth;
  return w >= 900 ? 1 : w >= 600 ? 0.8 : 0.62;
}
const currentZoom = () => savedZoom ?? defaultZoom();

function changeZoom(step) {
  const z = currentZoom();
  let i = ZOOMS.findIndex((v) => v >= z - 1e-6);
  if (i < 0) i = ZOOMS.length - 1;
  else if (ZOOMS[i] > z + 1e-6 && step > 0) i--; // mida entre dos passos: el pas següent és el de dalt
  const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + step))];
  if (next === z) return;
  savedZoom = next;
  try { localStorage.setItem(ZOOM_KEY, String(next)); } catch { /* no es pot desar */ }
  draw();
}
els.midaMenys.addEventListener('click', () => changeZoom(-1));
els.midaMes.addEventListener('click', () => changeZoom(1));

function draw() {
  if (!shown.length) return;
  if (dynamicOn) { // la partitura no es veu: només cal ajustar la gralla gran
    dinamica.recalculaMida();
    return;
  }
  active = [];
  const zoom = currentZoom();
  els.dins.style.zoom = zoom;
  const width = Math.max(300, Math.floor(els.partitura.clientWidth / zoom));
  index = renderScore(els.dins, shown, { onNoteClick, width });
  els.midaMenys.disabled = zoom <= ZOOMS[0];
  els.midaMes.disabled = zoom >= ZOOMS[ZOOMS.length - 1];
  if (player.currentMarks.length) highlight(player.currentMarks);
}

// ---------- Registre ----------

function outOfRange(voices, t = 0) {
  let n = 0;
  for (const { score } of voices) {
    for (const m of score.measures) for (const note of m.notes) if (!note.isRest && !inRange(note.midi + t)) n++;
  }
  return n;
}

function checkRange() {
  const bad = outOfRange(shown);
  if (!bad) { els.avis.hidden = true; return; }
  let best = 0;
  let bestBad = bad;
  for (let t = -12; t <= 12; t++) {
    const b = outOfRange(shown, t);
    if (b < bestBad || (b === bestBad && Math.abs(t) < Math.abs(best))) { best = t; bestBad = b; }
  }
  els.avis.hidden = false;
  els.avis.innerHTML = `<strong>${bad} ${bad > 1 ? 'notes' : 'nota'}</strong> fora del registre de la gralla (Sol a Re agut), marcades en vermell.`;
  if (best && bestBad < bad) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'boto-text';
    btn.textContent = `Transposa ${best > 0 ? '+' : ''}${best} semitons`;
    btn.addEventListener('click', () => {
      const total = Number(els.transposa.value) + best;
      els.transposa.value = total;
      applyTransposition(total);
    });
    els.avis.append(btn);
  }
}

// ---------- Ressaltat ----------

function highlight(ids) {
  for (const id of active) {
    const prev = index.get(id);
    prev?.card?.classList.remove('actiu');
    prev?.group?.classList.remove('actiu');
  }
  active = ids || [];
  let row = null;
  for (const id of active) {
    const entry = index.get(id);
    if (!entry) continue;
    entry.card?.classList.add('actiu');
    entry.group?.classList.add('actiu');
    row ??= entry.row;
  }
  if (!dynamicOn) followRow(row); // a la vista dinàmica la partitura és amagada: la pàgina no s'ha de moure
  dinamica.actualitza();
}

// Durant la reproducció, la vista es desplaça amb antelació: sempre es veu la fila que sona i, a sota,
// la següent, perquè el músic pugui llegir endavant (no només quan l'última nota arriba al final).
let followedRow = null; // última fila per a la qual s'ha calculat el desplaçament (només es recalcula en canviar)
function followRow(row) {
  if (player.state !== 'playing' || !row || row === followedRow) return;
  followedRow = row;
  const barBottom = document.getElementById('reproductor').getBoundingClientRect().bottom;
  const top = barBottom + 12;                // límit superior de la zona visible (sota la barra fixa)
  const bottom = window.innerHeight - 8;     // límit inferior
  const cur = row.getBoundingClientRect();
  const nextEl = row.nextElementSibling;
  const next = nextEl?.classList.contains('fila') ? nextEl.getBoundingClientRect() : null;
  const blockBottom = next ? next.bottom : cur.bottom;
  let delta = 0;
  if (blockBottom - cur.top > bottom - top) {
    delta = cur.top - top;                   // no hi caben les dues files: la que sona, just sota la barra
  } else if (cur.top < top) {
    delta = cur.top - top;                   // la fila que sona ha quedat amagada sota la barra
  } else if (blockBottom > bottom) {
    delta = blockBottom - bottom;            // la següent no es veu sencera: el mínim necessari
  }
  if (Math.abs(delta) >= 4) window.scrollTo({ top: window.scrollY + delta, behavior: 'smooth' });
}

function onNoteClick(note) {
  player.seekToMark(note.id);
  if (player.state !== 'playing' && !note.isRest) player.previewNote(note.midi + SO_REAL);
}

// ---------- Taula completa ----------

function buildTable() {
  const names = { 0: 'Do', 1: 'Do♯', 2: 'Re', 3: 'Re♯', 4: 'Mi', 5: 'Fa', 6: 'Fa♯', 7: 'Sol', 8: 'Sol♯', 9: 'La', 10: 'La♯', 11: 'Si' };
  for (let midi = LOWEST; midi <= HIGHEST; midi++) {
    const f = getFingering(midi);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'nota';
    card.innerHTML = `<span class="nom">${names[midi % 12]}</span><span class="octava">${midi >= 79 ? 'agut' : 'greu'}</span>${fingeringSVG(f)}${f.overblow ? '<span class="bufa">fort</span>' : ''}`;
    card.addEventListener('click', () => player.previewNote(midi + SO_REAL));
    els.taula.append(card);
  }
}

// ---------- Esdeveniments ----------

window.addEventListener('hashchange', () => openFromHash());

els.play.addEventListener('click', async () => {
  if (player.state === 'playing') { player.pause(); return; }
  els.play.disabled = true;
  try { await player.play(); } finally { els.play.disabled = false; }
});
els.atura.addEventListener('click', () => player.stop());

els.tempo.addEventListener('input', () => {
  const pct = Number(els.tempo.value);
  els.tempoValor.textContent = `${pct} %`;
  player.setTempoFactor(pct / 100);
  showTempo();
});
els.bucle.addEventListener('change', () => { player.loop = els.bucle.checked; });
els.timbre.addEventListener('change', () => player.setInstrument(els.timbre.value));

els.midi.addEventListener('click', () => {
  if (!shown.length) return;
  const voiceName = piece.voices.length > 1 ? (selection === 'totes' ? '' : shown[0].nom) : '';
  const title = [piece.title, voiceName].filter(Boolean).join(' ');
  const bytes = buildMidi(player.events, baseTempo() * player.tempoFactor, els.timbre.value, title);
  const name = (title || 'gralla').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase();
  downloadMidi(bytes, `${name || 'gralla'}.mid`);
});

els.transposa.addEventListener('change', () => {
  if (!piece) return;
  const t = Math.max(-12, Math.min(12, Math.round(Number(els.transposa.value) || 0)));
  els.transposa.value = t;
  applyTransposition(t);
});

document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || !shown.length || e.target.closest('input, select, textarea, button, summary')) return;
  e.preventDefault();
  els.play.click();
});

let resizeTimer;
let lastWidth = els.partitura.clientWidth;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    fitMeta(els.llista);
    alignWelcome();
    dinamica.recalculaMida();
    if (els.partitura.clientWidth !== lastWidth) {
      lastWidth = els.partitura.clientWidth;
      draw();
    }
  }, 150);
});

// ---------- Barra del reproductor al mòbil ----------

// En vertical, la barra es veu sencera a dalt de la cançó i es plega tan bon punt queda enganxada a dalt de la
// pantalla en baixar (queden els botons, el títol i les veus); «Opcions» la desplega. Es torna a desplegar sola
// en pujar fins que torna a veure's una mica de la capçalera (histèresi, perquè no vagi alternant).
// En apaisat no es plega mai: «Opcions» obre i tanca un panell flotant.
const FOLD_AT = 2;       // px per sota d'on la barra queda enganxada a dalt
const UNFOLD_AT = -24;   // px per sobre (es torna a veure una mica de la capçalera)
const REFOLD_AFTER = 150; // desplegada amb el botó: es torna a plegar en baixar aquests px
let openedAt = 0; // posició de l'scroll quan s'ha desplegat amb el botó

function setBar(folded, open) {
  els.reproductor.classList.toggle('plegat', folded);
  els.reproductor.classList.toggle('obert', open);
  els.mesBoto.setAttribute('aria-expanded', String(open));
}
function resetBar() { setBar(false, false); }

function onScrollBar() {
  if (dynamicOn) return; // a la vista dinàmica la barra no es plega
  if (!narrow.matches || landscape.matches || !document.body.classList.contains('amb-obra')) return;
  const start = els.obra.getBoundingClientRect().top + window.scrollY; // on comença la cançó a la pàgina
  const y = window.scrollY;
  const folded = els.reproductor.classList.contains('plegat');
  const open = els.reproductor.classList.contains('obert');
  if (!folded) {
    if (y > start + FOLD_AT) setBar(true, false);
  } else if (y < Math.max(0, start + UNFOLD_AT) || y <= 0) {
    resetBar();
  } else if (open && y > openedAt + REFOLD_AFTER) {
    setBar(true, false); // desplegada amb el botó i s'ha continuat baixant
  }
}
let scrollQueued = false;
window.addEventListener('scroll', () => {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => { scrollQueued = false; onScrollBar(); });
}, { passive: true });

els.mesBoto.addEventListener('click', () => {
  const open = !els.reproductor.classList.contains('obert');
  openedAt = window.scrollY;
  setBar(els.reproductor.classList.contains('plegat'), open);
});
// En apaisat, el panell es tanca tocant fora de la barra.
document.addEventListener('click', (e) => {
  if (landscape.matches && els.reproductor.classList.contains('obert') && !els.reproductor.contains(e.target)) {
    setBar(false, false);
  }
});
// En girar el mòbil o canviar de disposició: barra desplegada i partitura redibuixada (canvia el zoom per defecte).
for (const mq of [narrow, landscape]) {
  mq.addEventListener('change', () => {
    resetBar();
    draw();
  });
}

// ---------- Vista dinàmica ----------

// Botó «Vista dinàmica»: canvia la partitura per una gralla gran (js/dinamica.js). Es recorda entre visites.
const DYN_KEY = 'gralla-dinamica';
let dynamicOn = false;
try { dynamicOn = localStorage.getItem(DYN_KEY) === '1'; } catch { /* sense emmagatzematge */ }

function setDynamic(on) {
  dynamicOn = on;
  document.body.classList.toggle('dinamica-activa', on);
  els.dinamica.hidden = !on;
  els.vistaDinamica.setAttribute('aria-pressed', String(on));
  try { localStorage.setItem(DYN_KEY, on ? '1' : '0'); } catch { /* no es pot desar */ }
  resetBar();
  if (on) {
    dinamica.reinicia();
    if (document.body.classList.contains('amb-obra')) requestAnimationFrame(() => dinamica.alinea());
  } else {
    draw();
  }
}
els.vistaDinamica.addEventListener('click', () => setDynamic(!dynamicOn));
setDynamic(dynamicOn);

// La llegenda de la digitació, oberta a l'ordinador i plegada al mòbil (on l'espai és més valuós).
els.llegenda.open = !narrow.matches;

loadView();
applyView();
buildTable();
initLibrary();
iniciaContacte();
iniciaAfinador({ alObrir: () => player.pause() }); // l'afinador pausa la reproducció perquè el micròfon no escolti l'app
