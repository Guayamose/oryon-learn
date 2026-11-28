import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Segmented, Select, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, TXT, SvgText, p2, rng, decodeHexImage } from './lib';
import { GALLERY_HEX, GALLERY_NAMES } from './galleryData';
import { AUG_GRID, AUG_DATA } from './augData';

/*
  Interactivo «¿Cuánto se mueve la representación?» de m12-l20.
  Pregunta: ¿ante qué aumentos es invariante cada representación, y de dónde viene esa invariancia?
  Datos (augData.ts, generados por el código del laboratorio): el desplazamiento relativo delta = ||z(T x) - z(x)|| / (distancia media de z(x) a las
  representaciones de 1000 imágenes distintas) para cinco representaciones: píxeles, PCA de 128, un codificador aleatorio, el codificador entrenado a
  predecir la rotación y el mismo entrenado con traslaciones y ruido aplicados a la entrada. delta = 1 significa que el aumento ha movido la
  representación tanto como la separa de una imagen cualquiera. Barras: la imagen elegida; curvas: media sobre 300 imágenes del test. La imagen
  aumentada que ves se calcula aquí con la misma transformación (el ruido, con otra realización: el delta es la media de 8).
*/

type Kind = 'trans' | 'noise' | 'rot';
const KIND_OPTS: { value: Kind; label: string }[] = [
  { value: 'trans', label: 'Traslación' },
  { value: 'noise', label: 'Ruido' },
  { value: 'rot', label: 'Rotación' },
];
const ENCS = ['pix', 'pca', 'rand', 'rot', 'aug'] as const;
type Enc = (typeof ENCS)[number];
const ENC_LABEL: Record<Enc, string> = { pix: 'Píxeles', pca: 'PCA (128)', rand: 'Aleatorio', rot: 'Rotación', aug: 'Rotación + aumentos' };
const ENC_COLOR: Record<Enc, string> = { pix: 'var(--ink-2)', pca: 'var(--viz-1)', rand: 'var(--viz-7)', rot: 'var(--viz-8)', aug: 'var(--viz-3)' };
const UNIT: Record<Kind, (v: number) => string> = {
  trans: (v) => `${v} px`,
  noise: (v) => `σ = ${v}`,
  rot: (v) => `${v}°`,
};
const N = 28;

function augment(x: Float32Array, kind: Kind, val: number): Float32Array {
  const out = new Float32Array(N * N);
  if (kind === 'trans') {
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) out[i * N + j] = j - val >= 0 ? x[i * N + j - val] : 0;
  } else if (kind === 'noise') {
    const g = rng(11);
    for (let i = 0; i < out.length; i++) out[i] = Math.min(1, Math.max(0, x[i] + val * g.normal()));
  } else {
    const a = (val * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const xn = (j + 0.5) / 14 - 1;
        const yn = (i + 0.5) / 14 - 1;
        const px = (((c * xn - s * yn) + 1) * N - 1) / 2;
        const py = (((s * xn + c * yn) + 1) * N - 1) / 2;
        const j0 = Math.floor(px);
        const i0 = Math.floor(py);
        const fx = px - j0;
        const fy = py - i0;
        const at = (ii: number, jj: number) => (ii >= 0 && ii < N && jj >= 0 && jj < N ? x[ii * N + jj] : 0);
        out[i * N + j] = (1 - fy) * ((1 - fx) * at(i0, j0) + fx * at(i0, j0 + 1)) + fy * ((1 - fx) * at(i0 + 1, j0) + fx * at(i0 + 1, j0 + 1));
      }
    }
  }
  return out;
}

function Pic({ v, px, en = false }: { v: Float32Array; px: number; en?: boolean }) {
  const rects: ReactNode[] = [];
  for (let i = 0; i < v.length; i++) {
    if (v[i] > 0.015) {
      const g = Math.round(255 * Math.min(1, Math.max(0, v[i])));
      rects.push(<rect key={i} x={i % N} y={Math.floor(i / N)} width={1.02} height={1.02} fill={`rgb(${g},${g},${g})`} />);
    }
  }
  return (
    <svg viewBox={`0 0 ${N} ${N}`} width={p2(N * px)} height={p2(N * px)} style={{ display: 'block', background: '#000', border: '1px solid var(--viz-grid)' }} role="img" aria-label={en ? '28 by 28 pixel image' : 'Imagen de 28 por 28 píxeles'} shapeRendering="crispEdges">
      {rects}
    </svg>
  );
}

