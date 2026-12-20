// Dibuix vertical d'una digitació: polze (darrere) a dalt a l'esquerra,
// tres forats de la mà esquerra, separació, tres forats de la mà dreta.

import { HOLES } from './fingerings.js';

const W = 32;
const H = 132;
const CX = 18;
const R = 6;
const POS = [
  [7, 11],          // polze
  [CX, 34], [CX, 49], [CX, 64],
  [CX, 87], [CX, 102], [CX, 117],
];
const BODY = `<rect class="f-cos" x="${CX - 10}" y="22" width="20" height="106" rx="10"/>`;

function hole([x, y], value, label) {
  const title = `<title>${label}: ${value === 1 ? 'tancat' : value === 0 ? 'obert' : 'mig forat'}</title>`;
  if (value === 1) {
    return `<circle class="f-tancat" cx="${x}" cy="${y}" r="${R}">${title}</circle>`;
  }
  const ring = `<circle class="f-obert" cx="${x}" cy="${y}" r="${R}"/>`;
  if (value === 0) return `<g>${title}${ring}</g>`;
  // Mig forat: meitat esquerra tapada, com a la taula Bessó.
  const half = `<path class="f-tancat" d="M${x},${y - R} A${R},${R} 0 0 0 ${x},${y + R} Z"/>`;
  return `<g>${title}${ring}${half}</g>`;
}

export function fingeringSVG(fingering, { size = 1 } = {}) {
  const w = W * size;
  const h = H * size;
  if (!fingering) {
    return `<svg class="digitacio buida" viewBox="0 0 ${W} ${H}" width="${w}" height="${h}" aria-label="Sense digitació">
      ${BODY}
      <text class="f-interrogant" x="${CX}" y="82" text-anchor="middle">?</text>
    </svg>`;
  }
  const holes = fingering.holes.map((v, i) => hole(POS[i], v, HOLES[i].label)).join('');
  return `<svg class="digitacio" viewBox="0 0 ${W} ${H}" width="${w}" height="${h}" role="img" aria-label="Digitació">
    ${BODY}
    <line class="f-separa" x1="${CX - 10}" x2="${CX + 10}" y1="75.5" y2="75.5"/>
    ${holes}
  </svg>`;
}

// ---------- Gralla gran (vista dinàmica) ----------

// Canvi d'un forat respecte de la nota anterior: 'tapa' (s'ha de tapar), 'destapa' (s'ha de destapar) o null.
export function holeChange(prev, cur) {
  if (prev === undefined || prev === null || prev === cur) return null;
  return cur > prev ? 'tapa' : 'destapa';
}

// La mateixa geometria que la digitació petita, amb el broquet a dalt i la campana a baix.
// Els forats que canvien respecte de `previous` porten la classe f-tapa (vermell sòlid) o f-destapa (contorn vermell).
export function bigFingeringSVG(fingering, previous = null, { dim = false } = {}) {
  const reed = `<rect class="f-broquet" x="${CX - 3}" y="4" width="6" height="20" rx="2"/>`;
  const bell = `<path class="f-cos" d="M${CX - 10},124 L${CX - 10},128 Q${CX - 10},140 ${CX - 16},152 L${CX + 16},152 Q${CX + 10},140 ${CX + 10},128 L${CX + 10},124 Z"/>`;
  const body = `<rect class="f-cos" x="${CX - 10}" y="20" width="20" height="112" rx="9"/>`;
  const holes = (fingering?.holes ?? []).map((v, i) => {
    const [x, y] = POS[i];
    const change = holeChange(previous?.holes?.[i], v);
    const label = `<title>${HOLES[i].label}: ${v === 1 ? 'tancat' : v === 0 ? 'obert' : 'mig forat'}${change === 'tapa' ? ' (tapa’l)' : change === 'destapa' ? ' (destapa’l)' : ''}</title>`;
    const cls = change ? ` canvi f-${change}` : '';
    if (v === 1) return `<circle class="f-tancat${cls}" cx="${x}" cy="${y}" r="${R}" data-forat="${i}">${label}</circle>`;
    const ring = `<circle class="f-obert${cls}" cx="${x}" cy="${y}" r="${R}" data-forat="${i}"/>`;
    if (v === 0) return `<g>${label}${ring}</g>`;
    const half = `<path class="f-tancat${cls}" d="M${x},${y - R} A${R},${R} 0 0 0 ${x},${y + R} Z"/>`;
    return `<g>${label}${ring}${half}</g>`;
  }).join('');
  return `<svg class="digitacio-gran${dim ? ' apagada' : ''}" viewBox="-2 0 40 156" role="img" aria-label="Digitació">
    ${reed}${bell}${body}
    <line class="f-separa" x1="${CX - 10}" x2="${CX + 10}" y1="75.5" y2="75.5"/>
    ${fingering ? holes : `<text class="f-interrogant" x="${CX}" y="82" text-anchor="middle">?</text>`}
  </svg>`;
}
