import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend } from '@/widgets/kit';
import { useWidth, num, PanelTitle, GROUP_COLORS, rng } from './lib';
import { sqDists, affinities, Tsne, randomInit, groupStats, neighborPreservation } from './tsne';
import { clusters10D } from './data';
import { EmbeddingPlot, autoDomain } from './plots';
import { useTsneRun, type RunResult } from './useTsneRun';

/*
  Interactivo 4 de m12-l17: aglomeración en una incrustación real.
  Pregunta: con las mismas probabilidades P, ¿qué cambia al sustituir el núcleo gaussiano por uno de Student?
  Modelo explícito: 8 grupos de 50 puntos en dimensión 10 (clusters10D). Perplejidad 30, inicialización aleatoria
  (semilla 3), 600 iteraciones, exageración 12 durante 100, tasa 200 (Student) o 100 (gaussiano) y momento 0.5 y 0.8.
  Izquierda: núcleo gaussiano exp(−d²/2) (SNE simétrico, ν = 1000 en el motor). Derecha: Student con ν elegido.
  Lecturas: KL(P‖Q) final, fracción de los 10 vecinos de cada punto en 10D que siguen siendo sus 10 vecinos en 2D, y
  separación = media de (distancia del centro de cada grupo al del grupo más cercano) / (radio RMS del grupo).
*/

const DATA = clusters10D();
const N = DATA.X.length;
const D2 = sqDists(DATA.X);
const COLORS = DATA.lab.map((l) => GROUP_COLORS[l]);
const ITERS = 600;
let P30: Float64Array | null = null;
const getP = () => (P30 ??= affinities(D2, N, 30).P);
const CACHE = new Map<string, RunResult>();
const NUS = [0.5, 1, 2, 5, 20];
const GAUSS_NU = 1000;

const mk = (nu: number) => () => {
  const g = rng(3);
  return new Tsne(getP(), N, randomInit(N, () => g.normal()), { nu, eta: nu >= 20 ? 100 : 200, exag: 12, exagIters: 100 });
};

function metrics(Y: Float64Array) {
  const DY = sqDists(Array.from({ length: N }, (_, i) => [Y[2 * i], Y[2 * i + 1]]));
  const st = groupStats(Y, DATA.lab, 8);
  let sep = 0;
  for (let a = 0; a < 8; a++) {
    let m = Infinity;
    for (let b = 0; b < 8; b++) if (a !== b) m = Math.min(m, Math.hypot(st.cx[a] - st.cx[b], st.cy[a] - st.cy[b]));
    sep += m / st.rad[a] / 8;
  }
  return { knn: neighborPreservation(D2, DY, N, 10), sep };
}

function Panel({ title, nu, pw, ph, locale }: { title: string; nu: number; pw: number; ph: number; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const run = useTsneRun(`${nu}`, mk(nu), ITERS, CACHE);
  const m = useMemo(() => (run.done && run.Y ? metrics(run.Y) : null), [run.done, run.Y]);
  const dom = run.Y ? autoDomain(run.Y, N, pw, ph) : { cx: 0, cy: 0, half: 1 };
  const Y = run.Y ?? new Float64Array(2 * N);
  return (
    <div style={{ minWidth: 0 }}>
      <PanelTitle text={title} />
      <EmbeddingPlot Y={Y} n={N} w={pw} h={ph} colors={COLORS} r={2.3} dom={dom} ariaLabel={title} style={{ opacity: run.done ? 1 : 0.6 }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 0.9rem', fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0.25rem 0 0 0.25rem', fontVariantNumeric: 'tabular-nums' }}>
        <span>KL {run.kl != null ? num(run.kl, 3) : '...'}</span>
        <span>{en ? "10 neighbors preserved" : "10 vecinos conservados"} {m ? num(m.knn, 3) : '...'}</span>
        <span>{en ? "separation" : "separación"} {m ? num(m.sep, 2) : '...'}</span>
      </div>
    </div>
  );
}

export default function CrowdingEmbedding({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [nu, setNu] = useState(1);
  const W = Math.max(260, w);
  const stacked = W < 520;
  const pw = stacked ? W : Math.floor((W - 12) / 2);
  const ph = Math.round(pw * 0.92);
  return (
    <Widget
      onReset={() => setNu(1)}
      hint={en ? "Same data, $P$, and initialization: only the output kernel changes. With $\\nu < 1$ tails are even heavier than in t-SNE." : "Mismos datos, mismas $P$ y misma inicialización: solo cambia el núcleo de salida. Con $\\nu < 1$ las colas son aún más pesadas que en t-SNE."}
      controls={<Segmented label={en ? "Degrees of freedom $\\nu$ (right)" : "Grados de libertad $\\nu$ (derecha)"} value={String(nu)} options={NUS.map((v) => ({ value: String(v), label: String(v) }))} onChange={(v) => setNu(Number(v))} />}
      readouts={<Readout label={en ? "Data" : "Datos"} value={en ? "8 groups of 50 points in 10 dimensions" : "8 grupos de 50 puntos en dimensión 10"} />}
      layout="bottom"
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: stacked ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
        <Panel title={en ? "Gaussian kernel (symmetric SNE)" : "Núcleo gaussiano (SNE simétrico)"} nu={GAUSS_NU} pw={pw} ph={ph} locale={locale} />
        <Panel title={`${en ? "Student kernel with" : "Núcleo de Student con"} $\\nu = ${nu}$`} nu={nu} pw={pw} ph={ph} locale={locale} />
      </div>
      <Legend items={Array.from({ length: 8 }, (_, g) => ({ label: `${en ? "group" : "grupo"} ${g + 1}`, color: GROUP_COLORS[g], kind: 'dot' as const }))} />
    </Widget>
  );
}
