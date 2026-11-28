import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Player, useStepper, useThemeTokens } from '@/widgets/kit';
import { svd, layer, tails, pattern, paintGray, paintDiverging, cssToRgb, nf, pct, useMounted, useElementWidth, type Pattern, type Svd } from './lib';

/*
  Capa a capa.
  Pregunta: ¿qué aporta cada término σᵢuᵢvᵢᵀ de la SVD de una imagen?
  La imagen se construye sumando capas de rango uno: A_k = A_{k−1} + σ_k u_k v_kᵀ. Cada capa es el producto de un perfil
  vertical uₖ (columna) por uno horizontal vₖᵀ (fila), y se dibujan ambos junto a ella. Las primeras capas llevan la
  estructura global (brillo medio, cielo frente a suelo, grandes bloques); las últimas, textura fina y ruido.
  Las miniaturas comparan las capas 1 a 8 con las 41 a 48.
*/

const N = 128;
const TOTAL = 48;
const ENGLISH_IMAGES: { value: Pattern; label: string }[] = [
  { value: 'scene', label: 'Landscape' },
  { value: 'disk', label: 'Disk' },
  { value: 'diag', label: 'Diagonal stripes' },
];

const IMAGES: { value: Pattern; label: string }[] = [
  { value: 'scene', label: 'Paisaje' },
  { value: 'disk', label: 'Disco' },
  { value: 'diag', label: 'Rayas diagonales' },
];

/** Interactivo de m02-l17: la imagen como suma de capas de rango uno, animada. */
export default function LayerByLayer({ locale = 'es' }: { locale?: Locale }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 600 }} aria-busy="true" />;
}

type Cols = { neg: [number, number, number]; mid: [number, number, number]; pos: [number, number, number] };

function maxAbs(a: Float64Array) {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]));
  return m;
}

function Canvas({ data, w, h, mode, cols, style, label }: { data: Float64Array; w: number; h: number; mode: 'gray' | 'div'; cols: Cols; style?: React.CSSProperties; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (mode === 'gray') paintGray(ref.current, data, w, h);
    else paintDiverging(ref.current, data, w, h, maxAbs(data), cols);
  }, [data, w, h, mode, cols]);
  return <canvas ref={ref} role="img" aria-label={label} style={{ display: 'block', ...style }} />;
}

