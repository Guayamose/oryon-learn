import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, LineChart, num, pct, useNarrow, useWidth, r2 } from '@/widgets/kit';
import data from './spectral-short.json';

/*
  Interactivo 4 de m13-l17: la cota espectral sigue a la aleatoriedad de las etiquetas.
  Datos: salida real de la celda local «Etiquetas aleatorias y normas espectrales en la GPU» con ORYON_VERIFY_SHORT=1
  (spectral-short.json en esta carpeta): MLP 3x512 y CNN pequeña sin sesgos, n = 10 000 imágenes de CIFAR-10,
  p = 0, 0.2, 0.5 y 1 de etiquetas aleatorizadas, SGD con momento hasta entropía cruzada de entrenamiento 0.001,
  dos semillas, test limpio de 5000 imágenes. Para cada red: error de test, cota del lema A.8 de Bartlett, Foster y
  Telgarsky con gamma = percentil 10 de los márgenes de entrenamiento y delta = 0.05, y la distribución de los
  márgenes normalizados (f(x)_y - max_{j != y} f(x)_j) / (R_A ||X||_2 / n).
*/

interface RunR {
  model: string;
  noise: number;
  seed: number;
  fit_epoch: number | null;
  epochs: number;
  test_err: number;
  wrong_labels: number;
  gamma: number;
  complexity: number;
  bound: number;
  lipschitz: number;
  R_A: number;
  spectral: number[];
  frobenius: number[];
  norm_margin_q: number[];
}
const D = data as unknown as { config: { n_train: number; n_test: number; x_norm: number }; runs: RunR[] };
const NOISES = [0, 0.2, 0.5, 1];
const COL = ['var(--viz-3)', 'var(--viz-1)', 'var(--viz-2)', 'var(--viz-8)'];
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
/** Notación científica legible: 2.45 · 10⁷. */
const sci = (v: number) => {
  const e = Math.floor(Math.log10(v));
  return `${num(v / 10 ** e, 2)} · 10${String(e).split('').map((c) => SUP[c]).join('')}`;
};
const SEEDS = Array.from(new Set(D.runs.map((r) => r.seed))).sort();

