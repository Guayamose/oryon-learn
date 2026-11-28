import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Plot, Segment, Label, LineChart, Legend, Button, usePlot, num, r2, useNarrow } from '@/widgets/kit';
import { sampleLosses, chi2Worst, cvar, mean, sdPop } from './lib';

/*
  Interactivo 2 de m13-l20: el adversario dentro de la bola.
  Muestra: n = 20 pérdidas logísticas log(1 + e^{−m_i}) con márgenes m_i ~ N(1.5, 1.5²) (lib.ts, sampleLosses).
  Bola χ²: {Q : (1/n) Σ ½ (w_i − 1)² ≤ r}, con w_i = n Q_i la razón de verosimilitud. El peor caso exacto se
  calcula con las condiciones KKT (chi2Worst). CVaR_α: el adversario reparte la masa con densidad ≤ 1/α (cvar).
*/

type Mode = 'chi2' | 'cvar';
const C_BAR = 'var(--viz-1)';
const C_DRO = 'var(--viz-5)';
const C_APPROX = 'var(--viz-3)';
const C_MEAN = 'var(--ink-2)';

function Bars({ vals, weights, ymax, color, wmax }: { vals: number[]; weights: number[]; ymax: number; color: string; wmax: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {vals.map((v, i) => {
        const x0 = sx(i + 0.12);
        const x1 = sx(i + 0.88);
        const y0 = sy(0);
        const y1 = sy(Math.min(v, ymax));
        const op = 0.18 + 0.82 * Math.min(1, weights[i] / Math.max(1e-9, wmax));
        return <rect key={i} x={r2(x0)} y={r2(Math.min(y0, y1))} width={r2(Math.max(0.5, x1 - x0))} height={r2(Math.abs(y0 - y1))} fill={color} opacity={r2(op)} rx={1.5} />;
      })}
    </g>
  );
}

