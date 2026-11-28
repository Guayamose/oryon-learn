import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Segmented, Legend, Plot, Curve, usePlot, useStepper, Player, rng, num, useNarrow, r2 } from '@/widgets/kit';
import { ChartFrame, pathOf, useChart } from './chart';
import { applyAffine, fixedPointStep, gradientStep, lineAngle, panelTitle, unitStats, whiten, EG_GAUSS, type Contrast, type Mat } from './lib';

/*
  Interactivo 4 de m12-l13: punto fijo de FastICA frente a ascenso por gradiente.
  Modelo explícito: n = 5000 pares de fuentes independientes de varianza 1 (uniformes en [−√3, √3] o Laplace, rng(41)),
  mezcladas con A = [[1, 0.6], [0.2, 1]] y blanqueadas con la covarianza muestral.
  Una sola unidad w en la circunferencia. Punto fijo: w ← E[z g(wᵀz)] − E[g'(wᵀz)] w y normalizar.
  Gradiente: w ← normalizar(w + η γ E[z g(wᵀz)]) con γ = signo(E[G(wᵀz)] − E[G(ν)]).
  Objetivo: los puntos fijos de la muestra (los dos máximos locales de (E[G] − E[G(ν)])² refinados con 100 pasos de punto fijo).
  Error: ángulo en grados entre la recta de w y la del objetivo más cercano.
*/

type Src = 'unif' | 'lap';
const N = 5000;
const T = 30;
const DEG = Math.PI / 180;
const A: Mat = [
  [1, 0.6],
  [0.2, 1],
];
const DATA: Record<Src, Float64Array[]> = (() => {
  const g = rng(41);
  const u = [0, 1].map(() => Float64Array.from({ length: N }, () => (2 * g.uniform() - 1) * Math.sqrt(3)));
  const l = [0, 1].map(() =>
    Float64Array.from({ length: N }, () => {
      const v = g.uniform() - 0.5;
      return (-Math.sign(v) * Math.log(1 - 2 * Math.abs(v))) / Math.SQRT2;
    }),
  );
  const wz = (S: Float64Array[]) => {
    const X = applyAffine(A, S);
    const wh = whiten(X);
    return applyAffine(wh.V, X, wh.mean);
  };
  return { unif: wz(u), lap: wz(l) };
})();

const cache = new Map<string, { rose: [number, number][]; targets: [number, number][] }>();
function landscape(src: Src, c: Contrast) {
  const key = `${src}-${c}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const Z = DATA[src];
  const J = Array.from({ length: 180 }, (_, i) => {
    const a = i * DEG;
    const st = unitStats(Z, [Math.cos(a), Math.sin(a)], c);
    return (st.eG - EG_GAUSS[c]) ** 2;
  });
  const jmax = Math.max(...J);
  const rose = Array.from({ length: 361 }, (_, i) => {
    const a = i * DEG;
    const r = 1 + (0.32 * J[i % 180]) / jmax;
    return [r2(r * Math.cos(a)), r2(r * Math.sin(a))] as [number, number];
  });
  const loc: number[] = [];
  for (let i = 0; i < 180; i++) if (J[i] >= J[(i + 179) % 180] && J[i] > J[(i + 1) % 180]) loc.push(i);
  loc.sort((a, b) => J[b] - J[a]);
  const targets = loc.slice(0, 2).map((i) => {
    let w: [number, number] = [Math.cos(i * DEG), Math.sin(i * DEG)];
    for (let k = 0; k < 100; k++) w = fixedPointStep(Z, w, c);
    return w;
  });
  const out = { rose, targets };
  cache.set(key, out);
  return out;
}

const FLOOR = -8;
const lg = (e: number) => Math.max(FLOOR, Math.log10(Math.max(e, 1e-12)));
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10 = (v: number) => (v === 0 ? '1' : v === 1 ? '10' : v === 2 ? '100' : `10${String(v).split('').map((ch) => SUP[ch]).join('')}`);

function Track({ pts, color, upto }: { pts: [number, number][]; color: string; upto: number }) {
  const { sx, sy } = usePlot();
  const vis = pts.slice(0, upto + 1);
  const d = vis.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0])},${sy(p[1])}`).join('');
  return (
    <g>
      <path d={d} fill="none" stroke={color} strokeWidth={1.3} strokeOpacity={0.7} />
      {vis.map((p, i) => (
        <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={i === upto ? 5.5 : 3.2} fill={color} fillOpacity={i === upto ? 1 : 0.55} stroke={i === upto ? 'var(--viz-surface)' : 'none'} strokeWidth={1.5} />
      ))}
    </g>
  );
}

