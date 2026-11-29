import { useMemo, useState } from 'react';
import {
  Widget,
  Slider,
  Segmented,
  Readout,
  Callout,
  RichText,
  LineChart,
  num,
  useNarrow,
  useWidth,
} from '@/widgets/kit';
import { trainLayer, svdPolar, newtonSchulz, frob, scaleM, px, useMounted, type Mat } from './lib';

/*
  Interactivo 4 de m06-l26: qué espectro tiene el paso.
  Pregunta: a igual tamaño, ¿en cuántas direcciones se reparte el paso de cada optimizador?
  Una capa lineal W de 16 × 32 aprende a imitar a un maestro W* con entradas de covarianza diag(j^(−β)), entrenada con
  SGD por minilotes. En el paso t se toman el gradiente de minilote G_t (paso de SGD), la actualización de Adam
  m̂/√v̂ calculada sobre la misma secuencia de gradientes, y la de Muon: UVᵀ del momentum de Nesterov (exacta o con
  5 pasos de Newton-Schulz). Cada paso se normaliza a norma de Frobenius 1 y se comparan sus valores singulares.
*/

const D_OUT = 16;
const D_IN = 32;
const T = 200;
const KEYS = ['sgd', 'adam', 'muon'] as const;
type Key = (typeof KEYS)[number];
const COLORS: Record<Key, string> = { sgd: 'var(--viz-1)', adam: 'var(--viz-2)', muon: 'var(--viz-5)' };
const LABEL: Record<Key, string> = { sgd: 'SGD', adam: 'Adam', muon: 'Muon' };

function Heat({ M, title, color, locale = 'es' }: { M: Mat; title: string; color: string; locale?: 'es' | 'en' }) {
  const [ref, w] = useWidth<HTMLDivElement>(200, 90);
  const m = M.length;
  const n = M[0].length;
  const cell = w / n;
  const h = cell * m;
  const vmax = Math.max(1e-12, ...M.map((r) => Math.max(...r.map(Math.abs))));
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.75rem var(--font-sans)', color, margin: '0 0 0.15rem 0.1rem' }}>{title}</div>
      <svg width={w} height={px(h)} role="img" aria-label={`${locale === "en" ? "Heat map of the update from" : "Mapa de calor del paso de"} ${title}`} style={{ display: 'block', borderRadius: 4, border: '1px solid var(--viz-grid)' }}>
        {M.map((r, i) =>
          r.map((v, j) => {
            const t = Math.round((100 * Math.abs(v)) / vmax);
            return <rect key={`${i}-${j}`} x={px(j * cell)} y={px(i * cell)} width={px(cell + 0.3)} height={px(cell + 0.3)} fill={`color-mix(in srgb, ${v >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} ${t}%, var(--div-mid))`} />;
          }),
        )}
      </svg>
    </div>
  );
}

