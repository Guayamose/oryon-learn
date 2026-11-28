import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, num, pct, rng, useWidth, r2 } from '@/widgets/kit';

/*
  Interactivo 5 de m13-l17: la trampa de la convergencia uniforme (Nagarajan y Kolter, 2019, sección 3.1).
  Modelo explícito: x = (x1, x2) con x1 = 2 y u en R^K, ||u|| = 1/sqrt(m), y x2 ~ N(0, (32/D) I_D); el algoritmo da un
  paso de gradiente de tasa 1 desde el origen: w1 = 2 m u, w2 = sum_i y_i x2_i. El margen y h(x) = y (w1.x1 + w2.x2)
  vale 4 + y w2.x2. En entrenamiento se calcula con los m vectores de ruido; en test, y w2.x2 ~ N(0, ||w2||^2 32/D)
  exactamente (x2 es independiente de w2); en el conjunto «negado» S' = {((x1, -x2), y)} vale 4 - y_j w2.x2_j.
*/

const N_TEST = 400;

function simulate(m: number, D: number, seed: number) {
  const r = rng(seed);
  const s = Math.sqrt(32 / D);
  const X2 = new Float64Array(m * D);
  const y = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    y[i] = r.uniform() < 0.5 ? -1 : 1;
    for (let d = 0; d < D; d++) X2[i * D + d] = s * r.normal();
  }
  const w2 = new Float64Array(D);
  for (let i = 0; i < m; i++) for (let d = 0; d < D; d++) w2[d] += y[i] * X2[i * D + d];
  let w2sq = 0;
  for (let d = 0; d < D; d++) w2sq += w2[d] * w2[d];
  const train: number[] = [];
  const neg: number[] = [];
  for (let j = 0; j < m; j++) {
    let dot = 0;
    for (let d = 0; d < D; d++) dot += w2[d] * X2[j * D + d];
    train.push(4 + y[j] * dot);
    neg.push(4 - y[j] * dot);
  }
  const sdTest = Math.sqrt((w2sq * 32) / D);
  const test: number[] = [];
  for (let t = 0; t < N_TEST; t++) test.push(4 + sdTest * r.normal());
  return { train, test, neg, sdTest };
}

function Strips({ rows, locale }: { rows: { label: string; v: number[]; color: string }[]; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const L = 120;
  const R = 12;
  const lo = -60;
  const hi = 60;
  const X = (v: number) => r2(L + ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (width - L - R));
  const rowH = 46;
  const H = rows.length * rowH + 40;
  const jit = rng(5);
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Margins on training, test and noise-negated samples" : "Márgenes en entrenamiento, test y en el conjunto negado"}>
        <rect x={L} y={4} width={X(0) - L} height={rows.length * rowH} fill="var(--div-pos)" opacity={0.08} />
        {[-60, -40, -20, 0, 20, 40, 60].map((t) => (
          <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={4} y2={rows.length * rowH + 4} stroke={t === 0 ? 'var(--ink-2)' : 'var(--viz-grid)'} strokeWidth={t === 0 ? 1.6 : 1} />
            <text x={X(t)} y={rows.length * rowH + 20} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
              {t < 0 ? `−${-t}` : t}
            </text>
          </g>
        ))}
        <text x={(L + width - R) / 2} y={H - 4} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
          {en ? "margin y·h(x) (negative values are errors)" : "margen y·h(x) (a la izquierda de 0, error)"}
        </text>
        {rows.map((row, i) => (
          <g key={row.label}>
            <text x={L - 8} y={i * rowH + rowH / 2 + 8} textAnchor="end" fontSize={12} fill="var(--ink-2)">
              {row.label}
            </text>
            {row.v.map((v, j) => (
              <circle key={j} cx={X(v)} cy={r2(i * rowH + 10 + jit.uniform() * (rowH - 12))} r={2.6} fill={row.color} opacity={0.75} />
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function UniformConvergenceTrap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [logM, setLogM] = useState(6);
  const [logD, setLogD] = useState(14);
  const [seed, setSeed] = useState(1);
  const m = 2 ** logM;
  const D = 2 ** logD;
  const res = useMemo(() => simulate(m, D, 100 + seed), [m, D, seed]);
  const err = (v: number[]) => v.filter((x) => x <= 0).length / v.length;
  const eTr = err(res.train);
  const eTe = err(res.test);
  const eNeg = err(res.neg);
  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setLogM(6);
        setLogD(14);
        setSeed(1);
      }}
      hint={en ? "Raise $D$ to see the classifier generalize, then inspect the bottom row. Lower $D$ until it is comparable to $m$." : "Sube $D$ para que el clasificador generalice y fíjate en la fila de abajo. Después baja $D$ hasta que sea comparable a $m$."}
      controls={
        <>
          <Slider label={en ? "Training points $m$" : "Ejemplos de entrenamiento $m$"} value={logM} min={3} max={7} step={1} onChange={(v) => setLogM(Math.round(v))} format={(v) => String(2 ** Math.round(v))} />
          <Slider label={en ? "Noise dimensions $D$" : "Dimensiones de ruido $D$"} value={logD} min={6} max={15} step={1} onChange={(v) => setLogD(Math.round(v))} format={(v) => (2 ** Math.round(v)).toLocaleString(en ? 'en-US' : 'es-ES')} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New sample" : "Otra muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Training error on S" : "Error en entrenamiento S"} value={pct(eTr)} color="var(--viz-1)" />
          <Readout label={en ? "Test error (400 new points)" : "Error de test (400 puntos nuevos)"} value={pct(eTe)} color="var(--viz-3)" emphasis />
          <Readout label={en ? "Error on S′ (noise negated)" : "Error en S′ (ruido negado)"} value={pct(eNeg)} color="var(--viz-8)" emphasis />
          <Readout label={en ? "Test standard deviation of y·w₂·x₂" : "Desviación típica de y·w₂·x₂ en test"} value={num(res.sdTest, 2)} />
          <Callout tone={eTe < 0.05 && eNeg > 0.95 ? 'warn' : 'info'}>
            <RichText text={(en ? `$S'$ has the same distribution as $S$. The classifier trained on $S$ misclassifies ${pct(eNeg, 0)} of its points. A uniform bound over the algorithm’s classifiers must cover $(h_S, S')$, so it is at least $|${num(eTe, 2)} - ${num(eNeg, 2)}|$.` : `$S'$ tiene la misma distribución que $S$, y el clasificador aprendido con $S$ falla en ${pct(eNeg, 0)} de sus puntos. Una cota uniforme sobre los clasificadores que produce el algoritmo debe cubrir el par $(h_S, S')$: su valor no puede bajar de $|${num(eTe, 2)} - ${num(eNeg, 2)}|$.`)} />
          </Callout>
        </>
      }
    >
      <Strips locale={locale}
        rows={[
          { label: (en ? "training S" : 'entrenamiento S'), v: res.train, color: 'var(--viz-1)' },
          { label: 'test', v: res.test.slice(0, 160), color: 'var(--viz-3)' },
          { label: 'S′ (x₂ → −x₂)', v: res.neg, color: 'var(--viz-8)' },
        ]}
      />
    </Widget>
  );
}
