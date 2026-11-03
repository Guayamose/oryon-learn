/*
  Utilidades compartidas por los interactivos de m11-l11 (clasificadores generativos).
  Contiene: el corpus de mensajes embebido en la lección (idéntico al de las celdas), la tokenización,
  la normal estándar, álgebra 2 × 2 simétrica para las gaussianas del plano, el trazado de fronteras de
  decisión por marching squares y la mezcla de colores de los mapas de clases.
  Todo es determinista: la aleatoriedad sale de rng(seed) del kit.
*/
import type { CSSProperties } from 'react';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

/** Número con signo menos tipográfico. */
export const sn = (x: number, digits = 2) => {
  const s = x.toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/* ------------------------------------------------------------------ */
/* Probabilidad                                                        */
/* ------------------------------------------------------------------ */

/** Φ(x) con la aproximación de erf de Abramowitz y Stegun 7.1.26 (error absoluto < 1.5e-7). */
export function normCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

export const expit = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
export const logit = (p: number) => Math.log(p / (1 - p));

/* ------------------------------------------------------------------ */
/* Corpus embebido (el mismo que en las celdas de la lección)          */
/* ------------------------------------------------------------------ */

export const SPAM: string[] = [
  'Gana un premio de mil euros ahora, responde GRATIS a este mensaje',
  'Oferta exclusiva: descuento del cincuenta por ciento solo hoy, haz clic aquí',
  'Has sido seleccionado para recibir un móvil gratis, llama ya',
  'Últimas horas de la oferta, compra ahora y ahorra dinero',
  'Tu cuenta tiene un premio pendiente, verifica tus datos en el enlace',
  'Préstamo rápido sin papeles, dinero en tu cuenta en una hora',
  'Felicidades, eres el ganador del sorteo de un viaje gratis',
  'Consigue créditos gratis para tu juego favorito, haz clic ya',
  'Gana dinero desde casa sin experiencia, plazas limitadas',
  'Oferta: dos por uno en todos los productos, solo este fin de semana',
  'Reclama tu regalo gratis antes de medianoche en nuestra web',
  'Promoción especial para ti: tarifa ilimitada a mitad de precio',
  'Tu paquete está retenido, paga la tasa en el enlace para recibirlo',
  'Invierte hoy y duplica tu dinero en una semana, garantizado',
  'Has ganado un cupón de cien euros, canjéalo ahora',
  'Descuento exclusivo para clientes: compra ya y recibe un regalo',
  'Llama ahora y participa en el sorteo de un coche nuevo',
  'Pierde diez kilos en un mes con nuestro producto milagroso',
  'Oferta limitada: suscríbete gratis y gana puntos dobles',
  'Último aviso: tu premio caduca hoy, responde SÍ para reclamarlo',
  'Dinero rápido: aprueba tu préstamo en minutos con un clic',
  'Envía PREMIO al número corto y gana una tableta',
  'Rebajas increíbles en electrónica, precios mínimos solo hoy',
  'Tu tarjeta ha sido bloqueada, verifica tus datos en el enlace',
  'Gana un viaje para dos personas, participa gratis ahora',
  'Compra un seguro barato hoy y llévate un regalo',
  'Ingresos extra garantizados trabajando dos horas al día',
  'Felicidades, tu número ha ganado el premio de la semana',
  'Accede gratis a la promoción y consigue saldo ilimitado',
  'Haz clic aquí para cobrar tu reembolso pendiente',
];

export const HAM: string[] = [
  '¿Quedamos mañana para comer en el sitio de siempre?',
  'Llegaré tarde a la reunión, empezad sin mí',
  'Te mando las fotos del viaje cuando llegue a casa',
  '¿Puedes comprar pan y leche al volver del trabajo?',
  'La reunión de mañana se pasa a las diez',
  'Gracias por la cena de ayer, lo pasamos genial',
  '¿Has visto el partido? Vaya final más increíble',
  'Mi madre pregunta si venís el domingo a comer',
  'Te paso el informe revisado antes de las cinco',
  '¿A qué hora sale tu tren mañana?',
  'He dejado las llaves en la mesa de la entrada',
  'Recuerda que el lunes hay examen de matemáticas',
  '¿Te viene bien que hablemos por la tarde?',
  'Ya estoy en casa, avísame cuando salgas',
  'El médico me ha dado cita para el jueves',
  '¿Me pasas los apuntes de la clase de hoy?',
  'Feliz cumpleaños, que pases un día genial',
  'Vamos al cine el sábado, ¿te apuntas?',
  'He llegado bien, mañana te llamo',
  'El proyecto va bien, mañana enseñamos la demo al equipo',
  '¿Puedes revisar mi código antes de la reunión?',
  'Esta noche cenamos en casa de mis padres',
  'Se me ha olvidado el cargador, ¿me lo traes?',
  'Mañana no hay clase, el profesor está enfermo',
  'Te llamo luego, ahora estoy en el trabajo',
  '¿Quieres que pase a recogerte a las ocho?',
  'Gracias por ayudarme con la mudanza el sábado',
  'Compra entradas para el concierto si quedan',
  'Hoy salgo antes del trabajo, ¿tomamos algo?',
  'Ha llegado el paquete que pediste, lo tienes en la entrada',
];

/** Misma tokenización que la celda: re.findall(r"[a-záéíóúüñ]+", s.lower()). */
export const tokenize = (s: string): string[] => s.toLowerCase().match(/[a-záéíóúüñ]+/g) ?? [];

export interface CorpusStats {
  vocab: string[];
  /** recuentos de tokens por clase: [spam, no spam] */
  count: [Map<string, number>, Map<string, number>];
  /** número de documentos de cada clase que contienen la palabra */
  docs: [Map<string, number>, Map<string, number>];
  tokens: [number, number];
  nDocs: [number, number];
}

export function corpusStats(): CorpusStats {
  const count: [Map<string, number>, Map<string, number>] = [new Map(), new Map()];
  const docs: [Map<string, number>, Map<string, number>] = [new Map(), new Map()];
  const tokens: [number, number] = [0, 0];
  const vocab = new Set<string>();
  [SPAM, HAM].forEach((set, c) => {
    for (const d of set) {
      const t = tokenize(d);
      tokens[c] += t.length;
      for (const w of t) {
        vocab.add(w);
        count[c].set(w, (count[c].get(w) ?? 0) + 1);
      }
      for (const w of new Set(t)) docs[c].set(w, (docs[c].get(w) ?? 0) + 1);
    }
  });
  return { vocab: [...vocab].sort(), count, docs, tokens, nDocs: [SPAM.length, HAM.length] };
}

/* ------------------------------------------------------------------ */
/* Gaussianas en el plano                                              */
/* ------------------------------------------------------------------ */

/** Matriz simétrica 2 × 2 [[a, b], [b, c]]. */
export type Sym2 = { a: number; b: number; c: number };

export const symFromAxes = (ang: number, s1: number, s2: number): Sym2 => {
  const co = Math.cos(ang);
  const si = Math.sin(ang);
  return { a: s1 * s1 * co * co + s2 * s2 * si * si, b: (s1 * s1 - s2 * s2) * co * si, c: s1 * s1 * si * si + s2 * s2 * co * co };
};

export const symDet = (S: Sym2) => S.a * S.c - S.b * S.b;

export const symInv = (S: Sym2): Sym2 => {
  const d = symDet(S);
  return { a: S.c / d, b: -S.b / d, c: S.a / d };
};

/** Autovalores (mayor primero) y ángulo del primer autovector de una matriz simétrica 2 × 2. */
export function symEig(S: Sym2): { l1: number; l2: number; ang: number } {
  const tr = S.a + S.c;
  const disc = Math.sqrt(Math.max(0, ((S.a - S.c) / 2) ** 2 + S.b * S.b));
  const l1 = tr / 2 + disc;
  const l2 = tr / 2 - disc;
  const ang = 0.5 * Math.atan2(2 * S.b, S.a - S.c);
  return { l1, l2, ang };
}

/** Puntos de la elipse {x : (x − μ)ᵀ Σ⁻¹ (x − μ) = r²} en coordenadas del dominio. */
export function ellipsePoints(mx: number, my: number, S: Sym2, r: number, n = 72): [number, number][] {
  const { l1, l2, ang } = symEig(S);
  const a = r * Math.sqrt(Math.max(l1, 1e-12));
  const b = r * Math.sqrt(Math.max(l2, 1e-12));
  const co = Math.cos(ang);
  const si = Math.sin(ang);
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * i) / n;
    const u = a * Math.cos(t);
    const v = b * Math.sin(t);
    out.push([mx + u * co - v * si, my + u * si + v * co]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Fronteras de decisión: marching squares sobre δ_a − δ_b             */
/* ------------------------------------------------------------------ */

/**
  Segmentos de la frontera de la regla argmax_k score(x)_k en el rectángulo [x0, x1] × [y0, y1].
  Para cada par de clases (a, b) se trazan las curvas de nivel cero de δ_a − δ_b con marching squares y
  se conserva cada segmento solo si, en su punto medio, a y b son de verdad las dos clases con mayor puntuación.
*/
export function boundarySegments(
  score: (x: number, y: number) => number[],
  K: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  nx: number,
  ny: number,
): [number, number, number, number][] {
  const S: number[][] = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) S.push(score(x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny));
  const at = (i: number, j: number) => S[j * (nx + 1) + i];
  const segs: [number, number, number, number][] = [];
  for (let a = 0; a < K; a++)
    for (let b = a + 1; b < K; b++) {
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const corners: [number, number, number][] = [
            [i, j, at(i, j)[a] - at(i, j)[b]],
            [i + 1, j, at(i + 1, j)[a] - at(i + 1, j)[b]],
            [i + 1, j + 1, at(i + 1, j + 1)[a] - at(i + 1, j + 1)[b]],
            [i, j + 1, at(i, j + 1)[a] - at(i, j + 1)[b]],
          ];
          const pts: [number, number][] = [];
          for (let e = 0; e < 4; e++) {
            const [ia, ja, fa] = corners[e];
            const [ib, jb, fb] = corners[(e + 1) % 4];
            if ((fa > 0) !== (fb > 0)) {
              const t = fa / (fa - fb);
              const gi = ia + t * (ib - ia);
              const gj = ja + t * (jb - ja);
              pts.push([x0 + ((x1 - x0) * gi) / nx, y0 + ((y1 - y0) * gj) / ny]);
            }
          }
          for (let p = 0; p + 1 < pts.length; p += 2) {
            const [ax, ay] = pts[p];
            const [bx, by] = pts[p + 1];
            if (K > 2) {
              const s = score((ax + bx) / 2, (ay + by) / 2);
              const top = Math.max(s[a], s[b]);
              let ok = true;
              for (let c = 0; c < K; c++) if (c !== a && c !== b && s[c] > top + 1e-9) ok = false;
              if (!ok) continue;
            }
            segs.push([ax, ay, bx, by]);
          }
        }
    }
  return segs;
}

