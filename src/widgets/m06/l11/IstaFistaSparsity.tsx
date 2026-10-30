import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
} from '@/widgets/kit';
import { COL, makeLasso, runLasso, lassoSolve, lassoGap, f, sci, panelTitle, px, type Lasso } from './lib';

/*
  Interactivo 5 de m06-l11: esparsidad emergiendo.
  Pregunta: ¿cuántas coordenadas llegan exactamente a cero, y cuándo, con ISTA y con FISTA?
  Lasso de 40 observaciones y 50 variables correlacionadas (6 coeficientes verdaderos no nulos). Dos paneles de barras
  muestran los coeficientes en la iteración k; las barras nulas se dibujan como un punto sobre el eje. Debajo, la
  suboptimalidad en escala log con las cotas teóricas L‖x*‖²/(2k) y 2L‖x*‖²/(k+1)², y el número de no nulos.
*/

const K = 300;
const D = 50;
const YR = 2.4;

function Bars({ w, truth, color, title }: { w: ArrayLike<number>; truth: ArrayLike<number>; color: string; title: string }) {
  const W = 500;
  const H = 150;
  const mL = 6;
  const bw = (W - mL * 2) / D;
  const y0 = H / 2;
  const sy = (v: number) => px(y0 - (Math.max(-YR, Math.min(YR, v)) / YR) * (H / 2 - 6));
  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}><RichText text={title} /></div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={title}>
        <line x1={mL} x2={W - mL} y1={y0} y2={y0} stroke="var(--viz-axis)" strokeWidth={1} />
        {Array.from({ length: D }, (_, j) => {
          const x = px(mL + j * bw + bw / 2);
          const v = w[j];
          if (v === 0) return <circle key={j} cx={x} cy={y0} r={1.7} fill="var(--ink-3)" fillOpacity={0.7} />;
          const ya = sy(v);
          return <rect key={j} x={px(x - bw * 0.36)} y={Math.min(ya, y0)} width={px(bw * 0.72)} height={px(Math.max(1.5, Math.abs(ya - y0)))} fill={color} />;
        })}
        {Array.from({ length: D }, (_, j) =>
          truth[j] !== 0 ? <circle key={`t${j}`} cx={px(mL + j * bw + bw / 2)} cy={sy(truth[j])} r={3.4} fill="none" stroke="var(--ink)" strokeWidth={1.4} /> : null,
        )}
      </svg>
    </div>
  );
}

const support = (w: ArrayLike<number>) => {
  let s = '';
  for (let j = 0; j < w.length; j++) s += w[j] !== 0 ? '1' : '0';
  return s;
};

