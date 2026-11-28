import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Select, Button } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, rng, shuffled, decodeHexImage, p2 } from './lib';
import { GALLERY_HEX, GALLERY_NAMES } from './galleryData';

/*
  Interactivo «Galería de tareas pretexto» de m12-l20.
  Pregunta: ¿qué supervisión se fabrica a partir de una imagen sin etiquetar, y qué le exige (o le prohíbe) a la representación?
  Datos: diez imágenes reales del test de Fashion-MNIST (galleryData.ts). Los pares entrada-etiqueta se generan aquí (rotaciones
  de 90 grados como torch.rot90 del laboratorio, teselas de 8x8 con huecos de 2 píxeles, bloques de 4x4 enmascarados, ruido
  gaussiano); no hay ninguna cifra precalculada: todas las lecturas se calculan sobre el par que ves.
*/

type Task = 'rot' | 'jig' | 'ctx' | 'mask' | 'den';
const TASKS: { value: Task; label: string }[] = [
  { value: 'rot', label: 'Rotación' },
  { value: 'jig', label: 'Rompecabezas' },
  { value: 'ctx', label: 'Contexto' },
  { value: 'mask', label: 'Máscara' },
  { value: 'den', label: 'Ruido' },
];

const N = 28;

/** Giro de k cuartos de vuelta en sentido antihorario (como torch.rot90 con dims (2, 3)). */
function rot90(img: Float32Array, k: number): Float32Array {
  let cur = img;
  for (let t = 0; t < ((k % 4) + 4) % 4; t++) {
    const out = new Float32Array(N * N);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) out[i * N + j] = cur[j * N + (N - 1 - i)];
    cur = out;
  }
  return cur;
}

/** Diez permutaciones de las 9 teselas, escogidas con una búsqueda voraz de máxima distancia de Hamming mínima entre 400 candidatas. */
const PERMS: number[][] = (() => {
  const g = rng(3);
  const cands = Array.from({ length: 400 }, () => shuffled(9, g.uniform));
  const ham = (a: number[], b: number[]) => a.reduce((s, v, i) => s + (v !== b[i] ? 1 : 0), 0);
  const chosen = [cands[0]];
  while (chosen.length < 10) {
    let best = cands[0];
    let bs = -1;
    for (const c of cands) {
      const s = Math.min(...chosen.map((q) => ham(c, q)));
      if (s > bs) {
        bs = s;
        best = c;
      }
    }
    chosen.push(best);
  }
  return chosen;
})();

const POS_NAMES = ['arriba y a la izquierda', 'arriba', 'arriba y a la derecha', 'a la izquierda', 'a la derecha', 'abajo y a la izquierda', 'abajo', 'abajo y a la derecha'];
const NEIGHBORS = [0, 1, 2, 3, 5, 6, 7, 8]; // índices de tesela (fila * 3 + columna) distintos del central (4)

function tile(img: Float32Array, r: number, c: number, size: number, pitch: number): Float32Array {
  const out = new Float32Array(size * size);
  for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) out[i * size + j] = img[(r * pitch + i) * N + c * pitch + j];
  return out;
}

function Pic({ v, side, px, fill, outline, tint, en = false }: { en?: boolean; v: Float32Array; side: number; px: number; fill?: (i: number) => string | null; outline?: { x: number; y: number; s: number; c: string }[]; tint?: (i: number) => boolean }) {
  const rects: ReactNode[] = [];
  for (let i = 0; i < v.length; i++) {
    const t = tint?.(i);
    const f = fill?.(i);
    if (f) rects.push(<rect key={i} x={i % side} y={Math.floor(i / side)} width={1.02} height={1.02} fill={f} />);
    else if (!t && v[i] > 0.015) {
      const g = Math.round(255 * Math.min(1, Math.max(0, v[i])));
      rects.push(<rect key={i} x={i % side} y={Math.floor(i / side)} width={1.02} height={1.02} fill={`rgb(${g},${g},${g})`} />);
    }
  }
  return (
    <svg viewBox={`0 0 ${side} ${side}`} width={p2(side * px)} height={p2(side * px)} style={{ display: 'block', background: '#000', border: '1px solid var(--viz-grid)', maxWidth: '100%' }} role="img" aria-label={en ? 'Image of '+side+' by '+side+' pixels' : "Imagen de 28 por 28 píxeles"} shapeRendering="crispEdges">
      {rects}
      {outline?.map((o, i) => (
        <rect key={`o${i}`} x={o.x + 0.3} y={o.y + 0.3} width={o.s - 0.6} height={o.s - 0.6} fill="none" stroke={o.c} strokeWidth={0.7} />
      ))}
    </svg>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ ...panelTitle, fontSize: '0.72rem', margin: '0 0 0.2rem 0' }}>{title}</div>
      {children}
    </div>
  );
}