export default function AugmentationInvariance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names = en ? ['T-shirt', 'Trouser', 'Pullover', 'Dress', 'Coat', 'Sandal', 'Shirt', 'Sneaker', 'Bag', 'Ankle boot'] : GALLERY_NAMES;
  const encLabels: Record<Enc, string> = en ? {pix:'Pixels', pca:'PCA (128)', rand:'Random', rot:'Rotation', aug:'Rotation + augmentation'} : ENC_LABEL;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [kind, setKind] = useState<Kind>('trans');
  const [vi, setVi] = useState(3);
  const [img, setImg] = useState(0);
  const grid = AUG_GRID[kind];
  const val = grid[Math.min(vi, grid.length - 1)];
  const idx = Math.min(vi, grid.length - 1);
  const x = useMemo(() => decodeHexImage(GALLERY_HEX[img]), [img]);
  const aug = useMemo(() => augment(x, kind, val), [x, kind, val]);

  const W = Math.max(260, w);
  const twoCols = !narrow && W > 520;
  const px = narrow ? 3 : 3.4;
  const colW = twoCols ? Math.floor((W - 14) / 2) : W;

  // barras: delta de la imagen elegida
  const rows = ENCS.map((e) => ({ e, d: AUG_DATA[kind][e].ex[img][idx], mean: AUG_DATA[kind][e].mean[idx] }));
  const maxD = Math.max(1.2, ...rows.map((r) => r.d), ...ENCS.flatMap((e) => AUG_DATA[kind][e].mean));
  const bm = { l: 120, r: 40, t: 6, b: 22 };
  const bh = ENCS.length * 30 + bm.t + bm.b;
  const bx = (v: number) => p2(bm.l + (v / maxD) * (colW - bm.l - bm.r));

  // curvas: delta medio frente a la intensidad
  const ch = 230;
  const cm = { l: 36, r: 10, t: 8, b: 26 };
  const gx = (t: number) => p2(cm.l + ((t - grid[0]) / (grid[grid.length - 1] - grid[0])) * (colW - cm.l - cm.r));
  const gy = (v: number) => p2(ch - cm.b - (v / maxD) * (ch - cm.t - cm.b));

  const note: Record<Kind, string> = {
    trans: 'Medias de 300 imágenes. Con 3 píxeles, los píxeles y PCA se mueven 0.73 y 0.68 de la distancia típica a otra imagen; el codificador de rotación, 0.51; el entrenado con traslaciones en la entrada, 0.42. El aumento acerca la representación a la invariancia, no la alcanza. Y la invariancia sola no mide calidad: el aleatorio también se mueve poco (0.45) y tiene el peor k-NN de los cinco.',
    noise: 'Con $\\sigma = 0.2$ (el ruido del aumento), PCA se mueve 0.21 (el ruido isótropo reparte su energía entre las 784 direcciones y PCA solo conserva 128), los píxeles 0.50, el codificador entrenado con ruido 0.49 y el entrenado sin él 1.01: entrenado con imágenes limpias, amplifica el ruido. El aumento reduce el desplazamiento a la mitad, pero no deja al codificador más estable que los propios píxeles.',
    rot: 'A 90°, los píxeles se mueven 0.99, PCA 0.96 y los dos codificadores de rotación 1.05 y 1.03: girar mueve la representación tanto como cambiar de imagen. Debe ser así, porque su etiqueta es el giro: con el resultado de la lección, un codificador invariante a giros no podría ir por encima del azar en la tarea.',
  };

  const noteEn: Record<Kind, string> = {
  "trans": "Means over 300 images. At 3 pixels, pixels and PCA move 0.73 and 0.68 of the typical distance to another image; the rotation encoder, 0.51; the one trained with input translations, 0.42. Augmentation moves the representation closer to invariance, but does not reach it. Invariance alone does not measure quality: the random encoder also moves little (0.45) and has the worst k-NN of the five.",
  "noise": "At σ = 0.2 (the augmentation noise), PCA moves 0.21 (isotropic noise spreads its energy over 784 directions and PCA retains only 128), pixels 0.50, the encoder trained with noise 0.49 and the encoder trained without it 1.01: trained on clean images, it amplifies noise. Augmentation halves displacement, but does not make the encoder more stable than pixels themselves.",
  "rot": "At 90°, pixels move 0.99, PCA 0.96 and the two rotation encoders 1.05 and 1.03: rotation moves the representation as much as changing the image. It must do so because the label is the rotation: as shown in the lesson, an encoder invariant to rotations could not exceed chance on the task."
};

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setKind('trans');
        setVi(3);
        setImg(0);
      }}
      hint={en ? "Change the augmentation and intensity. Bars show the selected image; curves show the mean of 300 images. A value of 1 is equivalent to replacing the image with another." : "Cambia de aumento y de intensidad. Las barras son la imagen elegida; las curvas, la media de 300 imágenes. Un valor de 1 equivale a cambiar la imagen por otra cualquiera."}
      controls={
        <>
          <Segmented label={en ? "Augmentation" : "Aumento"} value={kind} options={en ? KIND_OPTS.map(o => ({ ...o, label: ({trans:'Translation',noise:'Noise',rot:'Rotation'} as Record<Kind,string>)[o.value] })) : KIND_OPTS} onChange={(k) => { setKind(k); setVi(Math.min(vi, AUG_GRID[k].length - 1)); }} />
          <Slider label={en ? "Intensity" : "Intensidad"} value={idx} min={0} max={grid.length - 1} step={1} onChange={(v) => setVi(Math.round(v))} format={(v) => UNIT[kind](grid[Math.round(v)])} />
          <Select label={en ? "Image" : "Imagen"} value={String(img)} options={names.map((n, i) => ({ value: String(i), label: n }))} onChange={(s) => setImg(Number(s))} />
        </>
      }
      readouts={
        <>
          {rows.map((r) => (
            <Readout key={r.e} label={`${en ? 'Displacement' : 'Desplazamiento'} ${encLabels[r.e]}`} value={num(r.d, 2)} color={ENC_COLOR[r.e]} />
          ))}
          <Callout tone="info">
            <RichText text={en ? noteEn[kind] : note[kind]} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 8 }}>
          <div>
            <div style={{ ...panelTitle, fontSize: '0.72rem', margin: '0 0 0.2rem 0' }}>Original</div>
            <Pic v={x} px={px} en={en} />
          </div>
          <div>
            <div style={{ ...panelTitle, fontSize: '0.72rem', margin: '0 0 0.2rem 0' }}>{`${en ? 'Augmented' : 'Aumentada'} (${UNIT[kind](val)})`}</div>
            <Pic v={aug} px={px} en={en} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: twoCols ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 14 }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>{`${en ? 'Relative representation displacement' : 'Desplazamiento relativo de la representación'} (${names[img]})`}</div>
            <svg viewBox={`0 0 ${colW} ${bh}`} width={colW} height={bh} role="img" aria-label={en ? "Relative displacement of each representation" : "Desplazamiento relativo de cada representación"} style={{ display: 'block', maxWidth: '100%' }}>
              <line x1={bx(1)} x2={bx(1)} y1={bm.t} y2={bh - bm.b} stroke="var(--ink-3)" strokeDasharray="4 3" />
              <text x={bx(1)} y={bh - 8} textAnchor="middle" style={{ ...TXT, fontSize: 10, fill: 'var(--ink-3)' }}>
                {en ? '1 = another image' : '1 = otra imagen'}
              </text>
              {rows.map((r, i) => (
                <g key={r.e}>
                  <text x={bm.l - 8} y={bm.t + i * 30 + 18} textAnchor="end" style={TXT}>
                    {encLabels[r.e]}
                  </text>
                  <rect x={bm.l} y={bm.t + i * 30 + 5} width={Math.max(1, bx(r.d) - bm.l)} height={18} fill={ENC_COLOR[r.e]} opacity={0.85} rx={2} />
                  <SvgText x={bx(r.d) + 5} y={bm.t + i * 30 + 19} size={10.5}>
                    {num(r.d, 2)}
                  </SvgText>
                </g>
              ))}
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>{en ? 'Mean over 300 images versus intensity' : 'Media de 300 imágenes frente a la intensidad'}</div>
            <svg viewBox={`0 0 ${colW} ${ch}`} width={colW} height={ch} role="img" aria-label={en ? "Mean displacement versus augmentation intensity" : "Desplazamiento medio frente a la intensidad del aumento"} style={{ display: 'block', maxWidth: '100%' }}>
              {[0, 0.5, 1, 1.5].filter((t) => t <= maxD).map((t) => (
                <g key={t}>
                  <line x1={cm.l} x2={colW - cm.r} y1={gy(t)} y2={gy(t)} stroke={t === 1 ? 'var(--ink-3)' : 'var(--viz-grid)'} strokeDasharray={t === 1 ? '4 3' : undefined} />
                  <text x={cm.l - 4} y={gy(t) + 4} textAnchor="end" style={TXT}>
                    {num(t, 1)}
                  </text>
                </g>
              ))}
              {grid.map((t, i) => (
                <text key={i} x={gx(t)} y={ch - cm.b + 14} textAnchor="middle" style={{ ...TXT, fontSize: 9.5 }}>
                  {t}
                </text>
              ))}
              {ENCS.map((e) => (
                <path key={e} d={AUG_DATA[kind][e].mean.map((v, i) => `${i ? 'L' : 'M'}${gx(grid[i])},${gy(v)}`).join('')} fill="none" stroke={ENC_COLOR[e]} strokeWidth={2} />
              ))}
              <line x1={gx(val)} x2={gx(val)} y1={cm.t} y2={ch - cm.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
              {ENCS.map((e) => (
                <circle key={e} cx={gx(val)} cy={gy(AUG_DATA[kind][e].mean[idx])} r={4} fill={ENC_COLOR[e]} stroke="var(--viz-surface)" strokeWidth={1.5} />
              ))}
            </svg>
          </div>
        </div>
        <Legend items={ENCS.map((e) => ({ label: encLabels[e], color: ENC_COLOR[e], kind: 'line' as const }))} />
      </div>
    </Widget>
  );
}
