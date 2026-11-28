import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, FunctionGraph, PointMark, Toggle, Readout, Legend, ControlGroup, Callout, RichText, num, type Vec2 } from '@/widgets/kit';
import { fitL1, fitL2, fitLinf } from './lib';

/*
  Interactivo extra de m06-l04: tres normas, tres rectas.
  Pregunta: ¿qué cambia cuando el residuo se mide con ℓ2, ℓ1 o ℓ∞, y qué tiene que ver con los vértices de un LP?
  El lector arrastra los puntos (y activa o desactiva un atípico). La recta ℓ2 se mueve con todos los datos, la ℓ1
  apenas reacciona (pasa por dos puntos: es un vértice del LP) y la ℓ∞ queda secuestrada por el peor punto (la banda
  se apoya en tres puntos). Las tres se calculan exactamente, sin iteraciones.
*/

const BASE: Vec2[] = [
  [0.6, 1.5],
  [1.6, 1.7],
  [2.6, 3.1],
  [3.5, 3.0],
  [4.6, 4.2],
  [5.6, 4.7],
  [6.5, 5.2],
  [7.6, 6.4],
];
const OUTLIER: Vec2 = [9.2, 1.4];
const C2 = 'var(--viz-1)';
const C1 = 'var(--viz-3)';
const CI = 'var(--viz-2)';