export default function DroBall({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>('chi2');
  const [r, setR] = useState(0.1);
  const [alpha, setAlpha] = useState(0.2);
  const [seed, setSeed] = useState(4);

  const l = useMemo(() => sampleLosses(seed), [seed]);
  const n = l.length;
  const m = mean(l);
  const s = sdPop(l);
  const lmin = l[0];
  const rStar = (s * s) / (2 * (m - lmin) ** 2); // a partir de aquí el adversario anula pesos
  const res = mode === 'chi2' ? chi2Worst(l, r) : cvar(l, alpha);
  const approx = m + Math.sqrt(2 * r) * s;
  const wmax = Math.max(...res.w);
  const ymax = Math.max(2.2, Math.ceil(Math.max(...l) * 1.15 * 2) / 2);
  const wTop = Math.max(4, Math.ceil(wmax * 1.1));

  const curve = useMemo(() => {
    if (mode === 'chi2') {
      const rs = Array.from({ length: 81 }, (_, i) => (2 * i) / 80);
      return [
        { name: en ? 'exact worst case' : 'peor caso exacto', points: rs.map((x) => [x, chi2Worst(l, x).value] as [number, number]), color: C_DRO },
        { name: 'ℓ̄ + √(2r)·s', points: rs.map((x) => [x, m + Math.sqrt(2 * x) * s] as [number, number]), color: C_APPROX, dashed: true },
        { name: en ? 'sample maximum' : 'máximo de la muestra', points: [[0, l[n - 1]], [2, l[n - 1]]] as [number, number][], color: C_MEAN, dashed: true },
      ];
    }
    const as = Array.from({ length: 96 }, (_, i) => 0.05 + (0.95 * i) / 95);
    return [
      { name: 'CVaR_α', points: as.map((x) => [x, cvar(l, x).value] as [number, number]), color: C_DRO },
      { name: en ? 'mean' : 'media', points: [[0.05, m], [1, m]] as [number, number][], color: C_MEAN, dashed: true },
    ];
  }, [mode, l, m, s, n, en]);

  let status: { tone: 'info' | 'warn' | 'good'; text: string };
  if (mode === 'chi2' && 'clipped' in res) {
    if (res.value >= l[n - 1] - 1e-9) status = { tone: 'warn', text: `Con $r \\ge ${num(0.5 * (n - 1), 1)}$ el adversario pone toda la masa en la pérdida mayor: el DRO vale el máximo de la muestra y no puede ir más allá. Una bola de $f$-divergencia nunca crea pérdidas que no estén en los datos.` };
    else if (r <= rStar) status = { tone: 'good', text: `Igualdad exacta: el peor caso es $\\bar\\ell + \\sqrt{2r}\\,s = ${num(approx, 4)}$ porque ningún peso llega a cero (eso ocurre hasta $r^* = ${num(rStar, 3)}$). El DRO es la media más una penalización por la desviación típica.` };
    else status = { tone: 'info', text: `Por encima de $r^* = ${num(rStar, 3)}$ el adversario querría pesos negativos en las pérdidas pequeñas: anula ${res.clipped.toString()} de ellos y la fórmula de la varianza pasa a ser solo una cota superior (${num(approx, 3)} frente al valor exacto ${num(res.value, 3)}).` };
  } else {
    const k = res.w.filter((x) => x > 1e-12).length;
    status = { tone: 'info', text: `El adversario de CVaR solo puede multiplicar la probabilidad de cada punto por $1/\\alpha = ${num(1 / alpha, 2)}$ como mucho: concentra la masa en las ${k.toString()} pérdidas mayores. CVaR$_{${num(alpha, 2)}}$ es la pérdida media de la peor subpoblación de tamaño $\\alpha$.` };
  }
  if (en) {
    if (mode === 'chi2' && 'clipped' in res) {
      if (res.value >= l[n - 1] - 1e-9) status = { tone: 'warn', text: `With $r \\ge ${num(0.5 * (n - 1), 1)}$ the adversary puts all mass on the largest loss: DRO reaches the sample maximum and cannot go beyond it. An $f$-divergence ball cannot create losses absent from the data.` };
      else if (r <= rStar) status = { tone: 'good', text: `Exact equality: the worst case is $\\bar\\ell + \\sqrt{2r}\\,s = ${num(approx, 4)}$ because no weight reaches zero (up to $r^* = ${num(rStar, 3)}$). DRO is the mean plus a standard-deviation penalty.` };
      else status = { tone: 'info', text: `Above $r^* = ${num(rStar, 3)}$ the adversary would want negative weights on small losses: it zeros ${res.clipped.toString()} of them and the variance formula is only an upper bound (${num(approx, 3)} versus exact value ${num(res.value, 3)}).` };
    } else {
      const k = res.w.filter((x) => x > 1e-12).length;
      status = { tone: 'info', text: `The CVaR adversary can multiply each point's probability by at most $1/\\alpha = ${num(1 / alpha, 2)}$: it concentrates mass on the ${k.toString()} largest losses. CVaR$_{${num(alpha, 2)}}$ is the mean loss of the worst subpopulation of size $\\alpha$.` };
    }
  }

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setMode('chi2');
        setR(0.1);
        setAlpha(0.2);
        setSeed(4);
      }}
      hint={en ? "Increase radius $r$ and see where the exact curve separates from the variance formula. Switch to CVaR and lower $\\alpha$." : "Sube el radio $r$ y mira dónde la curva exacta se separa de la fórmula de la varianza. Cambia a CVaR y baja $\\alpha$."}
      controls={
        <>
          <Segmented label={en ? "Uncertainty set" : "Conjunto de incertidumbre"} value={mode} onChange={setMode} options={[{ value: 'chi2', label: en ? 'χ² ball' : 'Bola χ²' }, { value: 'cvar', label: 'CVaR' }]} />
          {mode === 'chi2' ? (
            <Slider label={en ? "Ball radius $r$: $\\tfrac1n\\sum_i \\tfrac12(w_i - 1)^2 \\le r$" : "Radio $r$ de la bola $\\tfrac1n\\sum_i \\tfrac12(w_i - 1)^2 \\le r$"} value={r} min={0} max={2} step={0.005} onChange={setR} format={(v) => num(v, 3)} color={C_DRO} />
          ) : (
            <Slider label={en ? "Level $\\alpha$ (maximum weight $1/\\alpha$)" : "Nivel $\\alpha$ (peso máximo $1/\\alpha$)"} value={alpha} min={0.05} max={1} step={0.05} onChange={setAlpha} format={(v) => num(v, 2)} color={C_DRO} />
          )}
          <Button onClick={() => setSeed((x) => x + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean $\\bar\\ell$ and standard deviation $s$" : "Media $\\bar\\ell$ y desviación típica $s$"} value={`${num(m, 3)}  ·  ${num(s, 3)}`} color={C_MEAN} />
          <Readout label={mode === 'chi2' ? (en ? 'Worst case in the ball' : 'Peor caso en la bola') : 'CVaR$_\\alpha$'} value={num(res.value, 4)} color={C_DRO} emphasis />
          {mode === 'chi2' ? (
            <Readout label="$\bar\ell + \sqrt{2r}\,s$" value={num(approx, 4)} color={C_APPROX} />
          ) : (
            <Readout label={en ? "VaR$_\\alpha$ (quantile where the tail begins)" : "VaR$_\\alpha$ (cuantil donde empieza la cola)"} value={num((res as ReturnType<typeof cvar>).varQ, 4)} color={C_MEAN} />
          )}
          <Readout label={en ? "Zero weights" : "Pesos nulos"} value={`${res.w.filter((x) => x <= 1e-12).length} ${en ? 'of' : 'de'} ${n}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? "Sorted losses $\\ell_i$ (opacity shows their adversarial weight)" : "Pérdidas $\\ell_i$ ordenadas (la opacidad es el peso que les da el adversario)"} />
          </div>
          <Plot x={[0, n]} y={[0, ymax]} equal={false} height={narrow ? 170 : 190} ticks grid={false} xStep={5} margin={{ left: 34, bottom: 22 }} ariaLabel={en ? "Sample losses" : "Pérdidas de la muestra"}>
            <Bars vals={l} weights={res.w} ymax={ymax} color={C_BAR} wmax={wmax} />
            <Segment from={[0, m]} to={[n, m]} color={C_MEAN} dashed width={1.5} />
            <Segment from={[0, Math.min(res.value, ymax)]} to={[n, Math.min(res.value, ymax)]} color={C_DRO} width={2} />
            {mode === 'chi2' && approx < ymax && <Segment from={[0, approx]} to={[n, approx]} color={C_APPROX} dashed width={1.5} />}
          </Plot>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: 4 }}>
            <RichText text={en ? "Adversarial likelihood ratio $w_i = n\\,Q_i$ (empirical value is 1)" : "Razón de verosimilitud del adversario $w_i = n\\,Q_i$ (la empírica es 1)"} />
          </div>
          <Plot x={[0, n]} y={[0, wTop]} equal={false} height={narrow ? 140 : 150} ticks grid={false} xStep={5} margin={{ left: 34, bottom: 22 }} ariaLabel={en ? "Adversarial weights" : "Pesos del adversario"}>
            <Bars vals={res.w} weights={res.w} ymax={wTop} color={C_DRO} wmax={wmax} />
            <Segment from={[0, 1]} to={[n, 1]} color={C_MEAN} dashed width={1.2} />
            {mode === 'cvar' && 1 / alpha <= wTop && (
              <>
                <Segment from={[0, 1 / alpha]} to={[n, 1 / alpha]} color={C_APPROX} dashed width={1.2} />
                <Label at={[0.2, 1 / alpha]} text="1/α" offset={[0, -14]} color={C_APPROX} size={12} />
              </>
            )}
          </Plot>
          <Legend
            items={[
              { label: en ? 'mean $\\bar\\ell$' : 'media $\\bar\\ell$', color: C_MEAN, kind: 'dash' },
              { label: mode === 'chi2' ? (en ? 'worst case in the ball' : 'peor caso en la bola') : 'CVaR$_\\alpha$', color: C_DRO, kind: 'line' },
              ...(mode === 'chi2' ? [{ label: '$\\bar\\ell + \\sqrt{2r}\\,s$', color: C_APPROX, kind: 'dash' as const }] : []),
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            key={mode + (narrow ? 'n' : 'w')}
            height={narrow ? 230 : 300}
            marker={mode === 'chi2' ? r : alpha}
            endDots={false}
            series={curve}
            x={{ label: mode === 'chi2' ? (en ? 'radius r' : 'radio r') : (en ? 'level α' : 'nivel α'), domain: mode === 'chi2' ? [0, 2] : [0.05, 1] }}
            y={{ label: en ? 'objective value' : 'valor del objetivo', domain: [0, Math.ceil(l[n - 1] * 1.2 * 2) / 2] }}
          />
        </div>
      </div>
    </Widget>
  );
}