type Q = { question: string; options: string[]; answer: number; notes: string[]; why: string };
const QUESTIONS: Record<Task, Q> = {
  rot: {
    question: 'Entrenas con esta tarea un codificador que es **invariante** a giros de 90° (da la misma representación al girar la entrada). ¿Qué exactitud máxima puede alcanzar la cabeza que predice el giro?',
    options: [
      '100 %: si la representación conserva qué objeto es, tiene lo que hace falta para saber cómo está girado.',
      '25 %, el azar: con los cuatro giros la cabeza recibe exactamente la misma representación y no puede distinguirlos.',
      'Entre 25 % y 100 %, según el objeto: solo se confunden los objetos simétricos.',
    ],
    answer: 1,
    notes: [
      'Saber qué objeto es no basta: la etiqueta es el giro, y la representación invariante lo ha descartado por construcción.',
      'Correcto. Es el resultado general que demostrarás en el ejercicio de la demostración: predecir la transformación exige que la representación NO sea invariante a ella.',
      'Los objetos simétricos son un problema aparte (también los resuelve mal un codificador no invariante). Con un codificador invariante fallan todos.',
    ],
    why: 'La tarea obliga a la representación a conservar la orientación y le prohíbe ser invariante a los giros. A cambio, para saber si una camiseta está del derecho tiene que reconocer sus partes: mangas, cuello, bajo.',
  },
  jig: {
    question: 'Para ordenar las teselas barajadas, ¿qué debe notar la representación?',
    options: [
      'Basta con el contenido de cada tesela por separado: una bolsa de teselas sin orden resuelve la tarea.',
      'Cómo encajan las partes en el objeto (la manga arriba, el bajo abajo): no puede ser invariante a la disposición de las partes.',
      'Solo la posición de cada tesela en la imagen: su contenido es irrelevante.',
    ],
    answer: 1,
    notes: [
      'La etiqueta es la permutación, es decir, la disposición. Dos barajados con las mismas teselas tienen etiquetas distintas: una bolsa de teselas no las distingue.',
      'Correcto: hay que reconocer cada tesela como «parte de qué» y saber dónde le corresponde. Es sensibilidad a la estructura parte-todo, no a la textura.',
      'Tras barajar, la posición en la imagen es justo lo que no informa: la entrada solo trae contenido, y es el contenido el que dice dónde debería ir cada tesela.',
    ],
    why: 'El rompecabezas exige un modelo de la disposición típica de las partes. Pon y quita los huecos: sin separación, la continuidad exacta de los bordes entre teselas vecinas permite resolverlo casi sin entender el objeto.',
  },
  ctx: {
    question: 'Esta tarea da dos teselas separadas y pregunta dónde está la segunda respecto a la primera. ¿Qué atajo hay que impedir al diseñarla?',
    options: [
      'Que la red compare el contenido exacto de los bordes de las dos teselas para deducir su vecindad sin reconocer el objeto: por eso se separan con un hueco.',
      'Que las teselas tengan el mismo tamaño: así es trivial saber cuál es la central.',
      'Que haya ocho etiquetas posibles: con tantas clases la red memoriza las respuestas.',
    ],
    answer: 0,
    notes: [
      'Correcto. Es el espíritu del diseño de Doersch y coautores: los huecos y el desplazamiento aleatorio de las teselas, porque una red siempre aprende el atajo más barato que reduce la pérdida.',
      'El tamaño igual no es un atajo: la red recibe siempre la central en primer lugar, así que no tiene que deducir cuál es. Lo que hay que impedir es que deduzca la posición relativa sin mirar el contenido.',
      'Ocho etiquetas dan un azar de 12.5 %; memorizar ocho respuestas no es posible sin mirar las teselas.',
    ],
    why: 'Con el hueco, los píxeles de borde de las dos teselas ya no continúan el uno en el otro: para acertar hay que saber, por ejemplo, que a la derecha de «cuello» va «manga». La tarea favorece representaciones sensibles a la posición relativa de las partes.',
  },
  mask: {
    question: 'Esta tarea tapa bloques y pide reconstruirlos. A diferencia de la rotación o el rompecabezas, ¿qué le exige a la representación?',
    options: [
      'Ser invariante al contenido local: si lo ignora, el resto de la imagen basta para adivinar lo tapado.',
      'Retener bastante detalle de la imagen visible (forma, textura, tono), porque la reconstrucción se mide píxel a píxel.',
      'Conocer la orientación del objeto, igual que en la rotación.',
    ],
    answer: 1,
    notes: [
      'Es al revés: cuanto más contenido local retenga, mejor reconstruye. La invariancia al contenido local la haría fallar.',
      'Correcto. Es una tarea reconstructiva: la supervisión es la propia imagen, y por eso la representación tiende a conservar mucha información, incluida la poco semántica (tono, textura exacta).',
      'Conservar la orientación sí le hace falta (para poner cada píxel en su sitio), pero no es lo que la distingue de la rotación: aquí la etiqueta no es la orientación sino la propia imagen, y eso exige retener mucho más.',
    ],
    why: 'Enmascarar convierte la imagen en su propia etiqueta. Cuanto mayor es la fracción tapada, más tiene que «entender» la red la estructura del objeto para rellenar; con una fracción pequeña basta interpolar los bordes (el atajo local).',
  },
  den: {
    question: 'Un autoencoder se entrena para devolver la imagen limpia a partir de la ruidosa. ¿Qué invariancia induce, y qué pide conservar?',
    options: [
      'Empuja hacia la invariancia al ruido (representaciones parecidas con o sin ruido), conservando la estructura de la imagen que el ruido no destruye.',
      'Invariancia a los giros, porque el ruido es isótropo.',
      'Ninguna: el autoencoder copia la entrada, también el ruido, y eso es lo que minimiza el error.',
    ],
    answer: 0,
    notes: [
      'Correcto. El objetivo es la imagen limpia: copiar el ruido empeora el error, así que la red tiene que descartarlo y quedarse con lo que sí es predecible (Vincent y coautores, 2008). La invariancia que induce es aproximada, no exacta: en la figura de los aumentos verás cuánto se acerca.',
      'El ruido isótropo no tiene relación con los giros de la imagen; la tarea no la induce.',
      'Copiar el ruido es lo que haría un autoencoder sin corrupción. Con la corrupción, copiar la entrada da un error igual a la varianza del ruido, que es lo que ves en la lectura.',
    ],
    why: 'La corrupción es un aumento de datos con la etiqueta «la imagen limpia»: el ruido que se añade es lo que la red aprende a ignorar. Esa es la idea general de la lección: el aumento decide la invariancia.',
  },
};

