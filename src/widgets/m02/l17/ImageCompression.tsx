import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Select, Button, Toggle, Readout, Callout, RichText, Legend, useThemeTokens } from '@/widgets/kit';
import {
  svd,
  reconstruct,
  tails,
  pattern,
  loadUserImage,
  paintGray,
  paintDiverging,
  cssToRgb,
  numericalRank,
  nf,
  pct,
  pow10Label,
  r2,
  useMounted,
  useElementWidth,
  type Gray,
  type Pattern,
  type Svd,
} from './lib';

/*
  Compresión de imágenes con SVD truncada.
  Pregunta: ¿cuánta información hay de verdad en una imagen, y qué se pierde exactamente al quedarse con k capas?
  El lector elige una imagen (o sube la suya) y mueve k. Ve la aproximación A_k, el error A − A_k con escala fija,
  el espectro en escala logarítmica con la parte descartada sombreada y las lecturas: el error relativo en Frobenius
  coincide con la raíz de la cola de σᵢ², el error espectral es σ_{k+1}, y el coste de guardar A_k es k(m + n + 1).
  Las texturas enseñan que el rango depende de la alineación con los ejes: rayas horizontales (rango 1),
  cuadros (rango 2), onda diagonal suave (rango 3), rayas diagonales duras (rango alto), ruido (espectro plano).
*/

const ENGLISH_OPTIONS: { value: Pattern | 'user'; label: string }[] = [
  { value: 'scene', label: 'Landscape' },
  { value: 'hstripes', label: 'Horizontal stripes' },
  { value: 'plaid', label: 'Checkerboard' },
  { value: 'wave', label: 'Smooth diagonal wave' },
  { value: 'diag', label: 'Diagonal stripes' },
  { value: 'disk', label: 'Disk' },
  { value: 'noise', label: 'Noise' },
  { value: 'user', label: 'Your image' },
];

const OPTIONS: { value: Pattern | 'user'; label: string }[] = [
  { value: 'scene', label: 'Paisaje' },
  { value: 'hstripes', label: 'Rayas horizontales' },
  { value: 'plaid', label: 'Cuadros' },
  { value: 'wave', label: 'Onda diagonal suave' },
  { value: 'diag', label: 'Rayas diagonales' },
  { value: 'disk', label: 'Disco' },
  { value: 'noise', label: 'Ruido' },
  { value: 'user', label: 'Tu imagen' },
];

const DEFAULT_K = 10;
const ERR_SCALE = 0.25;