function TargetLine({ w, color }: { w: [number, number]; color: string }) {
  const { sx, sy } = usePlot();
  return <line x1={sx(-1.4 * w[0])} y1={sy(-1.4 * w[1])} x2={sx(1.4 * w[0])} y2={sy(1.4 * w[1])} stroke={color} strokeWidth={1.4} strokeDasharray="6 4" />;
}

export default function FastIcaFixedPoint({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [src, setSrc] = useState<Src>('unif');
  const [contrast, setContrast] = useState<Contrast>('logcosh');
  const [theta0, setTheta0] = useState(100);
  const [logEta, setLogEta] = useState(0);
  const stepper = useStepper(T + 1, { interval: 650, startAtEnd: true });
  const narrow = useNarrow();
  const eta = Math.pow(10, logEta);
  const land = landscape(src, contrast);

  const run = useMemo(() => {
    const Z = DATA[src];
    const w0: [number, number] = [Math.cos(theta0 * DEG), Math.sin(theta0 * DEG)];
    const err = (w: [number, number]) => Math.min(...land.targets.map((t) => lineAngle(w, t)));
    const fp: [number, number][] = [w0];
    const gd: [number, number][] = [w0];
    for (let k = 0; k < T; k++) {
      fp.push(fixedPointStep(Z, fp[k], contrast));
      gd.push(gradientStep(Z, gd[k], contrast, eta));
    }
    const efp = fp.map(err);
    const egd = gd.map(err);
    const first = (e: number[]) => {
      const i = e.findIndex((v) => v < 1e-3);
      return i < 0 ? (en ? `more than ${T}` : `más de ${T}`) : String(i);
    };
    return { fp, gd, efp, egd, nfp: first(efp), ngd: first(egd) };
  }, [src, contrast, theta0, eta, land, en]);

  const s = stepper.step;
  const cE = useChart([0, T], [FLOOR, 2], 230, { l: 40, r: 10, t: 8, b: 24 });
  const ratio = s >= 2 && run.efp[s - 1] > 1e-9 ? run.efp[s] / run.efp[s - 1] : NaN;
  const stuck = run.egd[T] > 30;
  const fmtErr = (e: number) => (e < 1e-8 ? (en ? 'less than 10⁻⁸' : 'menos de 10⁻⁸') : num(e, e < 1e-3 ? 8 : 3));

  const msg = stuck
    ? (en ? `At $\\eta = ${num(eta, 2)}$, gradient ascent overshoots and ends in the middle direction (${num(run.egd[T], 0)}° from the sources), another stationary point. The fixed-point method has no step size to tune.` : `Con $\\eta = ${num(eta, 2)}$ el gradiente se pasa de largo y acaba en la dirección intermedia (a ${num(run.egd[T], 0)}° de las fuentes), que también es un punto estacionario. El punto fijo no tiene paso que ajustar.`)
    : (en ? `After ${s} steps, the fixed-point method is ${fmtErr(run.efp[s])}° from the sample fixed point and gradient ascent is ${fmtErr(run.egd[s])}° away. ${Number.isFinite(ratio) ? `The last fixed-point update multiplied the error by ${ratio < 0.001 ? ratio.toExponential(1) : num(ratio, 3)}.` : ''}` : `Tras ${s} pasos el punto fijo está a ${fmtErr(run.efp[s])}° del punto fijo de la muestra y el gradiente a ${fmtErr(run.egd[s])}°. ${Number.isFinite(ratio) ? `El último paso del punto fijo ha multiplicado el error por ${ratio < 0.001 ? ratio.toExponential(1) : num(ratio, 3)}.` : ''}`);

  return (
    <Widget locale={locale}
      onReset={() => {
        setSrc('unif');
        setContrast('logcosh');
        setTheta0(100);
        setLogEta(0);
        stepper.setStep(T);
        stepper.setPlaying(false);
      }}
      hint={en ? "Play the iterations. Change the starting point, nonlinearity, and gradient step size $\\eta$. The fixed-point method has no step size to tune." : "Reproduce las iteraciones. Cambia el punto de partida, la no linealidad y el paso $\\eta$ del gradiente: el punto fijo no tiene paso que ajustar."}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(k) => (en ? `iteration ${k}` : `iteración ${k}`)} />
          <Segmented
            label={en ? "Sources" : "Fuentes"}
            value={src}
            onChange={setSrc}
            options={[
              { value: 'unif', label: (en ? "Uniform" : 'Uniformes') },
              { value: 'lap', label: 'Laplace' },
            ]}
          />
          <Segmented
            label={en ? "Contrast $G$" : "Contraste $G$"}
            value={contrast}
            onChange={setContrast}
            options={[
              { value: 'logcosh', label: 'log cosh' },
              { value: 'kurt', label: (en ? "u⁴/4 (kurtosis)" : 'u⁴/4 (curtosis)') },
            ]}
          />
          <Slider label={en ? "Initial angle of $\\mathbf{w}$" : "Ángulo inicial de $\\mathbf{w}$"} value={theta0} min={0} max={179} step={1} onChange={setTheta0} format={(v) => `${v}°`} />
          <Slider label={en ? "Gradient step size $\\eta$" : "Paso del gradiente $\\eta$"} value={logEta} min={-1.5} max={1.5} step={0.05} onChange={setLogEta} format={(v) => num(Math.pow(10, v), 2)} color="var(--viz-1)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Steps to error < 0.001° (fixed point)" : "Pasos hasta error < 0.001°: punto fijo"} value={run.nfp} emphasis color="var(--viz-5)" />
          <Readout label={en ? "Steps to error < 0.001° (gradient)" : "Pasos hasta error < 0.001°: gradiente"} value={run.ngd} color="var(--viz-1)" />
          <Callout tone={stuck ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.85fr) minmax(0, 1.15fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$\\mathbf{w}$ on the unit circle" : "$\\mathbf{w}$ en la circunferencia unidad"} />
          </div>
          <Plot x={[-1.45, 1.45]} y={[-1.45, 1.45]} height={300} grid={false} axes={false} ticks={false} ariaLabel={en ? "Paths of w on the unit circle" : "Trayectorias de w sobre la circunferencia unidad"}>
            <Curve points={land.rose} color="var(--ink-3)" width={1.3} closed />
            <Curve points={Array.from({ length: 121 }, (_, i) => [r2(Math.cos((i * Math.PI) / 60)), r2(Math.sin((i * Math.PI) / 60))] as [number, number])} color="var(--viz-grid)" width={1} closed />
            {land.targets.map((t, i) => (
              <TargetLine key={i} w={t} color={i === 0 ? 'var(--viz-2)' : 'var(--viz-3)'} />
            ))}
            <Track pts={run.gd} color="var(--viz-1)" upto={s} />
            <Track pts={run.fp} color="var(--viz-5)" upto={s} />
          </Plot>
          <Legend
            items={[
              { label: (en ? "fixed point" : 'punto fijo'), color: 'var(--viz-5)', kind: 'dot' },
              { label: (en ? "gradient" : 'gradiente'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? "contrast by direction" : 'contraste según la dirección'), color: 'var(--ink-3)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Angular error in degrees by iteration (log scale)' : 'Error angular en grados (escala logarítmica) frente a la iteración'}</div>
          <ChartFrame c={cE} xTicks={[0, 5, 10, 15, 20, 25, 30]} yTicks={[2, 0, -2, -4, -6, -8]} fmtY={pow10} ariaLabel={en ? "Angular error by iteration for both methods" : "Error angular frente a la iteración para los dos métodos"}>
            <path d={pathOf(run.egd.map((e, i) => [i, lg(e)] as [number, number]), cE.sx, cE.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={1.2} strokeOpacity={0.35} />
            <path d={pathOf(run.efp.map((e, i) => [i, lg(e)] as [number, number]), cE.sx, cE.sy)} fill="none" stroke="var(--viz-5)" strokeWidth={1.2} strokeOpacity={0.35} />
            <path d={pathOf(run.egd.slice(0, s + 1).map((e, i) => [i, lg(e)] as [number, number]), cE.sx, cE.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
            <path d={pathOf(run.efp.slice(0, s + 1).map((e, i) => [i, lg(e)] as [number, number]), cE.sx, cE.sy)} fill="none" stroke="var(--viz-5)" strokeWidth={2.4} />
            <circle cx={cE.sx(s)} cy={cE.sy(lg(run.egd[s]))} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <circle cx={cE.sx(s)} cy={cE.sy(lg(run.efp[s]))} r={4.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.72rem', color: 'var(--ink-3)', margin: '0.2rem 0 0 0.25rem' }}>
            {en ? 'Errors below 10⁻⁸ degrees are plotted at the bottom of the chart.' : 'Los errores por debajo de 10⁻⁸ grados se dibujan en el suelo del gráfico.'}
          </div>
        </div>
      </div>
    </Widget>
  );
}