const QUESTIONS_EN: Record<Task, Q> = {
  "rot": {
    "question": "You train an encoder on this task that is **invariant** to 90° rotations (it gives the same representation when the input is rotated). What maximum accuracy can the head predicting rotation achieve?",
    "options": [
      "100%: if the representation retains the object identity, it contains what is needed to tell its rotation.",
      "25%, chance: for all four rotations the head receives exactly the same representation and cannot distinguish them.",
      "Between 25% and 100%, depending on the object: only symmetric objects are confused."
    ],
    "answer": 1,
    "notes": [
      "Object identity is not enough: the label is the rotation, which the invariant representation discards by construction.",
      "Correct. This is the general result you will prove in the proof exercise: predicting a transformation requires a representation that is NOT invariant to it.",
      "Symmetric objects are a separate problem (even a non-invariant encoder handles them poorly). An invariant encoder fails on all objects."
    ],
    "why": "The task forces the representation to retain orientation and prevents rotation invariance. In exchange, to tell whether a T-shirt is upright it must recognize its parts: sleeves, neck and hem."
  },
  "jig": {
    "question": "To order the shuffled tiles, what must the representation notice?",
    "options": [
      "Each tile’s content alone is enough: an unordered bag of tiles solves the task.",
      "How the parts fit together in the object (sleeve above, hem below): it cannot be invariant to their arrangement.",
      "Only each tile’s position in the image matters; its content is irrelevant."
    ],
    "answer": 1,
    "notes": [
      "The label is the permutation, or arrangement. Two shuffles with the same tiles have different labels, which a bag of tiles cannot distinguish.",
      "Correct: each tile must be recognized as a part of something and assigned its proper place. This is sensitivity to part–whole structure rather than texture.",
      "After shuffling, position in the image is exactly what does not reveal the answer: content tells where each tile should go."
    ],
    "why": "The jigsaw requires a model of the typical arrangement of parts. Toggle the gaps: without them, exact continuity of neighboring tile edges offers a shortcut that barely requires understanding the object."
  },
  "ctx": {
    "question": "This task gives two separated tiles and asks where the second is relative to the first. Which shortcut must its design prevent?",
    "options": [
      "Comparing the exact edge content of the tiles to infer adjacency without recognizing the object: this is why a gap separates them.",
      "Giving the tiles the same size, which makes the central tile trivial to identify.",
      "Having eight possible labels: with so many classes the network memorizes the answers."
    ],
    "answer": 0,
    "notes": [
      "Correct. This is the idea behind Doersch and colleagues’ design: gaps and random tile shifts, because a network learns the cheapest shortcut that reduces loss.",
      "Equal size is not a shortcut: the network always receives the central tile first. The goal is to prevent it inferring relative position without examining content.",
      "Eight labels give a 12.5% chance baseline; memorizing eight answers cannot solve the task without looking at the tiles."
    ],
    "why": "The gap breaks edge continuity between the tiles: to answer, the network must know, for example, that a sleeve lies to the right of a neck. The task favors representations sensitive to relative part positions."
  },
  "mask": {
    "question": "This task masks blocks and asks for their reconstruction. Unlike rotation or jigsaws, what does it require of the representation?",
    "options": [
      "Invariance to local content: if it ignores this, the rest of the image is enough to guess the missing part.",
      "Retaining enough visible detail (shape, texture, tone), because reconstruction is measured pixel by pixel.",
      "Knowing the object orientation, just as in rotation."
    ],
    "answer": 1,
    "notes": [
      "The opposite: the more local content it retains, the better it reconstructs. Invariance to local content would make it fail.",
      "Correct. This is a reconstruction task: the image itself provides supervision, so the representation tends to retain much information, including nonsemantic details such as tone and exact texture.",
      "Orientation is needed to put each pixel in place, but it does not distinguish this from rotation: the label here is the image itself, requiring much more information."
    ],
    "why": "Masking turns the image into its own label. The larger the masked fraction, the more the network must understand object structure to fill it in; for a small fraction, interpolating edges offers a local shortcut."
  },
  "den": {
    "question": "An autoencoder is trained to recover a clean image from a noisy one. What invariance does this induce, and what must it retain?",
    "options": [
      "It encourages noise invariance (similar representations with and without noise), while retaining image structure that noise does not destroy.",
      "Rotation invariance, because noise is isotropic.",
      "None: the autoencoder copies the input, including noise, which minimizes error."
    ],
    "answer": 0,
    "notes": [
      "Correct. The target is the clean image: copying noise increases error, so the network must discard it and retain predictable information (Vincent and colleagues, 2008). The induced invariance is approximate, not exact: the augmentation figure shows how close it gets.",
      "Isotropic noise is unrelated to image rotation; the task does not induce rotation invariance.",
      "Copying noise is what an autoencoder without corruption would do. With corruption, copying the input yields an error equal to the noise variance, as shown in the readout."
    ],
    "why": "Corruption is an augmentation whose label is the clean image: the network learns to ignore the added noise. This is the general lesson: augmentation determines invariance."
  }
};

