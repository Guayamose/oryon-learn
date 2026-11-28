import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, PointMark, Segment, Curve, Slider, Toggle, Button, Readout, Legend, LineChart, Callout, RichText, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { fTrue, sample, polyFit, trueRisk, legToMonoX, legRowX, monoRow, cond, mse, sci } from './lib';
import { PlotText, PanelTitle, TwoPanels, Cell } from './ui';

/*
  Interactivo 1 de m11-l03: grado del polinomio y sobreajuste.
  Pregunta: ¿qué pasa al subir el grado de un polinomio ajustado a 15 puntos ruidosos?
  Modelo explícito (el mismo que la celda «Sobreajuste en directo»): x equiespaciado en [0, 1], y = sin(2πx) + 0.3 ε,
  validación con 30 puntos x ~ U(0, 1) del mismo generador. El ajuste se calcula en la base de Legendre (estable) por
  mínimos cuadrados de norma mínima (con M ≥ 15 hay más parámetros que datos); los coeficientes se muestran en la base
  de monomios de x, que es donde explotan. El riesgo verdadero es σ² + ∫(g − f)², calculado por cuadratura.
*/

const N_TRAIN = 15;
const N_VAL = 30;
const SIGMA = 0.3;
const M_MAX = 20;
const N_OVER = 20;
const Y_LO = 1e-3;
const Y_HI = 1e3;
const clampLog = (v: number) => Math.min(Y_HI, Math.max(Y_LO, v));

function dataFor(seed: number) {
  const tr = sample(seed, N_TRAIN, SIGMA, true);
  const va = sample(seed + 7919, N_VAL, SIGMA, false);
  return { tr, va };
}

