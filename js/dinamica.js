// Vista dinàmica: una gralla gran (o dues, amb les dues veus) amb la digitació de la nota que sona.
// Els forats que canvien respecte de la nota anterior es pinten de vermell (sòlid: tapa'l; contorn: destapa'l).
// Pensada per a qui no llegeix partitura. Tot es calcula a partir de la posició del reproductor, així funciona
// igual reproduint, aturat o avançant nota a nota amb ◀ ▶ (també dins les repeticions).

import { getFingering, SO_REAL } from './fingerings.js';
import { bigFingeringSVG, fingeringSVG } from './fingering-svg.js';
import { noteName } from './render.js';

const EPS = 1e-6;

export function creaVistaDinamica({ container, player, getShown }) {
  const gralles = container.querySelector('.din-gralles');
  const anterior = container.querySelector('[data-pas="-1"]');
  const seguent = container.querySelector('[data-pas="1"]');
  let notes = new Map();   // id → nota, de les veus que es mostren
  let lastStart = [];      // per veu: índex de la marca on va començar la nota mostrada (per al pols)

  // Torna a llegir les veus (en canviar de cançó, de veu o de transposició).
  function reinicia() {
    notes = new Map();
    for (const { score } of getShown()) for (const m of score.measures) for (const n of m.notes) notes.set(n.id, n);
    lastStart = [];
    gralles.innerHTML = '';
    actualitza();
  }

  const isStart = (n) => n && !n.isRest && !n.tieStop; // una nota nova (no un silenci ni la continuació d'una lligadura)

  // Índex de l'última marca que ha començat a l'instant q.
  function markAt(marks, q) {
    let lo = 0;
    let hi = marks.length - 1;
    let found = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (marks[mid].start <= q + EPS) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return found;
  }

  // Què cal mostrar per a una veu a l'instant q: nota actual (o silenci), l'anterior i la següent.
  function estat(v, q) {
    const marks = player.events.marks[v] || [];
    if (!marks.length) return null;
    const i = markAt(marks, q);
    const note = (k) => notes.get(marks[k]?.id);
    let cur = i;
    while (cur > 0 && note(cur)?.tieStop) cur--; // continuació d'una lligadura: és la mateixa nota
    const rest = !note(cur) || note(cur).isRest;
    let prev = cur - 1;
    while (prev >= 0 && !isStart(note(prev))) prev--;
    let next = i + 1;
    while (next < marks.length && !isStart(note(next))) next++;
    return {
      cur: rest ? null : note(cur),
      curIdx: cur,
      last: prev >= 0 ? note(prev) : null, // en un silenci, la gralla es queda amb l'última nota tocada
      next: next < marks.length ? note(next) : null,
    };
  }

  function nomNota(n) {
    return n ? noteName(n) : '';
  }

  function actualitza() {
    if (container.hidden) return;
    const shown = getShown();
    if (!shown.length) return;
    const q = player.currentQ();
    if (gralles.children.length !== shown.length) {
      gralles.innerHTML = shown.map(({ nom }) => `
        <div class="din-veu">
          ${shown.length > 1 ? `<div class="din-etiqueta">${nom}</div>` : ''}
          <div class="din-cap"><span class="din-nom"></span><span class="bufa" hidden>fort</span></div>
          <div class="din-cos">
            <div class="din-gran"></div>
            <div class="din-seguent"><span class="din-despres">Després</span><span class="din-nom-petit"></span><div class="din-petita"></div></div>
          </div>
        </div>`).join('');
    }
    shown.forEach((_, v) => {
      const el = gralles.children[v];
      const s = estat(v, q);
      if (!s) return;
      const shownNote = s.cur ?? s.last;
      const fing = shownNote ? getFingering(shownNote.midi) : null;
      const prevFing = s.cur && s.last ? getFingering(s.last.midi) : null;
      el.querySelector('.din-nom').textContent = s.cur ? nomNota(s.cur) : 'Silenci';
      el.querySelector('.bufa').hidden = !(s.cur && fing?.overblow);
      el.querySelector('.din-gran').innerHTML = bigFingeringSVG(fing, prevFing, { dim: !s.cur });
      const seg = el.querySelector('.din-seguent');
      seg.hidden = !s.next;
      if (s.next) {
        el.querySelector('.din-nom-petit').textContent = nomNota(s.next);
        el.querySelector('.din-petita').innerHTML = fingeringSVG(getFingering(s.next.midi));
      }
      // Pols: nota nova amb la mateixa digitació que l'anterior (sense cap forat en vermell).
      if (s.cur && lastStart[v] !== undefined && lastStart[v] !== s.curIdx
        && prevFing && fing && prevFing.holes.join() === fing.holes.join()) {
        el.classList.remove('pols');
        void el.offsetWidth; // reinicia l'animació
        el.classList.add('pols');
      } else if (lastStart[v] !== s.curIdx) {
        el.classList.remove('pols');
      }
      lastStart[v] = s.cur ? s.curIdx : lastStart[v];
    });
    marcaPassos(q);
  }

  // Moments en què alguna de les veus comença una nota nova (per a ◀ ▶).
  function inicis() {
    const set = new Set();
    getShown().forEach((_, v) => {
      for (const m of player.events.marks[v] || []) if (isStart(notes.get(m.id))) set.add(Math.round(m.start * 1e6) / 1e6);
    });
    return [...set].sort((a, b) => a - b);
  }

  function marcaPassos(q = player.currentQ()) {
    const t = inicis();
    anterior.disabled = !t.some((x) => x < q - EPS);
    seguent.disabled = !t.some((x) => x > q + EPS);
  }

  function pas(dir) {
    const q = player.currentQ();
    const t = inicis();
    const target = dir > 0 ? t.find((x) => x > q + EPS) : [...t].reverse().find((x) => x < q - EPS);
    if (target === undefined) return;
    const sonava = player.state === 'playing';
    player.seekToQ(target);
    if (!sonava) {
      // Fa sonar la nota (o les notes) que comencen aquí, com quan es toca una nota de la partitura.
      getShown().forEach((_, v) => {
        const marks = player.events.marks[v] || [];
        const m = marks[markAt(marks, target)];
        const n = m && Math.abs(m.start - target) < EPS ? notes.get(m.id) : null;
        if (isStart(n)) player.previewNote(n.midi + SO_REAL);
      });
    }
  }
  anterior.addEventListener('click', () => pas(-1));
  seguent.addEventListener('click', () => pas(1));

  // Mida: la gralla ocupa l'alçada que queda sota la barra del reproductor (que queda fixa a dalt).
  const GAP = 10;
  function recalculaMida() {
    if (container.hidden) return;
    const barH = document.getElementById('reproductor').offsetHeight;
    // Espai per al nom de la nota, l'etiqueta de la veu, els botons ◀ ▶ i els marges. En apaisat van al costat.
    const apaisat = window.matchMedia('(orientation: landscape) and (max-height: 500px)').matches;
    const reservat = apaisat ? 30 : 175;
    let h = Math.min(window.innerHeight - barH - GAP - reservat, 640);
    if (!apaisat) {
      // Amplada: la gralla gran va centrada a la seva columna, amb lloc a cada costat per a la nota següent
      // (així no es desplaça). Amb dues veus al mòbil, això la fa una mica més petita.
      const veus = Math.max(1, getShown().length);
      const columna = (container.clientWidth - 16 - (veus - 1) * 28) / veus;
      const costat = 2 * (container.querySelector('.din-seguent')?.offsetWidth || 46) + 16;
      h = Math.min(h, ((columna - costat) * 156) / 40);
    }
    h = Math.max(apaisat ? 140 : 160, h);
    container.style.setProperty('--din-h', `${Math.round(h)}px`);
  }

  // Desplaça la pàgina perquè la vista quedi just sota la barra i es vegi sencera.
  function alinea() {
    if (container.hidden) return;
    recalculaMida();
    const barH = document.getElementById('reproductor').offsetHeight;
    const top = container.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: Math.max(0, top - barH - GAP) });
  }

  return { reinicia, actualitza, recalculaMida, alinea, pas };
}
