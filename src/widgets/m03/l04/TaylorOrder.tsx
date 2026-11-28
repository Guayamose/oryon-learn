import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  PointMark,
  Segment,
  Draggable,
  Slider,
  Select,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  Player,
  useNarrow,
  num,
  ROLE,
} from '@/widgets/kit';
import { fval, horner, taylorCoeffs, sci, tn, VBand, LogGrid, panelTitle, useStepperFrom, type FnId } from './lib';

/*
  Interactivo 1 de m03-l04: subir el orden de Taylor.
  Pregunta: ¿mejora siempre el polinomio de Taylor al subir el orden? ¿Dónde?
  El usuario elige función y centro (arrastrando el punto sobre la gráfica) y sube el orden n (o lo reproduce).
  Arriba, f y Tₙ con el intervalo real de convergencia sombreado. Abajo, log₁₀|f − Tₙ| a lo largo de la recta:
  con exp y sin el error baja en todas partes; con ln(1 + x) y 1/(1 + x²) solo dentro del intervalo; con e^{−1/x²}
  centrada en 0 no baja en ningún punto, porque su serie de Taylor es idénticamente cero.
*/

type Opt = FnId & ('exp' | 'sin' | 'log1p' | 'runge' | 'flat');

interface Spec {
  label: string;
  tex: string;
  x: [number, number];
  y: [number, number];
  a0: number;
  aRange: [number, number];
  /** radio de convergencia de la serie centrada en a */
  radius: (a: number) => number;
}

const SPECS: Record<Opt, Spec> = {
  exp: { label: 'eˣ', tex: 'e^x', x: [-4, 3], y: [-1.5, 8], a0: 0, aRange: [-3, 2.5], radius: () => Infinity },
  sin: { label: 'sen x', tex: '\\sin x', x: [-9, 9], y: [-2.6, 2.6], a0: 0, aRange: [-6, 6], radius: () => Infinity },
  log1p: { label: 'ln(1 + x)', tex: '\\ln(1 + x)', x: [-1.4, 3.6], y: [-3, 2.4], a0: 0, aRange: [-0.7, 2.5], radius: (a) => a + 1 },
  runge: { label: '1/(1 + x²)', tex: '\\dfrac{1}{1 + x^2}', x: [-3.5, 3.5], y: [-0.9, 1.9], a0: 0, aRange: [-2.5, 2.5], radius: (a) => Math.hypot(a, 1) },
  flat: { label: 'e^(−1/x²)', tex: 'e^{-1/x^2}', x: [-3.2, 3.2], y: [-0.45, 1.25], a0: 0, aRange: [-2.5, 2.5], radius: (a) => (a === 0 ? Infinity : Math.abs(a)) },
};
const ORDER: Opt[] = ['exp', 'sin', 'log1p', 'runge', 'flat'];
const NMAX = 30;
const N0 = 8;
const FC = ROLE.truth;
const TC = ROLE.u;
const EC = ROLE.w;

/** Tₙ en forma legible: primeros términos en potencias de (x − a). */
function polyTex(c: number[], n: number, a: number): string {
  const h = Math.abs(a) < 1e-9 ? 'x' : `(x ${a > 0 ? '-' : '+'} ${tn(Math.abs(a)).replace(/\.?0+$/, '')})`;
  const MAXT = Math.abs(a) < 1e-9 ? 4 : 3;
  const parts: string[] = [];
  let shown = 0;
  for (let k = 0; k <= n && shown < MAXT; k++) {
    if (Math.abs(c[k]) < 1e-12) continue;
    const mag = Math.abs(c[k]);
    const trim = (s: string) => s.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
    const coef = k === 0 ? trim(tn(mag, 3)) : Math.abs(mag - 1) < 1e-9 ? '' : trim(tn(mag, 3));
    const pw = k === 0 ? '' : k === 1 ? h : `${h}^{${k}}`;
    parts.push(`${parts.length === 0 ? (c[k] < 0 ? '-' : '') : c[k] < 0 ? ' - ' : ' + '}${coef}${pw}`);
    shown++;
  }
  if (parts.length === 0) return `T_{${n}}(x) = 0`;
  let rest = false;
  for (let k = 0, s = 0; k <= n; k++) if (Math.abs(c[k]) >= 1e-12 && ++s > MAXT) rest = true;
  return `T_{${n}}(x) = ${parts.join('')}${rest ? ' + \\cdots' : ''}`;
}