export default function PolyDegree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [M, setM] = useState(12);
  const [seed, setSeed] = useState(1);
  const [overlay, setOverlay] = useState(false);

  const { tr, va } = useMemo(() => dataFor(seed), [seed]);

  // curvas de error para todos los grados (con la muestra actual)
  const curves = useMemo(() => {
    const rows = [] as { M: number; train: number; val: number; risk: number }[];
    for (let m = 0; m <= M_MAX; m++) {
      const { predict } = polyFit(tr.x, tr.y, m);
      rows.push({ M: m, train: mse(tr.x.map(predict), tr.y), val: mse(va.x.map(predict), va.y), risk: trueRisk(predict, SIGMA) });
    }
    return rows;
  }, [tr, va]);

  const fit = useMemo(() => polyFit(tr.x, tr.y, M), [tr, M]);
  const coefs = useMemo(() => legToMonoX(fit.w), [fit]);
  const kappaMono = useMemo(() => cond(tr.x.map((x) => monoRow(x, M))), [tr, M]);
  const kappaLeg = useMemo(() => cond(tr.x.map((x) => legRowX(x, M))), [tr, M]);

  // muchas muestras del mismo generador: dispersión entre ajustes (varianza) y desviación de la media (sesgo)
  const many = useMemo(() => {
    if (!overlay) return null;
    const grid = Array.from({ length: 161 }, (_, i) => i / 160);
    const preds: number[][] = [];
    for (let k = 0; k < N_OVER; k++) {
      const d = sample(1000 + 31 * k + seed, N_TRAIN, SIGMA, true);
      const { predict } = polyFit(d.x, d.y, M);
      preds.push(grid.map(predict));
    }
    let bias2 = 0;
    let vari = 0;
    const mean = grid.map((_, i) => preds.reduce((s, p) => s + p[i], 0) / N_OVER);
    grid.forEach((x, i) => {
      bias2 += (mean[i] - fTrue(x)) ** 2;
      vari += preds.reduce((s, p) => s + (p[i] - mean[i]) ** 2, 0) / (N_OVER - 1);
    });
    return { grid, preds, mean, bias2: bias2 / grid.length, vari: vari / grid.length };
  }, [overlay, M, seed]);

  const cur = curves[M];
  // mejor grado entre los que no interpolan (p < n); a la derecha del umbral está el segundo descenso del final de la lección
  const best = curves.slice(0, N_TRAIN - 1).reduce((b, r) => (r.val < b.val ? r : b), curves[0]);
  const maxCoef = Math.max(...coefs.map(Math.abs));
  const p = M + 1;

  const status = (() => {
    if (en) {
      if (p > N_TRAIN) return { tone: 'warn' as const, text: `There are $p = ${p}$ parameters and $n = ${N_TRAIN}$ data points: infinitely many polynomials interpolate them; the minimum-norm one (in the Legendre basis) is drawn.` };
      if (p === N_TRAIN) return { tone: 'warn' as const, text: `$p = n = ${N_TRAIN}$: the polynomial interpolates the data. Training error is zero and risk is highest on the curve.` };
      if (cur.val > 2 * best.val && M > best.M) return { tone: 'warn' as const, text: 'Overfitting: training error keeps falling, but validation error rises.' };
      if (M < best.M && cur.val > 1.5 * best.val) return { tone: 'info' as const, text: 'Underfitting: the model is too rigid; both errors are high.' };
      return { tone: 'good' as const, text: 'Good region: validation is near its minimum.' };
    }
    if (p > N_TRAIN) return { tone: 'warn' as const, text: `Hay $p = ${p}$ parámetros y $n = ${N_TRAIN}$ datos: infinitos polinomios pasan por los puntos y se dibuja el de norma mínima (en la base de Legendre).` };
    if (p === N_TRAIN) return { tone: 'warn' as const, text: `$p = n = ${N_TRAIN}$: el polinomio interpola los datos. Error de entrenamiento cero y el peor riesgo de toda la curva.` };
    if (cur.val > 2 * best.val && M > best.M) return { tone: 'warn' as const, text: 'Sobreajuste: el error de entrenamiento sigue bajando, pero el de validación sube.' };
    if (M < best.M && cur.val > 1.5 * best.val) return { tone: 'info' as const, text: 'Subajuste: el modelo es demasiado rígido; los dos errores son altos.' };
    return { tone: 'good' as const, text: 'Zona buena: validación cerca de su mínimo.' };
  })();

  const yLim: [number, number] = [-2.2, 2.2];
  const stemTop = 17.4;
  const stemBot = -2.5;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setM(12);
        setSeed(1);
        setOverlay(false);
      }}
      hint={en ? 'Move the degree and inspect all three plots. “Overlay” shows 20 fits from 20 samples of the same generator.' : 'Mueve el grado y mira las tres gráficas a la vez. Con «Superponer» verás 20 ajustes de 20 muestras distintas del mismo generador.'}
      controls={
        <>
          <Slider label={en ? 'Degree $M$' : 'Grado $M$'} value={M} min={0} max={M_MAX} step={1} onChange={setM} format={(v) => `${v}  (p = ${v + 1})`} />
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New sample' : 'Nueva muestra'}</Button>
            <Toggle label={en ? 'Overlay 20 samples' : 'Superponer 20 muestras'} checked={overlay} onChange={setOverlay} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Training error' : 'Error de entrenamiento'} value={num(cur.train, 4)} color={ROLE.data} />
          <Readout label={en ? 'Validation error (30 points)' : 'Error de validación (30 puntos)'} value={num(cur.val, 3)} color="var(--viz-5)" />
          <Readout label={en ? 'True risk' : 'Riesgo verdadero'} value={num(cur.risk, 3)} />
          <Readout label={en ? 'Best degree by validation ($M \\le 13$)' : 'Mejor grado según validación ($M \\le 13$)'} value={String(best.M)} />
          <Readout label={en ? '$\\max_j |w_j|$ (monomials in $x$)' : '$\\max_j |w_j|$ (monomios de $x$)'} value={sci(maxCoef)} />
          <Readout label={en ? '$\\kappa$ Vandermonde on $[0, 1]$' : '$\\kappa$ Vandermonde en $[0, 1]$'} value={kappaMono > 1e16 ? '> 10¹⁶' : sci(kappaMono)} />
          <Readout label={en ? '$\\kappa$ Legendre on $[-1, 1]$' : '$\\kappa$ Legendre en $[-1, 1]$'} value={sci(kappaLeg)} />
          {many && <Readout label={en ? 'Bias² (20 samples)' : 'Sesgo² (20 muestras)'} value={num(many.bias2, 4)} />}
          {many && <Readout label={en ? 'Variance (20 samples)' : 'Varianza (20 muestras)'} value={many.vari > 1e3 ? sci(many.vari) : num(many.vari, 4)} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <TwoPanels narrow={narrow}>
        <Cell>
          <PanelTitle text={en ? `Degree $M = ${M}$ fit to $n = 15$ points` : `Ajuste de grado $M = ${M}$ a $n = 15$ puntos`} />
          <Plot x={[-0.03, 1.03]} y={yLim} equal={false} height={narrow ? 230 : 270} grid="major" xStep={0.25} yStep={1} ariaLabel={en ? 'Data, true function, and fitted polynomial' : 'Datos, función verdadera y polinomio ajustado'}>
            {many?.preds.map((pr, k) => (
              <Curve key={k} points={many.grid.map((x, i) => [x, pr[i]] as Vec2)} color={ROLE.model} width={1} opacity={0.28} />
            ))}
            <FunctionGraph f={fTrue} color={ROLE.truth} width={1.5} dashed domain={[0, 1]} />
            {!many && <FunctionGraph f={fit.predict} color={ROLE.model} width={2.5} domain={[0, 1]} samples={500} />}
            {many && <Curve points={many.grid.map((x, i) => [x, many.mean[i]] as Vec2)} color={ROLE.model} width={2.5} />}
            {va.x.map((x, i) => (
              <PointMark key={`v${i}`} at={[x, va.y[i]]} color="var(--viz-5)" r={2.6} hollow />
            ))}
            {tr.x.map((x, i) => (
              <PointMark key={`t${i}`} at={[x, tr.y[i]]} color={ROLE.data} r={4} />
            ))}
          </Plot>
          <Legend
            items={[
              { label: en ? 'training (15)' : 'entrenamiento (15)', color: ROLE.data, kind: 'dot' },
              { label: en ? 'validation (30)' : 'validación (30)', color: 'var(--viz-5)', kind: 'dot' },
              { label: many ? (en ? 'mean of 20 fits' : 'media de los 20 ajustes') : (en ? 'fit' : 'ajuste'), color: ROLE.model },
              { label: '$f(x) = \\sin 2\\pi x$', color: ROLE.truth, kind: 'dash' },
            ]}
          />
        </Cell>
        <Cell>
          <PanelTitle text={en ? 'Mean squared error by degree (log scale)' : 'Error cuadrático medio según el grado (escala log)'} />
          <LineChart
            height={narrow ? 230 : 270}
            marker={M}
            endDots={false}
            x={{ label: en ? 'degree M' : 'grado M', domain: [0, M_MAX], ticks: 5 }}
            y={{ log: true, domain: [Y_LO, Y_HI], format: (v) => sci(v, 0).replace('1 · ', '') }}
            series={[
              { name: en ? 'training' : 'entrenamiento', color: ROLE.data, points: curves.map((r) => [r.M, clampLog(r.train)]) },
              { name: en ? 'validation' : 'validación', color: 'var(--viz-5)', points: curves.map((r) => [r.M, clampLog(r.val)]) },
              { name: en ? 'true risk' : 'riesgo verdadero', color: ROLE.truth, dashed: true, points: curves.map((r) => [r.M, clampLog(r.risk)]) },
              { name: '$\\sigma^2$', color: 'var(--ink-3)', points: [[0, SIGMA * SIGMA], [M_MAX, SIGMA * SIGMA]] },
            ]}
          />
        </Cell>
      </TwoPanels>
      <div style={{ marginTop: '0.6rem' }}>
        <PanelTitle text={en ? '$|w_j|$ in the monomial basis of $x$ (log scale): blue if $w_j > 0$, red if $w_j < 0$' : '$|w_j|$ en la base de monomios de $x$ (escala log): azul si $w_j > 0$, rojo si $w_j < 0$'} />
        <Plot x={[-2.6, M_MAX + 1.5]} y={[stemBot - 2.4, stemTop]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} margin={{ left: 2, bottom: 2, top: 4, right: 6 }} ariaLabel={en ? 'Coefficient magnitude on a logarithmic scale' : 'Magnitud de los coeficientes en escala logarítmica'}>
          {[0, 4, 8, 12, 16].map((e) => (
            <g key={e}>
              <Segment from={[-0.9, e]} to={[M_MAX + 0.7, e]} color="var(--viz-grid)" width={1} />
              <PlotText at={[-1.1, e]} anchor="end" style={{ fontWeight: 400 }}>{e === 0 ? '1' : `10${['', '', '', '', '⁴', '', '', '', '⁸', '', '', '', '¹²', '', '', '', '¹⁶'][e]}`}</PlotText>
            </g>
          ))}
          {[0, 5, 10, 15, 20].map((j) => (
            <PlotText key={`j${j}`} at={[j, stemBot]} offset={[0, 10]} style={{ fontWeight: 400 }}>{`j = ${j}`}</PlotText>
          ))}
          {coefs.map((c, j) => {
            const v = Math.log10(Math.max(Math.abs(c), 10 ** stemBot));
            const col = c >= 0 ? ROLE.data : ROLE.v;
            return (
              <g key={j}>
                <Segment from={[j, stemBot]} to={[j, v]} color={col} width={2} />
                <PointMark at={[j, v]} color={col} r={3.5} />
              </g>
            );
          })}
        </Plot>
      </div>
    </Widget>
  );
}