export default function NormFitLines({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [pts, setPts] = useState<Vec2[]>([...BASE]);
  const [out, setOut] = useState<Vec2>(OUTLIER);
  const [withOut, setWithOut] = useState(true);
  const [show, setShow] = useState({ l2: true, l1: true, li: true });

  const all = useMemo<Vec2[]>(() => (withOut ? [...pts, out] : pts), [pts, out, withOut]);
  const f2 = useMemo(() => fitL2(all), [all]);
  const f1 = useMemo(() => fitL1(all), [all]);
  const fi = useMemo(() => fitLinf(all), [all]);

  const clamp = (p: Vec2): Vec2 => [Math.max(0, Math.min(10, p[0])), Math.max(-0.5, Math.min(9.5, p[1]))];
  const maxRes = (a: number, b: number) => Math.max(...all.map((p) => Math.abs(p[1] - a * p[0] - b)));
  const line = (a: number, b: number) => (x: number) => a * x + b;

  const reset = () => {
    setPts([...BASE]);
    setOut(OUTLIER);
    setWithOut(true);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Drag any point. Move the outlier: which line follows it and which barely moves?' : 'Arrastra cualquier punto. Prueba a mover el atípico: ¿qué recta se deja arrastrar y cuál ni se inmuta?'}
      controls={
        <>
          <ControlGroup title={en ? 'Data' : 'Datos'}>
            <Toggle label={en ? 'Include the outlier' : 'Incluir el punto atípico'} checked={withOut} onChange={setWithOut} />
          </ControlGroup>
          <ControlGroup title={en ? 'Lines' : 'Rectas'}>
            <Toggle label={en ? 'ℓ2 (least squares)' : 'ℓ2 (mínimos cuadrados)'} checked={show.l2} onChange={(v) => setShow((s) => ({ ...s, l2: v }))} color={C2} />
            <Toggle label={en ? 'ℓ1 (sum of residuals)' : 'ℓ1 (suma de residuos)'} checked={show.l1} onChange={(v) => setShow((s) => ({ ...s, l1: v }))} color={C1} />
            <Toggle label={en ? 'ℓ∞ (maximum residual)' : 'ℓ∞ (residuo máximo)'} checked={show.li} onChange={(v) => setShow((s) => ({ ...s, li: v }))} color={CI} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'ℓ2: slope, intercept' : 'ℓ2: pendiente, ordenada'} value={`${num(f2.a, 2)},  ${num(f2.b, 2)}`} color={C2} />
          <Readout label={en ? 'ℓ1: slope, intercept' : 'ℓ1: pendiente, ordenada'} value={`${num(f1.a, 2)},  ${num(f1.b, 2)}`} color={C1} />
          <Readout label={en ? 'ℓ∞: slope, intercept' : 'ℓ∞: pendiente, ordenada'} value={`${num(fi.a, 2)},  ${num(fi.b, 2)}`} color={CI} />
          <Readout label={en ? 'Maximum ℓ1 residual' : 'Residuo máximo de ℓ1'} value={num(maxRes(f1.a, f1.b), 2)} />
          <Readout label={en ? 'Points on the ℓ1 line' : 'Puntos sobre la recta ℓ1'} value={String(f1.active.length)} />
          <Readout label={en ? 'Points on the ℓ∞ band' : 'Puntos en la banda ℓ∞'} value={String(fi.active.length)} />
        </>
      }
    >
      <Plot x={[0, 10]} y={[-0.5, 9.5]} equal={false} height={380} grid="major" xStep={2} yStep={2} ariaLabel={en ? 'Points and fitting lines in ℓ2, ℓ1 and ℓ∞ norms' : 'Puntos y rectas de ajuste en normas ℓ2, ℓ1 y ℓ∞'}>
        {show.li && (
          <>
            <FunctionGraph f={line(fi.a, fi.b + fi.cost)} color={CI} width={1.25} dashed opacity={0.7} domain={[0, 10]} />
            <FunctionGraph f={line(fi.a, fi.b - fi.cost)} color={CI} width={1.25} dashed opacity={0.7} domain={[0, 10]} />
            <FunctionGraph f={line(fi.a, fi.b)} color={CI} width={2.75} domain={[0, 10]} />
          </>
        )}
        {show.l2 && <FunctionGraph f={line(f2.a, f2.b)} color={C2} width={2.75} domain={[0, 10]} />}
        {show.l1 && <FunctionGraph f={line(f1.a, f1.b)} color={C1} width={2.75} domain={[0, 10]} />}
        {show.li && fi.active.map((k) => <PointMark key={`b${k}`} at={all[k]} color={CI} r={14} hollow />)}
        {show.l1 && f1.active.map((k) => <PointMark key={`a${k}`} at={all[k]} color={C1} r={10} hollow />)}
        {pts.map((p, i) => (
          <Draggable key={i} value={p} onChange={(q) => setPts((prev) => prev.map((v, k) => (k === i ? clamp(q) : v)))} color="var(--ink-2)" r={6} name={`${en ? 'point' : 'punto'} ${i + 1}`} />
        ))}
        {withOut && <Draggable value={out} onChange={(q) => setOut(clamp(q))} color="var(--viz-8)" r={7} name={en ? 'outlier' : 'punto atípico'} />}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'ℓ2: minimizes $\\sum r_i^2$' : 'ℓ2: minimiza $\\sum r_i^2$', color: C2, kind: 'line' },
            { label: en ? 'ℓ1: minimizes $\\sum\\abs{r_i}$' : 'ℓ1: minimiza $\\sum\\abs{r_i}$', color: C1, kind: 'line' },
            { label: en ? 'ℓ∞: minimizes $\\max\\abs{r_i}$ (dashed band)' : 'ℓ∞: minimiza $\\max\\abs{r_i}$ (banda discontinua)', color: CI, kind: 'dash' },
            { label: en ? 'data point' : 'dato', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
      {f1.active.length === 2 && fi.active.length >= 3 && (
        <Callout tone="info">
          <RichText text={en ? String.raw`Both LP fits land on vertices: the $\ell_1$ line passes exactly through two data points and the $\ell_\infty$ band is supported by three.` : String.raw`Los dos ajustes que son LP caen en vértices: la recta $\ell_1$ pasa exactamente por dos datos y la banda $\ell_\infty$ se apoya en tres.`} />
        </Callout>
      )}
    </Widget>
  );
}