function Bars({ rows, sel, locale }: { rows: { p: number; test: number[]; bound: number[] }[]; sel: number; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useWidth<HTMLDivElement>(520);
  const H = 44 * rows.length + 54;
  const L = 58;
  const mid = r2(L + (width - L) * 0.42);
  const gap = 18;
  const W1 = mid - L - gap / 2;
  const W2 = width - mid - gap / 2 - 6;
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  // la cota se muestra relativa a la media con p = 0 (escala lineal desde 0): el valor absoluto va en las lecturas
  const base = mean(rows[0].bound);
  const rMax = 1.75;
  const xT = (v: number) => r2(L + v * W1);
  const xB = (v: number) => r2(mid + gap / 2 + (Math.min(v / base, rMax) / rMax) * W2);
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }} role="img" aria-label={en ? "Test error and relative spectral bound by noise level" : "Error de test y cota espectral relativa por nivel de ruido"}>
        <text x={L} y={12} fontSize={12} fill="var(--ink-2)">{en ? "test error" : "error de test"}</text>
        <text x={mid + gap / 2} y={12} fontSize={12} fill="var(--ink-2)">{en ? "bound / bound at p = 0" : "cota / cota con p = 0"}</text>
        {[0, 0.5, 1].map((t) => (
          <g key={`t${t}`}>
            <line x1={xT(t)} x2={xT(t)} y1={20} y2={H - 30} stroke="var(--viz-grid)" />
            <text x={xT(t)} y={H - 14} textAnchor={t === 1 ? 'end' : 'middle'} fontSize={11} fill="var(--ink-3)">{`${Math.round(t * 100)} %`}</text>
          </g>
        ))}
        {[0, 0.5, 1, 1.5].map((t) => (
          <g key={`b${t}`}>
            <line x1={xB(t * base)} x2={xB(t * base)} y1={20} y2={H - 30} stroke={t === 1 ? 'var(--ink-3)' : 'var(--viz-grid)'} />
            <text x={xB(t * base)} y={H - 14} textAnchor={t === 0 ? 'start' : 'middle'} fontSize={11} fill="var(--ink-3)">{num(t, 1)}</text>
          </g>
        ))}
        <line x1={xT(0.9)} x2={xT(0.9)} y1={20} y2={H - 30} stroke="var(--ink-2)" strokeDasharray="4 3" />
        <text x={xT(0.9) - 3} y={24} textAnchor="end" fontSize={10} fill="var(--ink-2)">{en ? "chance" : "azar"}</text>
        {rows.map((r, i) => {
          const y = 26 + i * 44;
          const op = i === sel ? 0.95 : 0.55;
          return (
            <g key={r.p}>
              <text x={L - 8} y={y + 17} textAnchor="end" fontSize={12} fill={i === sel ? 'var(--ink)' : 'var(--ink-2)'} fontWeight={i === sel ? 600 : 400}>{`p = ${r.p}`}</text>
              <rect x={L} y={y + 4} width={Math.max(0, xT(mean(r.test)) - L)} height={22} rx={3} fill={COL[i]} opacity={op} />
              <rect x={mid + gap / 2} y={y + 4} width={Math.max(0, xB(mean(r.bound)) - mid - gap / 2)} height={22} rx={3} fill={COL[i]} opacity={op} />
              {r.test.map((v, j) => <circle key={`a${j}`} cx={xT(v)} cy={y + 15} r={3} fill="var(--ink)" />)}
              {r.bound.map((v, j) => <circle key={`c${j}`} cx={xB(v)} cy={y + 15} r={3} fill="var(--ink)" />)}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function SpectralBoundVsTest({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [model, setModel] = useState<'mlp' | 'cnn'>('mlp');
  const [sel, setSel] = useState(3);
  const runs = D.runs.filter((r) => r.model === model);
  const rows = NOISES.map((p) => {
    const rs = runs.filter((r) => r.noise === p);
    return { p, test: rs.map((r) => r.test_err), bound: rs.map((r) => r.bound), rs };
  });
  const cur = rows[sel].rs;
  const avg = (f: (r: RunR) => number) => cur.reduce((s, r) => s + f(r), 0) / cur.length;
  const qs = D.runs[0].norm_margin_q.map((_, i) => i / (D.runs[0].norm_margin_q.length - 1));
  // CDF de los márgenes normalizados (semilla 0), en unidades de 10^-3 (MLP) o 10^-6 (CNN)
  const unit = model === 'mlp' ? 1e-3 : 1e-6;
  const series = rows.map((r, i) => {
    const run = r.rs.find((x) => x.seed === SEEDS[0]) ?? r.rs[0];
    return { name: `p = ${r.p}`, points: run.norm_margin_q.map((v, j) => [v / unit, qs[j]] as [number, number]).slice(1, -1), color: COL[i] };
  });
  const allQ = series.flatMap((s) => s.points.map((p) => p[0]));
  const ratio = rows[3].bound.reduce((a, b) => a + b, 0) / rows[0].bound.reduce((a, b) => a + b, 0);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setModel('mlp');
        setSel(3);
      }}
      hint={en ? "Compare the bar columns by noise level. Check whether the bound ranks test errors correctly, then inspect normalized margins." : "Compara las dos columnas de barras nivel a nivel y busca en qué pares la cota acierta el orden. Después mira las curvas de márgenes normalizados."}
      controls={
        <>
          <Segmented value={model} options={[{ value: 'mlp', label: 'MLP 3×512' }, { value: 'cnn', label: (en ? "Small CNN" : 'CNN pequeña') }]} onChange={(v) => setModel(v as 'mlp' | 'cnn')} />
          <Slider label={en ? "Highlighted noise level" : "Nivel de ruido resaltado"} value={sel} min={0} max={3} step={1} onChange={(v) => setSel(Math.round(v))} format={(v) => `p = ${NOISES[Math.round(v)]}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Test error (mean across seeds)" : "Error de test (media de semillas)"} value={pct(avg((r) => r.test_err))} color={COL[sel]} emphasis />
          <Readout label={en ? "BFT bound (mean)" : "Cota de BFT (media)"} value={sci(avg((r) => r.bound))} color={COL[sel]} />
          <Readout label={en ? "$\\prod_i\\|\\mathbf{A}_i\\|_\\sigma$ and $R_{\\mathbf{A}}$ (means)" : "$\\prod_i\\|\\mathbf{A}_i\\|_\\sigma$ y $R_{\\mathbf{A}}$ (medias)"} value={`${num(avg((r) => r.lipschitz), 1)} ${en ? 'and' : 'y'} ${sci(avg((r) => r.R_A))}`} />
          <Readout label={en ? "$\\gamma$ (mean tenth-percentile margin)" : "$\\gamma$ (percentil 10 del margen, media)"} value={num(avg((r) => r.gamma), 2)} />
          <Readout label={en ? "Epochs to zero error and to stopping" : "Épocas hasta error cero y hasta parar"} value={cur.map((r) => `${r.fit_epoch ?? (en ? "never" : 'nunca')} ${en ? 'and' : 'y'} ${r.epochs}`).join(' · ')} />
          <Callout tone="info">
            <RichText text={(en ? `Recorded short run: $n = ${D.config.n_train}$, two seeds (black dots), and ${D.config.n_test} test images. From $p = 0$ to $p = 1$, the mean bound rises by a factor of ${num(ratio, 2)}, while test error goes from ${pct(rows[0].test.reduce((a, b) => a + b, 0) / rows[0].test.length, 0)} to chance. Values above 1 are vacuous.` : `Ejecución corta: $n = ${D.config.n_train}$, dos semillas (puntos negros), test de ${D.config.n_test} imágenes. De $p = 0$ a $p = 1$ la cota media se multiplica por ${num(ratio, 2)}, mientras el error de test pasa de ${pct(rows[0].test.reduce((a, b) => a + b, 0) / rows[0].test.length, 0)} al azar. Cualquier valor por encima de 1 es vacuo.`)} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Bars rows={rows} sel={sel} locale={locale} />
        </div>
        <div style={{ minWidth: 0 }}>
          <p>{en ? 'Margin curves use common axes; each panel identifies its noise level.' : 'Las curvas de margen usan los mismos ejes; cada panel identifica su nivel de ruido.'}</p>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 220px),1fr))',gap:'0.7rem'}}>
            {series.map(item => <section key={item.name} aria-label={item.name} style={{minWidth:0}}>
              <strong>{item.name}</strong>
              <LineChart
                height={narrow ? 210 : 220}
                series={[item]}
                endDots={false}
                x={{ label: model === 'mlp' ? (en ? "normalized margin (×10⁻³)" : 'margen normalizado (×10⁻³)') : (en ? "normalized margin (×10⁻⁶)" : 'margen normalizado (×10⁻⁶)'), domain: [0, Math.max(...allQ) * 1.02] }}
                y={{ label: (en ? "fraction of points" : 'fracción de puntos'), domain: [0, 1], format: (v) => `${Math.round(100 * v)} %` }}
              />
            </section>)}
          </div>
        </div>
      </div>
    </Widget>
  );
}