/**
  Une los segmentos de marching squares en polilíneas (para que un trazo discontinuo no reinicie el patrón en cada
  celda). Dos extremos se consideran el mismo punto si coinciden tras redondear a 1e−6.
*/
export function chainSegments(segs: [number, number, number, number][]): [number, number][][] {
  const key = (x: number, y: number) => `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`;
  const ends = new Map<string, number[]>();
  segs.forEach(([ax, ay, bx, by], i) => {
    for (const k of [key(ax, ay), key(bx, by)]) {
      const l = ends.get(k);
      if (l) l.push(i);
      else ends.set(k, [i]);
    }
  });
  const used = new Uint8Array(segs.length);
  const lines: [number, number][][] = [];
  const extend = (line: [number, number][], atEnd: boolean) => {
    for (;;) {
      const [x, y] = atEnd ? line[line.length - 1] : line[0];
      const cand = (ends.get(key(x, y)) ?? []).find((j) => !used[j]);
      if (cand === undefined) return;
      used[cand] = 1;
      const [ax, ay, bx, by] = segs[cand];
      const next: [number, number] = key(ax, ay) === key(x, y) ? [bx, by] : [ax, ay];
      if (atEnd) line.push(next);
      else line.unshift(next);
    }
  };
  segs.forEach(([ax, ay, bx, by], i) => {
    if (used[i]) return;
    used[i] = 1;
    const line: [number, number][] = [
      [ax, ay],
      [bx, by],
    ];
    extend(line, true);
    extend(line, false);
    lines.push(line);
  });
  return lines;
}

/* ------------------------------------------------------------------ */
/* Colores                                                             */
/* ------------------------------------------------------------------ */

/** Convierte '#rrggbb' o 'rgb(r, g, b)' en [r, g, b]. */
export function parseColor(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7);
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [128, 128, 128];
}

/** Mezcla a sobre b con peso t ∈ [0, 1]. */
export const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  Math.round(b[0] + (a[0] - b[0]) * t),
  Math.round(b[1] + (a[1] - b[1]) * t),
  Math.round(b[2] + (a[2] - b[2]) * t),
];