function Inner({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [img, setImg] = useState<Pattern>('scene');
  const stepper = useStepper(TOTAL, { interval: 700 });
  const k = stepper.step + 1;
  const g = useMemo(() => pattern(img, N), [img]);
  const d: Svd = useMemo(() => svd(g.data, N, N), [g]);
  const tail = useMemo(() => tails(d.s), [d]);
  // sumas acumuladas A_0..A_TOTAL (se calculan una vez por imagen)
  const partial = useMemo(() => {
    const out: Float64Array[] = [new Float64Array(N * N)];
    for (let r = 0; r < TOTAL; r++) {
      const prev = out[r];
      const next = prev.slice();
      const L = d.s[r] > 1e-10 * d.s[0] ? layer(d, r) : new Float64Array(N * N);
      for (let i = 0; i < next.length; i++) next[i] += L[i];
      out.push(next);
    }
    return out;
  }, [d]);
  // las capas con σ ≈ 0 (rango numérico superado) se anulan: dibujarlas mostraría solo redondeo
  const layers = useMemo(() => Array.from({ length: TOTAL }, (_, r) => (d.s[r] > 1e-10 * d.s[0] ? layer(d, r) : new Float64Array(N * N))), [d]);
  const nrank = useMemo(() => d.s.filter((x) => x > 1e-10 * d.s[0]).length, [d]);

  const tok = useThemeTokens();
  const cols: Cols = useMemo(() => ({ neg: cssToRgb(tok.divNeg), mid: cssToRgb(tok.divMid), pos: cssToRgb(tok.divPos) }), [tok.divNeg, tok.divMid, tok.divPos]);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 520;
  const strip = narrow ? 7 : 10;

  const total = tail[0];
  const share = (d.s[k - 1] * d.s[k - 1]) / total;
  const energy = 1 - tail[k] / total;
  const relF = Math.sqrt(tail[k] / total);

  const thumbs = (from: number) => (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(8, minmax(0, 1fr))`, gap: narrow ? 4 : 6 }}>
      {Array.from({ length: 8 }, (_, j) => from + j).map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => {
            stepper.setPlaying(false);
            stepper.setStep(r);
          }}
          aria-label={(en ? `Go to layer ${r + 1}` : `Ir a la capa ${r + 1}`)}
          aria-pressed={r === k - 1}
          style={{
            padding: 2,
            borderRadius: 5,
            border: `1.5px solid ${r === k - 1 ? 'var(--accent)' : 'var(--line)'}`,
            background: r === k - 1 ? 'var(--accent-soft)' : 'var(--surface)',
            cursor: 'pointer',
            minWidth: 0,
          }}
        >
          <Canvas data={layers[r]} w={N} h={N} mode="div" cols={cols} style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: 3 }} label={(en ? `Layer ${r + 1}` : `Capa ${r + 1}`)} />
          <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', marginTop: 2 }}>{r + 1}</span>
        </button>
      ))}
    </div>
  );

  const uCol = d.U[k - 1];
  const vRow = d.V[k - 1];
  const op = (s: string) => (
    <div style={{ alignSelf: 'center', fontSize: narrow ? '1.05rem' : '1.35rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', padding: '0 2px', paddingBottom: 22 }}>{s}</div>
  );
  const cap = (t: string) => (
    <div style={{ fontSize: '0.76rem', color: 'var(--ink-2)', textAlign: 'center', marginTop: 6, lineHeight: 1.3 }}>
      <RichText text={t} />
    </div>
  );

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Press play or advance one step at a time. Select a thumbnail to jump to that layer." : "Pulsa reproducir o avanza paso a paso. Pulsa una miniatura para saltar a esa capa."}
      onReset={() => {
        stepper.reset();
        setImg('scene');
      }}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => (en ? `layer ${s + 1} of ${TOTAL}` : `capa ${s + 1} de ${TOTAL}`)} />
          <Segmented label={en ? "Image" : "Imagen"} value={img} options={en ? ENGLISH_IMAGES : IMAGES} onChange={(v) => setImg(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\sigma_k$ of the layer added" : "$\\sigma_k$ de la capa añadida"} value={nf(d.s[k - 1], 3)} emphasis />
          <Readout label={en ? "energy of this layer $\\sigma_k^2 / \\sum_i \\sigma_i^2$" : "energía de esta capa $\\sigma_k^2 / \\sum_i \\sigma_i^2$"} value={pct(share)} />
          <Readout label={en ? "cumulative energy in $\\mat{A}_k$" : "energía acumulada en $\\mat{A}_k$"} value={pct(energy)} />
          <Readout label={en ? "relative error $\\norm{\\mat{A} - \\mat{A}_k}_F / \\norm{\\mat{A}}_F$" : "error relativo $\\norm{\\mat{A} - \\mat{A}_k}_F / \\norm{\\mat{A}}_F$"} value={pct(relF)} emphasis />
          <Callout tone="info">
            <RichText
              text={
                k > nrank
                  ? (en ? `This image has numerical rank ${nrank}. From layer ${nrank + 1} onwards, the $\\sigma_k$ are zero up to rounding, so $\\mat{A}_k = \\mat{A}$.` : `Esta imagen tiene rango numérico ${nrank}: desde la capa ${nrank + 1} los $\\sigma_k$ son cero (salvo redondeo) y $\\mat{A}_k = \\mat{A}$.`)
                  : k === 1
                  ? 'La primera capa no cambia de signo: como la imagen no tiene entradas negativas, $\\vb{u}_1$ y $\\vb{v}_1$ se pueden tomar con todas sus entradas positivas, y recogen el brillo medio de filas y columnas.'
                  : k <= 8
                    ? (en ? `The first layers add coarse structure${img === "scene" ? " such as the horizon, house and sun" : ""}. Each one multiplies a vertical by a horizontal profile, so they draw axis-aligned bands and crossings.` : `Las primeras capas añaden estructura a gran escala${img === 'scene' ? ': horizonte, casa, sol' : ''}. Cada una es un perfil vertical por uno horizontal, por eso todo lo que dibujan son bandas y cruces alineadas con los ejes.`)
                    : (en ? "The later layers oscillate rapidly and have little weight, capturing fine texture and noise. Compare the two thumbnail rows." : 'Las capas tardías oscilan rápido y apenas pesan: son textura fina y ruido. Compara las dos filas de miniaturas.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1.08fr) auto minmax(0, 1fr)', alignItems: 'end', gap: narrow ? 4 : 8, maxWidth: 680, margin: '0 auto' }}>
          <div style={{ minWidth: 0 }}>
            <Canvas data={partial[k - 1]} w={N} h={N} mode="gray" cols={cols} style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: 5, border: '1px solid var(--line)' }} label={(en ? `Sum of the first ${k - 1} layers` : `Suma de las ${k - 1} primeras capas`)} />
            {cap(k === 1 ? '$\\mat{A}_0 = \\mat{0}$' : `$\\mat{A}_{${k - 1}}$`)}
          </div>
          {op('+')}
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'grid', gridTemplateColumns: `${strip}px minmax(0, 1fr)`, gridTemplateRows: `${strip}px auto`, gap: 3 }}>
              <div />
              <Canvas data={vRow} w={N} h={1} mode="div" cols={cols} style={{ width: '100%', height: strip, borderRadius: 2 }} label={(en ? `Horizontal profile v${k}` : `Perfil horizontal v${k}`)} />
              <div style={{ position: 'relative', minHeight: 0 }}>
                <Canvas data={uCol} w={1} h={N} mode="div" cols={cols} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 2 }} label={(en ? `Vertical profile u${k}` : `Perfil vertical u${k}`)} />
              </div>
              <Canvas data={layers[k - 1]} w={N} h={N} mode="div" cols={cols} style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: 5, border: '1px solid var(--line)' }} label={(en ? `Layer ${k}` : `Capa ${k}`)} />
            </div>
            {cap(`$\\sigma_{${k}}\\vb{u}_{${k}}\\vb{v}_{${k}}\\T$`)}
          </div>
          {op('=')}
          <div style={{ minWidth: 0 }}>
            <Canvas data={partial[k]} w={N} h={N} mode="gray" cols={cols} style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: 5, border: '1px solid var(--line)' }} label={(en ? `Sum of the first ${k} layers` : `Suma de las ${k} primeras capas`)} />
            {cap(`$\\mat{A}_{${k}}$`)}
          </div>
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--ink-3)', textAlign: 'center', margin: '8px 0 14px', fontFamily: 'var(--font-sans)' }}>
          Cada capa y cada perfil se dibujan con su propia escala: rojo positivo, azul negativo.
        </div>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0 0 6px', fontFamily: 'var(--font-sans)' }}>{en ? 'Layers 1–8: coarse structure' : 'Capas 1 a 8: estructura global'}</div>
        {thumbs(0)}
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '12px 0 6px', fontFamily: 'var(--font-sans)' }}>
          {nrank <= 40 ? (en ? `Layers 41–48: zero (this image has numerical rank ${nrank})` : `Capas 41 a 48: nulas (esta imagen tiene rango numérico ${nrank})`) : (en ? "Layers 41–48: texture and noise" : 'Capas 41 a 48: textura y ruido')}
        </div>
        {thumbs(40)}
      </div>
    </Widget>
  );
}