export default function TaylorOrder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fn, setFn] = useState<Opt>('runge');
  const [a, setA] = useState(0);
  const stepper = useStepperFrom(NMAX + 1, N0, 380);
  const order = stepper.step;
  const narrow = useNarrow();
  const S = SPECS[fn];

  const c = useMemo(() => taylorCoeffs(fn, a, NMAX), [fn, a]);
  const T = (x: number) => horner(c, x - a, order);
  const f = (x: number) => fval(fn, x);
  const R = S.radius(a);
  const lo = Math.max(S.x[0], a - R);
  const hi = Math.min(S.x[1], a + R);
  const fa = f(a);

  // error en escala logarítmica
  const errF = (x: number) => {
    const fx = f(x);
    if (!Number.isFinite(fx)) return NaN;
    const e = Math.abs(fx - T(x));
    return e === 0 ? -17 : Math.max(-17, Math.log10(e));
  };
  const probes = useMemo(() => {
    const pIn = Number.isFinite(R) ? a + 0.6 * R : a + 1.5;
    const pOut = Number.isFinite(R) ? a + 1.3 * R : NaN;
    return { pIn, pOut };
  }, [a, R]);
  const eIn = Math.abs(f(probes.pIn) - T(probes.pIn));
  const eOut = Number.isFinite(probes.pOut) ? Math.abs(f(probes.pOut) - T(probes.pOut)) : NaN;

  const status = (() => {
    if (fn === 'flat' && a === 0)
      return { tone: 'warn' as const, text: en ? 'Every derivative of $e^{-1/x^2}$ at 0 vanishes: $T_n \\equiv 0$ for all $n$ and error is the function itself. The series converges everywhere, but to 0, not $f$.' : 'Todas las derivadas de $e^{-1/x^2}$ en 0 son nulas: $T_n \\equiv 0$ para todo $n$ y el error es la propia función. La serie converge en toda la recta, pero a 0, no a $f$.' };
    if (fn === 'flat') return { tone: 'info' as const, text: en ? `Centered at $a \\neq 0$, the series converges to $f$ only for $|x - a| < |a|$: the radius is distance to 0, where $e^{-1/z^2}$ has an essential singularity in $\\mathbb{C}$.` : `Centrada en $a \\neq 0$ la serie converge a $f$, pero solo en $|x - a| < |a|$: el radio es la distancia al 0, donde $e^{-1/z^2}$ tiene una singularidad esencial en $\\mathbb{C}$.` };
    if (!Number.isFinite(R)) return { tone: 'good' as const, text: en ? 'Infinite radius: increasing order improves approximation on any bounded interval, though points farther from the center need higher order.' : 'Radio infinito: subir el orden mejora la aproximación en cualquier intervalo acotado, aunque cuanto más lejos del centro, más orden hace falta.' };
    return { tone: 'info' as const, text: en ? `Radius $R = ${tn(R)}$: inside $(a - R, a + R)$ error falls as $n$ grows; outside it grows without bound even where $f$ is perfectly smooth.` : `Radio $R = ${tn(R)}$: dentro de $(a - R, a + R)$ el error baja al subir $n$; fuera crece sin límite, aunque $f$ sea perfectamente suave allí.` };
  })();

  const setOrder = (v: number) => {
    stepper.setPlaying(false);
    stepper.setStep(v);
  };
  const changeFn = (v: Opt) => {
    setFn(v);
    setA(SPECS[v].a0);
  };
  const plotH = narrow ? 230 : 290;
  const errH = narrow ? 150 : 170;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setFn('runge');
        setA(0);
        stepper.setPlaying(false);
        stepper.setStep(N0);
      }}
      hint={en ? 'Increase order $n$ or press play. Drag the black point to change center $a$.' : 'Sube el orden $n$ o pulsa reproducir. Arrastra el punto negro para cambiar el centro $a$.'}
      controls={
        <>
          <Select label={en ? 'Function' : 'Función'} value={fn} options={ORDER.map((id) => ({ value: id, label: en ? SPECS[id].label.replace('sen ', 'sin ') : SPECS[id].label }))} onChange={(v) => changeFn(v as Opt)} />
          <Slider label={en ? 'Order $n$' : 'Orden $n$'} value={order} min={0} max={NMAX} step={1} onChange={setOrder} format={(v) => String(v)} color={TC} />
          <Player locale={locale} stepper={stepper} label={(s) => `n = ${s}`} />
          <Slider label={en ? 'Center $a$' : 'Centro $a$'} value={a} min={S.aRange[0]} max={S.aRange[1]} step={0.01} onChange={setA} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`f(x) = ${S.tex}`} />
          <LiveTex tex={polyTex(c, order, a)} />
          <Readout label={en ? 'Convergence radius $R$' : 'Radio de convergencia $R$'} value={Number.isFinite(R) ? num(R, 3) : '∞'} emphasis />
          <Readout label={`${en ? 'Error at' : 'Error en'} $x = ${tn(probes.pIn)}$ ${Number.isFinite(R) ? (en ? '(inside)' : '(dentro)') : ''}`} value={sci(eIn)} color={EC} />
          {Number.isFinite(probes.pOut) && <Readout label={`${en ? 'Error at' : 'Error en'} $x = ${tn(probes.pOut)}$ ${en ? '(outside)' : '(fuera)'}`} value={sci(eOut)} color={EC} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `$f$ and its Taylor polynomial $T_{${order}}$ centered at $a = ${tn(a)}$` : `$f$ y su polinomio de Taylor $T_{${order}}$ centrado en $a = ${tn(a)}$`} />
        </div>
        <Plot x={S.x} y={S.y} equal={false} height={plotH} grid="major" margin={{ left: 30, bottom: 22, top: 6, right: 6 }} ariaLabel={en ? 'Function and Taylor polynomial' : 'Función y polinomio de Taylor'}>
          {Number.isFinite(R) && <VBand a={lo} b={hi} color={TC} opacity={0.08} />}
          {Number.isFinite(R) && a - R > S.x[0] && <Segment from={[a - R, S.y[0]]} to={[a - R, S.y[1]]} color={TC} width={1} dashed opacity={0.6} />}
          {Number.isFinite(R) && a + R < S.x[1] && <Segment from={[a + R, S.y[0]]} to={[a + R, S.y[1]]} color={TC} width={1} dashed opacity={0.6} />}
          <FunctionGraph f={f} color={FC} width={2.25} samples={500} domain={fn === 'log1p' ? [-0.999, S.x[1]] : undefined} />
          <FunctionGraph f={T} color={TC} width={2.5} samples={500} />
          <PointMark at={[probes.pIn, f(probes.pIn)]} color={EC} r={4} />
          {Number.isFinite(probes.pOut) && probes.pOut < S.x[1] && <PointMark at={[probes.pOut, f(probes.pOut)]} color={EC} r={4} />}
          <Draggable
            value={[a, fa]}
            onChange={(p) => setA(Math.round(Math.min(S.aRange[1], Math.max(S.aRange[0], p[0])) * 100) / 100)}
            constrain={(p) => {
              const x = Math.min(S.aRange[1], Math.max(S.aRange[0], p[0]));
              return [x, f(x)];
            }}
            color="var(--ink)"
            r={6.5}
            label="a"
            labelOffset={[8, -22]}
            name={en ? 'expansion center' : 'centro del desarrollo'}
          />
        </Plot>
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
          <RichText text={en ? 'Error $|f(x) - T_n(x)|$ on logarithmic scale' : 'Error $|f(x) - T_n(x)|$ en escala logarítmica'} />
        </div>
        <Plot x={S.x} y={[-17, 3]} equal={false} height={errH} grid={false} ticks={false} axes={false} margin={{ left: 30, bottom: 6, top: 6, right: 6 }} ariaLabel={en ? 'Error on logarithmic scale' : 'Error en escala logarítmica'}>
          {Number.isFinite(R) && <VBand a={lo} b={hi} color={TC} opacity={0.08} />}
          <LogGrid />
          {Number.isFinite(R) && a - R > S.x[0] && <Segment from={[a - R, -17]} to={[a - R, 3]} color={TC} width={1} dashed opacity={0.6} />}
          {Number.isFinite(R) && a + R < S.x[1] && <Segment from={[a + R, -17]} to={[a + R, 3]} color={TC} width={1} dashed opacity={0.6} />}
          <FunctionGraph f={errF} color={EC} width={2} samples={500} domain={fn === 'log1p' ? [-0.995, S.x[1]] : undefined} />
          <Segment from={[a, -17]} to={[a, 3]} color="var(--ink-3)" width={1} dashed />
          <PointMark at={[probes.pIn, errF(probes.pIn)]} color={EC} r={4} />
          {Number.isFinite(probes.pOut) && probes.pOut < S.x[1] && <PointMark at={[probes.pOut, Math.min(2.6, errF(probes.pOut))]} color={EC} r={4} />}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$f$', color: FC, kind: 'line' },
            { label: `$T_{${order}}$`, color: TC, kind: 'line' },
            { label: en ? 'convergence interval $(a - R, a + R)$' : 'intervalo de convergencia $(a - R, a + R)$', color: TC, kind: 'dash' },
            { label: en ? 'error and test points' : 'error y puntos de prueba', color: EC, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