/** Interactivo de m02-l17: compresión de una imagen en escala de grises con la SVD truncada. */
export default function ImageCompression({ locale = 'es' }: { locale?: Locale }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 620 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [choice, setChoice] = useState<Pattern | 'user'>('scene');
  const [userImg, setUserImg] = useState<Gray | null>(null);
  const [k, setK] = useState(DEFAULT_K);
  const [showErr, setShowErr] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const img: Gray = useMemo(() => (choice === 'user' && userImg ? userImg : pattern(choice === 'user' ? 'scene' : choice, 128)), [choice, userImg]);
  const d: Svd = useMemo(() => svd(img.data, img.h, img.w), [img]);
  const p = d.s.length;
  const kk = Math.min(k, p);
  const tail = useMemo(() => tails(d.s), [d]);
  const Ak = useMemo(() => reconstruct(d, kk), [d, kk]);
  const E = useMemo(() => {
    const e = new Float64Array(Ak.length);
    for (let i = 0; i < e.length; i++) e[i] = img.data[i] - Ak[i];
    return e;
  }, [Ak, img]);

  const m = img.h;
  const n = img.w;
  const total = tail[0];
  const relF = Math.sqrt(tail[kk] / total);
  const rel2 = kk < p ? d.s[kk] / d.s[0] : 0;
  const energy = 1 - tail[kk] / total;
  const stored = kk * (m + n + 1);
  const ratio = stored / (m * n);
  const tol = Math.max(m, n) * 2.220446049250313e-16 * d.s[0];
  const nrank = numericalRank(d.s, tol);
  let maxAbs = 0;
  for (let i = 0; i < E.length; i++) maxAbs = Math.max(maxAbs, Math.abs(E[i]));

  // pintado
  const tok = useThemeTokens();
  const cols = useMemo(() => ({ neg: cssToRgb(tok.divNeg), mid: cssToRgb(tok.divMid), pos: cssToRgb(tok.divPos) }), [tok.divNeg, tok.divMid, tok.divPos]);
  const cA = useRef<HTMLCanvasElement>(null);
  const cK = useRef<HTMLCanvasElement>(null);
  const cE = useRef<HTMLCanvasElement>(null);
  useEffect(() => paintGray(cA.current, img.data, n, m), [img, n, m]);
  useEffect(() => paintGray(cK.current, Ak, n, m), [Ak, n, m]);
  useEffect(() => {
    if (showErr) paintDiverging(cE.current, E, n, m, ERR_SCALE, cols);
  }, [E, n, m, cols, showErr]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const g = await loadUserImage(f, 128);
      setUserImg(g);
      setChoice('user');
      setK(DEFAULT_K);
      setMsg(null);
    } catch {
      setMsg((en ? "Could not read that file as an image." : 'No se ha podido leer ese fichero como imagen.'));
    }
  };

  const reset = () => {
    setChoice('scene');
    setK(DEFAULT_K);
    setShowErr(true);
  };

  const aspect = `${n} / ${m}`;
  const panel = (ref: React.RefObject<HTMLCanvasElement | null>, title: string, label: string) => (
    <div style={{ margin: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        style={{ width: '100%', aspectRatio: aspect, display: 'block', borderRadius: 6, border: '1px solid var(--line)', imageRendering: 'auto', background: 'var(--surface-2)' }}
      />
      <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', textAlign: 'center', lineHeight: 1.3 }}>
        <RichText text={title} />
      </div>
    </div>
  );

  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (kk >= nrank) note = { tone: 'good', text: (en ? `With $k = ${kk} \\ge$ the numerical rank (${nrank}), the reconstruction is exact up to rounding.` : `Con $k = ${kk} \\ge$ rango numérico (${nrank}) la reconstrucción es exacta hasta el redondeo: no queda nada por capturar.`) };
  else if (choice === 'noise') note = { tone: 'warn', text: (en ? "Noise has no structure. After $\\sigma_1$, which captures average brightness, the spectrum falls slowly without steps, and each layer adds a similar share of the energy. It is hard to compress." : 'El ruido no tiene estructura: tras $\\sigma_1$ (el brillo medio) el espectro cae despacio y sin escalones, y cada capa aporta una fracción parecida de la energía. No se comprime.') };
  else if (ratio >= 1) note = { tone: 'warn', text: (en ? "At this $k$, storing the factors takes more space than storing the image because $k(m + n + 1) \\ge mn$." : 'Con este $k$ guardar los factores ocupa más que la imagen: $k(m + n + 1) \\ge mn$.') };
  else note = { tone: 'info', text: (en ? "The relative error is exactly $\\sqrt{\\sum_{i>k}\\sigma_i^2 / \\sum_i \\sigma_i^2}$. The shaded portion of the spectrum is what you lose." : 'El error relativo es exactamente $\\sqrt{\\sum_{i>k}\\sigma_i^2 / \\sum_i \\sigma_i^2}$: la zona sombreada del espectro es lo que se pierde.') };

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Select an image and vary $k$. Try the textures. Their ranks depend on how they align with the axes." : "Elige una imagen y mueve $k$. Prueba las texturas: su rango depende de cómo se alinean con los ejes."}
      onReset={reset}
      controls={
        <>
          <Select label={en ? "Image" : "Imagen"} value={choice} options={en ? ENGLISH_OPTIONS : OPTIONS} onChange={(v) => (v === 'user' && !userImg ? fileRef.current?.click() : (setChoice(v), setK(DEFAULT_K)))} />
          <Slider label={en ? "Approximation rank $k$" : "Rango $k$ de la aproximación"} value={kk} min={1} max={p} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button onClick={() => fileRef.current?.click()}>{en ? 'Upload an image' : 'Subir una imagen'}</Button>
            <Toggle label={en ? "Show error" : "Mostrar el error"} checked={showErr} onChange={setShowErr} />
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => onFile(e.target.files?.[0])} aria-label={en ? "Upload your own image" : "Subir una imagen propia"} />
          </div>
          {msg && <Callout tone="warn">{msg}</Callout>}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "size $m \\times n$ and numerical rank" : "tamaño $m \\times n$ y rango numérico"} value={`${m} × ${n}, rango ${nrank}`} />
          <Readout label={en ? "stored numbers $k(m + n + 1) / mn$" : "números guardados $k(m + n + 1) / mn$"} value={pct(ratio)} emphasis />
          <Readout label={en ? "relative error $\\norm{\\mat{A} - \\mat{A}_k}_F / \\norm{\\mat{A}}_F$" : "error relativo $\\norm{\\mat{A} - \\mat{A}_k}_F / \\norm{\\mat{A}}_F$"} value={pct(relF)} emphasis />
          <Readout label={en ? "relative spectral error $\\sigma_{k+1} / \\sigma_1$" : "error espectral relativo $\\sigma_{k+1} / \\sigma_1$"} value={pct(rel2)} />
          <Readout label={en ? "captured energy" : "energía capturada"} value={pct(energy)} />
          <Readout label={en ? "largest error per pixel" : "mayor error en un píxel"} value={nf(maxAbs, 3)} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${showErr ? 3 : 2}, minmax(0, 1fr))`, gap: 10, maxWidth: showErr ? 640 : 440, margin: '0 auto' }}>
        {panel(cA, (en ? "Original $\\mat{A}$" : '$\\mat{A}$ original'), (en ? "Original image" : 'Imagen original'))}
        {panel(cK, (en ? `$\\mat{A}_{${kk}}$: ${kk} layer${kk === 1 ? "" : "s"}` : `$\\mat{A}_{${kk}}$: ${kk} capa${kk === 1 ? '' : 's'}`), (en ? `Rank-${kk} approximation` : `Aproximación de rango ${kk}`))}
        {showErr && panel(cE, (en ? "$\\mat{A} - \\mat{A}_k$ (red +, blue −, fixed scale ±0.25)" : '$\\mat{A} - \\mat{A}_k$ (rojo +, azul −, escala fija ±0.25)'), (en ? "Approximation error" : 'Error de la aproximación'))}
      </div>
      <Spectrum s={d.s} k={kk} locale={locale} />
    </Widget>
  );
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const sub = (n: number) =>
  String(n)
    .split('')
    .map((c) => SUB[Number(c)])
    .join('');

/** Espectro en escala logarítmica con los valores descartados sombreados. */
function Spectrum({ s, k, locale }: { s: Float64Array; k: number; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const p = s.length;
  const H = 190;
  const ml = 46;
  const mr = 12;
  const mt = 12;
  const mb = 34;
  const W = Math.max(260, width);
  const top = Math.log10(s[0]) + 0.15;
  const floorLog = Math.log10(s[0]) - 6;
  const minLog = Math.log10(Math.max(s[p - 1], 1e-300));
  const bottom = Math.max(floorLog, Math.floor(minLog - 0.3));
  const xs = (i: number) => ml + ((i - 1) / Math.max(1, p - 1)) * (W - ml - mr);
  const ys = (v: number) => mt + ((top - Math.max(bottom, Math.log10(Math.max(v, 1e-300)))) / (top - bottom)) * (H - mt - mb);
  const yTicks: number[] = [];
  for (let e = Math.ceil(bottom); e <= Math.floor(top); e++) yTicks.push(e);
  const step = p > 100 ? 20 : p > 40 ? 10 : 5;
  const xTicks = [1, ...Array.from({ length: Math.floor(p / step) }, (_, i) => (i + 1) * step).filter((t) => t <= p)];
  const pts = Array.from(s, (v, i) => [r2(xs(i + 1)), r2(ys(v))] as const);
  const keptPath = pts
    .slice(0, k)
    .map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`)
    .join(' ');
  const dropPts = pts.slice(Math.max(0, k - 1));
  const dropPath = dropPts.map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`).join(' ');
  const base = H - mb;
  const area = k < p ? `M${pts[k][0]},${base} ${pts.slice(k).map((q) => `L${q[0]},${q[1]}`).join(' ')} L${pts[p - 1][0]},${base} Z` : '';
  const xk = r2((xs(Math.min(k, p)) + xs(Math.min(k + 1, p))) / 2);
  return (
    <div ref={ref} style={{ marginTop: 14, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)' }}>
          <RichText text={en ? "Singular values $\\sigma_i$ (log scale)" : "Valores singulares $\\sigma_i$ (escala logarítmica)"} />
        </span>
        <Legend
          items={[
            { label: (en ? "retained" : 'conservados'), color: 'var(--viz-1)', kind: 'line' },
            { label: (en ? "discarded" : 'descartados'), color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={(en ? `Singular-value spectrum with the first ${k} retained` : `Espectro de valores singulares; se conservan los ${k} primeros`)}>
        {yTicks.map((e) => (
          <g key={e}>
            <line x1={ml} x2={W - mr} y1={r2(ys(10 ** e))} y2={r2(ys(10 ** e))} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={ml - 6} y={r2(ys(10 ** e)) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
              {pow10Label(e)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={r2(xs(t))} y={base + 16} textAnchor="middle" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {t}
          </text>
        ))}
        <line x1={ml} x2={W - mr} y1={base} y2={base} stroke="var(--viz-axis)" strokeWidth={1} />
        <text x={(ml + W - mr) / 2} y={H - 2} textAnchor="middle" fontSize={11} fill="var(--ink-2)" fontFamily="var(--font-sans)">
          {en ? 'index i' : 'índice i'}
        </text>
        {area && <path d={area} fill="var(--viz-8)" opacity={0.14} />}
        {k < p && <path d={dropPath} fill="none" stroke="var(--viz-8)" strokeWidth={1.5} opacity={0.8} />}
        <path d={keptPath} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
        {k <= 40 &&
          pts.slice(0, k).map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r={2.6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1} />)}
        {k < p && (
          <>
            <line x1={xk} x2={xk} y1={mt} y2={base} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="4 3" />
            <circle cx={pts[k][0]} cy={pts[k][1]} r={4.5} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={2} />
            <text
              x={xk + (xk > W * 0.7 ? -6 : 6)}
              y={mt + 12}
              textAnchor={xk > W * 0.7 ? 'end' : 'start'}
              fontSize={11.5}
              fill="var(--ink)"
              fontFamily="var(--font-sans)"
            >
              {`σ${sub(k + 1)} = ${s[k] < 1e-9 * s[0] ? '≈ 0' : nf(s[k], 3)} (error espectral)`}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