export default function UpdateSpectrum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [beta, setBeta] = useState(1);
  const [batch, setBatch] = useState<'8' | '64'>('8');
  const [t, setT] = useState(100);
  const [orth, setOrth] = useState<'svd' | 'ns'>('ns');
  const narrow = useNarrow();
  const mounted = useMounted();

  const hist = useMemo(() => (mounted ? trainLayer({ dOut: D_OUT, dIn: D_IN, beta, steps: T, lr: 0.05, batch: Number(batch) }) : null), [beta, batch, mounted]);

  const steps = useMemo(() => {
    if (!hist) return null;
    // Adam (β1 = 0.9, β2 = 0.95) y momentum de Nesterov (μ = 0.95) sobre la misma secuencia de gradientes
    let m = hist.G[0].map((r) => r.map(() => 0));
    let v = m.map((r) => r.slice());
    let buf = m.map((r) => r.slice());
    for (let s = 0; s <= t; s++) {
      const g = hist.G[s];
      m = m.map((r, i) => r.map((x, j) => 0.9 * x + 0.1 * g[i][j]));
      v = v.map((r, i) => r.map((x, j) => 0.95 * x + 0.05 * g[i][j] * g[i][j]));
      buf = buf.map((r, i) => r.map((x, j) => 0.95 * x + g[i][j]));
    }
    const k = t + 1;
    const c1 = 1 - 0.9 ** k;
    const c2 = 1 - 0.95 ** k;
    const adam = m.map((r, i) => r.map((x, j) => x / c1 / (Math.sqrt(v[i][j] / c2) + 1e-8)));
    const g = hist.G[t];
    const nest = g.map((r, i) => r.map((x, j) => x + 0.95 * buf[i][j]));
    const muon = orth === 'svd' ? svdPolar(nest).Q : newtonSchulz(nest, 5);
    const mats: Record<Key, Mat> = { sgd: g, adam, muon };
    const out = {} as Record<Key, { M: Mat; s: number[]; sr: number; top: number }>;
    for (const key of KEYS) {
      const M = scaleM(mats[key], 1 / (frob(mats[key]) + 1e-300));
      const s = svdPolar(M).s;
      const tot = s.reduce((a, x) => a + x * x, 0);
      out[key] = { M, s, sr: tot / (s[0] * s[0]), top: (s[0] * s[0]) / tot };
    }
    return out;
  }, [hist, t, orth]);

  const series = steps
    ? KEYS.map((key) => ({ name: LABEL[key], color: COLORS[key], points: steps[key].s.map((x, i) => [i + 1, x] as [number, number]).filter(([, x]) => x >= 1.2e-3) }))
    : [];

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setBeta(1);
        setBatch('8');
        setT(100);
        setOrth('ns');
      }}
      hint={en ? "Move the training step and input anisotropy. The three updates have the same Frobenius norm: what changes is how it is distributed." : "Mueve el paso de entrenamiento y la anisotropía de las entradas. Los tres pasos tienen la misma norma de Frobenius: lo que cambia es cómo se reparte."}
      controls={
        <>
          <Slider label={en ? "Training step $t$" : "Paso de entrenamiento $t$"} value={t} min={0} max={T} step={1} onChange={setT} format={(x) => String(x)} />
          <Slider label={en ? "Input anisotropy $\\beta$" : String.raw`Anisotropía de las entradas $\beta$`} value={beta} min={0} max={2.5} step={0.1} onChange={setBeta} format={(x) => num(x, 1)} />
          <Segmented label={en ? "Batch size $B$" : "Tamaño de lote $B$"} value={batch} options={[{ value: '8', label: '8' }, { value: '64', label: '64' }]} onChange={setBatch} />
          <Segmented label={en ? "Muon orthogonalization" : "Ortogonalización de Muon"} value={orth} options={[{ value: 'ns', label: 'Newton-Schulz ×5' }, { value: 'svd', label: (en ? "Exact SVD" : 'SVD exacta') }]} onChange={setOrth} />
        </>
      }
      readouts={
        <>
          {KEYS.map((key) => (
            <Readout key={key} label={`${en ? "Stable rank of" : "Rango estable de"} ${LABEL[key]}`} value={steps ? `${num(steps[key].sr, 2)} ${en ? "of" : "de"} ${D_OUT}` : '…'} color={COLORS[key]} emphasis={key === 'muon'} />
          ))}
          <Readout label={en ? "Energy in the first direction (SGD)" : "Energía en la 1.ª dirección (SGD)"} value={steps ? `${num(100 * steps.sgd.top, 0)} %` : '…'} />
          <Readout label={en ? "Loss at step $t$" : "Pérdida en el paso $t$"} value={hist ? num(hist.loss[t], 3) : '…'} />
          {steps && (
            <Callout tone="info">
              <RichText
                text={
                  steps.sgd.sr < 3
                    ? `${en ? "The SGD update lies almost entirely in" : "El paso de SGD vive casi entero en"} ${Math.round(steps.sgd.sr) > 1 ? `${Math.round(steps.sgd.sr)} ${en ? "directions" : "direcciones"}` : en ? "one direction" : "una dirección"}; ${en ? "Muon distributes the same norm among all directions seen by the gradient." : "Muon reparte la misma norma entre todas las que ve el gradiente."}`
                    : (en ? "With nearly isotropic inputs the gradient is more distributed, but the minibatch gradient still has rank at most $B$ and unequal singular values." : 'Con entradas casi isótropas el gradiente está más repartido, pero el de minilote sigue teniendo rango a lo sumo $B$ y valores singulares desiguales.')
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
        <RichText text={en ? "Singular values of each normalized update ($\\norm{\\Delta\\mat{W}}_F = 1$), in descending order" : String.raw`Valores singulares de cada paso normalizado ($\norm{\Delta\mat{W}}_F = 1$), de mayor a menor`} />
      </div>
      <LineChart height={narrow ? 220 : 260} series={series} x={{ label: (en ? "index i" : 'índice i'), domain: [1, D_OUT] }} y={{ label: 'σᵢ', log: true, domain: [1e-3, 1.2] }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: narrow ? '0.4rem' : '0.75rem', marginTop: '0.6rem' }}>
        {steps ? KEYS.map((key) => <Heat key={key} M={steps[key].M} title={LABEL[key]} color={COLORS[key]} locale={locale} />) : <div style={{ height: 70 }} />}
      </div>
      <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.3rem' }}>
        {en ? "Entries of each update (16 × 32): red positive, blue negative, each map with its own scale." : "Entradas de cada paso (16 × 32): rojo positivo, azul negativo, cada mapa con su propia escala."}
      </div>
    </Widget>
  );
}