export default function IstaFistaSparsity() {
  const [logFrac, setLogFrac] = useState(-0.8);
  const [restart, setRestart] = useState(false);
  const stepper = useStepper(K + 1, { interval: 45, startAtEnd: true });
  const narrow = useNarrow();
  useEffect(() => stepper.setStep(24), []); // eslint-disable-line react-hooks/exhaustive-deps
  const k = stepper.step;

  const prob: Lasso = useMemo(() => makeLasso(), []);
  const lam = Math.pow(10, logFrac) * prob.lamMax;
  const sol = useMemo(() => lassoSolve(prob, lam), [prob, lam]);
  const ista = useMemo(() => runLasso(prob, lam, 'ista', K), [prob, lam]);
  const fista = useMemo(() => runLasso(prob, lam, 'fista', K, restart), [prob, lam, restart]);
  const nnz = (w: ArrayLike<number>) => {
    let c = 0;
    for (let j = 0; j < w.length; j++) if (w[j] !== 0) c++;
    return c;
  };
  const finalSup = useMemo(() => support(sol.w), [sol]);
  const finalNnz = nnz(sol.w);

  const stable = (W: Float64Array[]) => {
    let last = -1;
    for (let j = 0; j < W.length; j++) if (support(W[j]) !== finalSup) last = j;
    return last === W.length - 1 ? null : last + 1;
  };
  const stI = useMemo(() => stable(ista.W), [ista, finalSup]); // eslint-disable-line react-hooks/exhaustive-deps
  const stF = useMemo(() => stable(fista.W), [fista, finalSup]); // eslint-disable-line react-hooks/exhaustive-deps

  const nnzI = useMemo(() => ista.W.map(nnz), [ista]);
  const nnzF = useMemo(() => fista.W.map(nnz), [fista]);
  const xnorm2 = useMemo(() => sol.w.reduce((a, b) => a + b * b, 0), [sol]);

  const gap = (F: number[]) => F.map((v, i) => [i, v - sol.F] as [number, number]).filter(([i, v]) => i > 0 && v > 1e-12 && v < 10);
  const boundI: [number, number][] = Array.from({ length: K }, (_, i) => [i + 1, (prob.L * xnorm2) / (2 * (i + 1))]);
  const boundF: [number, number][] = Array.from({ length: K }, (_, i) => [i + 1, (2 * prob.L * xnorm2) / ((i + 1) * (i + 1))]);
  const dual = lassoGap(prob, lam, fista.W[k]);

  const h = narrow ? 200 : 230;
  const note =
    finalNnz === 0
      ? { tone: 'warn' as const, text: 'Con $\\lambda \\ge \\lambda_{\\max} = \\norm{\\mat{X}\\T\\vb{y}}_\\infty/n$ el óptimo es $\\vb{w} = \\vb{0}$.' }
      : { tone: 'info' as const, text: `El óptimo tiene **${finalNnz}** coeficientes no nulos de ${D} (la señal verdadera, 6). ${stI === null ? 'ISTA aún no ha fijado su soporte en $300$ iteraciones' : `ISTA fija el soporte en la iteración ${stI}`}; ${stF === null ? 'FISTA tampoco' : `FISTA lo hace en la ${stF}`}.` };

  return (
    <Widget
      onReset={() => {
        setLogFrac(-0.8);
        setRestart(false);
        stepper.setPlaying(false);
        stepper.setStep(24);
      }}
      hint="Reproduce y vigila los puntos grises sobre el eje: son coeficientes que valen exactamente 0. Mueve $\lambda$ y compara cuántos sobreviven y cuántas iteraciones tarda cada método en fijarlos."
      controls={
        <>
          <Slider label="Regularización $\lambda/\lambda_{\max}$" value={logFrac} min={-1.8} max={-0.05} step={0.01} onChange={setLogFrac} format={(v) => f(Math.pow(10, v), 3)} color={COL.res} />
          <Toggle label="FISTA con reinicio" checked={restart} onChange={setRestart} color={COL.fista} />
          <Player stepper={stepper} label={() => `iteración k = ${k}`} />
        </>
      }
      readouts={
        <>
          <Readout label="No nulos en ISTA" value={`${nnzI[k]}`} color={COL.ista} emphasis />
          <Readout label="No nulos en FISTA" value={`${nnzF[k]}`} color={COL.fista} emphasis />
          <Readout label="No nulos en el óptimo" value={`${finalNnz}`} />
          <Readout label="Soporte final fijado desde (ISTA / FISTA)" value={`${stI ?? '> 300'} / ${stF ?? '> 300'}`} />
          <Readout label="$F(\vb{w}_k) - F^\star$, ISTA" value={sci(ista.F[k] - sol.F)} color={COL.ista} />
          <Readout label="$F(\vb{w}_k) - F^\star$, FISTA" value={sci(fista.F[k] - sol.F)} color={COL.fista} />
          <Readout label="Gap de dualidad de FISTA" value={sci(dual)} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <Bars w={ista.W[k]} truth={prob.wTrue} color={COL.ista} title={`ISTA, iteración ${k}: ${nnzI[k]} coeficientes no nulos`} />
      <Bars w={fista.W[k]} truth={prob.wTrue} color={COL.fista} title={`FISTA${restart ? ' con reinicio' : ''}, iteración ${k}: ${nnzF[k]} coeficientes no nulos`} />
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start', marginTop: '0.6rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text="Suboptimalidad $F(\vb{w}_k) - F^\star$ y cotas teóricas" /></div>
          <LineChart
            height={h}
            marker={k}
            series={[
              { name: 'ISTA', color: COL.ista, points: gap(ista.F) },
              { name: restart ? 'FISTA con reinicio' : 'FISTA', color: COL.fista, points: gap(fista.F) },
              { name: 'cota ISTA', color: COL.ista, points: boundI, dashed: true },
              { name: 'cota FISTA', color: COL.fista, points: boundF, dashed: true },
            ]}
            x={{ label: 'iteración k', domain: [0, K] }}
            y={{ label: 'F − F*', log: true, domain: [1e-12, 10], format: (v) => (v === 1 ? '1' : v.toExponential(0).replace('e+', 'e')) }}
            endDots={false}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text="Coeficientes no nulos frente a $k$" /></div>
          <LineChart
            height={h}
            marker={k}
            series={[
              { name: 'ISTA', color: COL.ista, points: nnzI.map((v, i) => [i, v] as [number, number]) },
              { name: restart ? 'FISTA con reinicio' : 'FISTA', color: COL.fista, points: nnzF.map((v, i) => [i, v] as [number, number]) },
              { name: 'óptimo', color: COL.truth, points: [[0, finalNnz], [K, finalNnz]], dashed: true },
            ]}
            x={{ label: 'iteración k', domain: [0, K] }}
            y={{ label: 'no nulos', domain: [0, D] }}
            endDots={false}
          />
        </div>
      </div>
      <Legend
        items={[
          { label: 'ISTA', color: COL.ista },
          { label: 'FISTA', color: COL.fista },
          { label: 'coeficiente verdadero', color: 'var(--ink)', kind: 'dot' },
          { label: 'coeficiente exactamente 0', color: 'var(--ink-3)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