export default function PretextGallery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names = en ? ['T-shirt', 'Trouser', 'Pullover', 'Dress', 'Coat', 'Sandal', 'Shirt', 'Sneaker', 'Bag', 'Ankle boot'] : GALLERY_NAMES;
  const positions = en ? ['above left', 'above', 'above right', 'left', 'right', 'below left', 'below', 'below right'] : POS_NAMES;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [task, setTask] = useState<Task>('rot');
  const [img, setImg] = useState(0);
  const [pair, setPair] = useState(0);
  const [gap, setGap] = useState(true);
  const [ratio, setRatio] = useState(0.5);
  const [sigma, setSigma] = useState(0.4);
  const [answers, setAnswers] = useState<Partial<Record<Task, number>>>({});

  const x = useMemo(() => decodeHexImage(GALLERY_HEX[img]), [img]);
  const W = Math.max(260, w);
  const px = Math.max(2, Math.min(5, (W - 24) / (28 * 3.2 + 18)));
  const side = N * px;

  const answered = Object.keys(answers).length;
  const q = (en ? QUESTIONS_EN : QUESTIONS)[task];
  const got = answers[task];

  const seed = 1000 * img + 31 * pair + 7;
  const view = useMemo(() => {
    const g = rng(seed + (task === 'rot' ? 1 : task === 'jig' ? 2 : task === 'ctx' ? 3 : task === 'mask' ? 4 : 5));
    if (task === 'rot') {
      const k = g.int(0, 3);
      return { k, label: String(k), nlabels: 4 };
    }
    if (task === 'jig') {
      const li = g.int(0, 9);
      const perm = PERMS[li];
      const size = gap ? 8 : 9;
      const pitch = gap ? 10 : 9;
      const out = new Float32Array(N * N);
      for (let p = 0; p < 9; p++) {
        const src = perm[p];
        const t = tile(x, Math.floor(src / 3), src % 3, size, pitch);
        for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) out[(Math.floor(p / 3) * pitch + i) * N + (p % 3) * pitch + j] = t[i * size + j];
      }
      return { out, li, perm, label: String(li), nlabels: 10 };
    }
    if (task === 'ctx') {
      const nb = g.int(0, 7);
      return { nb, label: String(nb), nlabels: 8 };
    }
    if (task === 'mask') {
      const m = Math.round(ratio * 49);
      const blocks = shuffled(49, g.uniform).slice(0, m);
      const hidden = new Set<number>();
      let sq = 0;
      for (const b of blocks) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const idx = (Math.floor(b / 7) * 4 + i) * N + (b % 7) * 4 + j;
        hidden.add(idx);
        sq += x[idx] * x[idx];
      }
      return { hidden, m, mse0: sq / (m * 16 || 1) };
    }
    const noisy = Float32Array.from(x, (v) => v + sigma * g.normal());
    let e = 0;
    for (let i = 0; i < noisy.length; i++) e += (noisy[i] - x[i]) ** 2;
    return { noisy, copyMse: e / noisy.length };
  }, [task, x, seed, gap, ratio, sigma]);

  const v = view as Record<string, any>;
  const body: ReactNode = (() => {
    if (task === 'rot') {
      return (
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
          {[0, 1, 2, 3].map((k) => (
            <Panel key={k} title={`${en ? 'rotation' : 'giro'} ${k * 90}°  →  ${en ? 'label' : 'etiqueta'} ${k}${k === v.k ? (en ? '  (sample)' : '  (muestra)') : ''}`}>
              <Pic en={en} v={rot90(x, k)} side={N} px={narrow ? p2(Math.min(4.5, (W - 24) / 56)) : px * 0.85} outline={k === v.k ? [{ x: 0, y: 0, s: N, c: 'var(--viz-2)' }] : undefined} />
            </Panel>
          ))}
        </div>
      );
    }
    if (task === 'jig') {
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          <Panel title={en ? "Original image" : "Imagen original"}>
            <Pic en={en} v={x} side={N} px={px} />
          </Panel>
          <Panel title={en ? `Input: the 9 shuffled tiles  →  permutation ${v.label} of 10` : `Entrada: las 9 teselas barajadas  →  permutación ${v.label} de 10`}>
            <Pic en={en} v={v.out} side={N} px={px} />
          </Panel>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-2)', alignSelf: 'end', maxWidth: 200 }}>
            <RichText text={en ? `Tile order: **${v.perm.map((t: number) => t + 1).join(' ')}** (read by rows: each position holds the original tile with that number).` : `Orden de las teselas: **${v.perm.map((t: number) => t + 1).join(' ')}** (lectura por filas: en cada posición va la tesela del original con ese número).`} />
          </div>
        </div>
      );
    }
    if (task === 'ctx') {
      const r = Math.floor(NEIGHBORS[v.nb] / 3);
      const c = NEIGHBORS[v.nb] % 3;
      const tc = tile(x, 1, 1, 8, 10);
      const tn = tile(x, r, c, 8, 10);
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
          <Panel title={en ? "Image with both tiles marked" : "Imagen con las dos teselas marcadas"}>
            <Pic en={en} v={x} side={N} px={px} outline={[{ x: 10, y: 10, s: 8, c: 'var(--viz-1)' }, { x: c * 10, y: r * 10, s: 8, c: 'var(--viz-2)' }]} />
          </Panel>
          <Panel title={en ? "Input: two tiles (central and neighbor)" : "Entrada: dos teselas (central y vecina)"}>
            <div style={{ display: 'flex', gap: 10 }}>
              <Pic en={en} v={tc} side={8} px={px * 2.6} />
              <Pic en={en} v={tn} side={8} px={px * 2.6} />
            </div>
          </Panel>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-2)', maxWidth: 220 }}>
            {en ? 'Label: ' : 'Etiqueta: '}<b>{v.nb}</b>{en ? ', the second is ' : ', la segunda está '}<b>{positions[v.nb]}</b>{en ? ' of the first.' : ' de la primera.'}
          </div>
        </div>
      );
    }
    if (task === 'mask') {
      const hidden: Set<number> = v.hidden;
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          <Panel title={en ? "Input: image with masked blocks" : "Entrada: imagen con bloques tapados"}>
            <Pic en={en} v={x} side={N} px={px} fill={(i) => (hidden.has(i) ? 'var(--viz-2)' : null)} tint={(i) => hidden.has(i)} />
          </Panel>
          <Panel title={en ? "Label: the masked pixels (the rest do not count)" : "Etiqueta: los píxeles tapados (el resto no cuenta)"}>
            <Pic en={en} v={x} side={N} px={px} tint={(i) => !hidden.has(i)} />
          </Panel>
        </div>
      );
    }
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
        <Panel title={en ? "Input: noisy image" : "Entrada: imagen con ruido"}>
          <Pic en={en} v={v.noisy} side={N} px={px} />
        </Panel>
        <Panel title={en ? "Label: clean image" : "Etiqueta: la imagen limpia"}>
          <Pic en={en} v={x} side={N} px={px} />
        </Panel>
      </div>
    );
  })();

  const description: Record<Task, string> = {
    rot: String.raw`Etiqueta $y \in \{0,1,2,3\}$ = número de cuartos de vuelta. Es la tarea de Gidaris y coautores (2018). El laboratorio entrena con ella.`,
    jig: String.raw`Etiqueta = índice de la permutación aplicada a las 9 teselas, dentro de un conjunto de $P$ permutaciones lejanas entre sí (aquí $P = 10$; Noroozi y Favaro usan un conjunto mucho mayor).`,
    ctx: String.raw`Etiqueta $y \in \{0, \dots, 7\}$ = posición de la segunda tesela respecto a la central (Doersch y coautores, 2015).`,
    mask: String.raw`Etiqueta = la propia imagen en los bloques tapados: la pérdida se mide solo ahí. Es el esquema de los autoencoders enmascarados que verás en el módulo de visión.`,
    den: String.raw`Etiqueta = la imagen limpia $\vb{x}$; entrada $\tilde{\vb{x}} = \vb{x} + \sigma\,\vb{\varepsilon}$ con $\vb{\varepsilon} \sim \Normal(\vb{0}, \mat{I})$ (autoencoder con eliminación de ruido, Vincent y coautores, 2008).`,
  };

  const descriptionEn: Record<Task, string> = {
  "rot": "Label y ∈ {0,1,2,3} = number of quarter-turns. This is the task of Gidaris and colleagues (2018). The lab trains with it.",
  "jig": "Label = index of the permutation applied to the nine tiles, within a set of P mutually distant permutations (here P = 10; Noroozi and Favaro use a much larger set).",
  "ctx": "Label y ∈ {0, …, 7} = position of the second tile relative to the central tile (Doersch and colleagues, 2015).",
  "mask": "Label = the image itself in the masked blocks: loss is measured only there. This is the masked-autoencoder scheme covered in the vision module.",
  "den": "Label = the clean image x; input x̃ = x + σε with ε ∼ Normal(0, I) (denoising autoencoder, Vincent and colleagues, 2008)."
};

  const chance = task === 'rot' ? '25 %' : task === 'jig' ? '10 %' : task === 'ctx' ? '12.5 %' : '';

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setTask('rot');
        setImg(0);
        setPair(0);
        setGap(true);
        setRatio(0.5);
        setSigma(0.4);
        setAnswers({});
      }}
      hint={en ? "Choose a task, inspect the pair it creates and answer before moving on. “Another pair” draws a new transformation of the same image." : "Elige una tarea, mira el par que fabrica y contesta antes de pasar a la siguiente. «Otro par» sortea una nueva transformación de la misma imagen."}
      controls={
        <>
          <Segmented label={en ? "Pretext task" : "Tarea pretexto"} value={task} options={TASKS.map((t) => ({ value: t.value, label: `${answers[t.value] !== undefined ? '✓ ' : ''}${en ? ({rot:'Rotation',jig:'Jigsaw',ctx:'Context',mask:'Mask',den:'Noise'} as Record<Task,string>)[t.value] : t.label}` }))} onChange={setTask} />
          <Select label={en ? "Image" : "Imagen"} value={String(img)} options={names.map((n, i) => ({ value: String(i), label: n }))} onChange={(s) => setImg(Number(s))} />
          <Button onClick={() => setPair((p) => p + 1)}>{en ? 'Another pair' : 'Otro par'}</Button>
          {task === 'jig' && <Toggle label={en ? "Gaps between tiles" : "Huecos entre teselas"} checked={gap} onChange={setGap} />}
          {task === 'mask' && <Slider label={en ? "Masked fraction" : "Fracción tapada"} value={ratio} min={0.1} max={0.9} step={0.05} onChange={setRatio} format={(t) => `${Math.round(100 * t)} %`} />}
          {task === 'den' && <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0.1} max={1} step={0.05} onChange={setSigma} />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Tasks answered" : "Tareas contestadas"} value={`${answered} ${en ? 'of' : 'de'} 5`} />
          {chance && <Readout label={en ? "Chance accuracy" : "Exactitud del azar"} value={chance} />}
          {task === 'mask' && <Readout label={en ? "Squared error of predicting black" : "Error cuadrático de predecir negro"} value={num(v.mse0, 3)} />}
          {task === 'mask' && <Readout label={en ? "Pixels to reconstruct" : "Píxeles a reconstruir"} value={String(v.m * 16)} />}
          {task === 'den' && <Readout label={en ? "Error from copying the input" : "Error de copiar la entrada"} value={num(v.copyMse, 3)} />}
          {task === 'den' && <Readout label={en ? "Noise variance (σ squared)" : "Varianza del ruido (σ al cuadrado)"} value={num(sigma * sigma, 3)} />}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, color: 'var(--ink-2)', margin: '0 0 8px 2px', lineHeight: 1.45 }}>
          <RichText text={en ? descriptionEn[task] : description[task]} />
        </div>
        {body}
        <div style={{ marginTop: 12, border: '1px solid var(--viz-grid)', borderRadius: 8, padding: '10px 12px', background: 'var(--viz-surface)' }}>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 600, color: 'var(--ink-1)', marginBottom: 6 }}>
            <RichText text={`${en ? 'Predict.' : 'Predice.'} ${q.question}`} />
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            {q.options.map((o, i) => {
              const chosen = got === i;
              const right = got !== undefined && i === q.answer;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={got !== undefined}
                  onClick={() => setAnswers((a) => ({ ...a, [task]: i }))}
                  style={{
                    textAlign: 'left',
                    font: 'inherit',
                    fontFamily: 'var(--font-sans)',
                    fontSize: 12.5,
                    lineHeight: 1.4,
                    padding: '6px 10px',
                    borderRadius: 6,
                    cursor: got === undefined ? 'pointer' : 'default',
                    color: 'var(--ink-1)',
                    background: right ? 'color-mix(in oklab, var(--viz-3) 18%, var(--viz-surface))' : chosen ? 'color-mix(in oklab, var(--viz-8) 16%, var(--viz-surface))' : 'var(--viz-surface)',
                    border: `1px solid ${right ? 'var(--viz-3)' : chosen ? 'var(--viz-8)' : 'var(--viz-grid)'}`,
                  }}
                >
                  <RichText text={o} />
                  {got !== undefined && (chosen || right) && (
                    <div style={{ marginTop: 4, color: 'var(--ink-2)' }}>
                      <RichText text={q.notes[i]} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {got !== undefined && (
            <Callout tone={got === q.answer ? 'good' : 'warn'}>
              <RichText text={q.why} />
            </Callout>
          )}
        </div>
      </div>
    </Widget>
  );
}
