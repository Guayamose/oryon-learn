import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Draggable,
  FunctionGraph,
  Parametric,
  Polygon,
  PointMark,
  Segment,
  Slider,
  Select,
  Toggle,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  ControlGroup,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { charRoots, iterate2, cabs, cfmt, tn, bigFmt, PlotText } from './lib';

/*
  Interactivo 3 de m01-l12: raíces características y comportamiento.
  Pregunta: en a_n = c₁a_{n−1} + c₂a_{n−2}, ¿qué decide si la sucesión crece, se apaga, oscila o lleva un factor n?
  Izquierda: el plano de parámetros (c₁, c₂) con un punto arrastrable, la parábola c₁² + 4c₂ = 0 (raíz doble; por debajo,
  raíces complejas) y el triángulo de estabilidad (ambas raíces dentro del círculo unidad). Centro: las raíces del
  polinomio x² − c₁x − c₂ en el plano complejo con el círculo unidad. Abajo: la sucesión a_0..a_N como tallos y, en
  discontinua, el término dominante de la forma cerrada. El conmutador divide por ρⁿ (ρ = mayor módulo): lo que queda
  es una constante (raíz dominante simple), una oscilación acotada (par complejo) o una recta α + βn (raíz doble).
*/

const N = 24;
type Preset = 'fib' | 'amort' | 'periodo' | 'doble' | 'dobleCrece' | 'negativa' | 'espiral' | 'libre';
const PRESETS: Record<Exclude<Preset, 'libre'>, { c1: number; c2: number; label: string }> = {
  fib: { c1: 1, c2: 1, label: 'Fibonacci: (1, 1)' },
  amort: { c1: 1, c2: -0.64, label: 'Oscilación amortiguada' },
  periodo: { c1: 1, c2: -1, label: 'Periódica: (1, −1)' },
  doble: { c1: 1, c2: -0.25, label: 'Raíz doble 0.5' },
  dobleCrece: { c1: 2.2, c2: -1.21, label: 'Raíz doble 1.1' },
  negativa: { c1: -1, c2: 0.75, label: 'Dominante negativa' },
  espiral: { c1: 2, c2: -2, label: 'Espiral: raíces 1 ± i' },
};
const ROOT = ROLE.w;
const PT = ROLE.u;
const SEQ = ROLE.u;
const TRI: Vec2[] = [
  [-2, -1],
  [2, -1],
  [0, 1],
];

export default function CharacteristicRoots({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [c1, setC1] = useState(1);
  const [c2, setC2] = useState(1);
  const [a0, setA0] = useState(1);
  const [a1, setA1] = useState(1);
  const [norm, setNorm] = useState(false);
  const [preset, setPreset] = useState<Preset>('fib');
  const narrow = useNarrow();

  const roots = useMemo(() => charRoots(c1, c2), [c1, c2]);
  const seq = useMemo(() => iterate2(c1, c2, a0, a1, N), [c1, c2, a0, a1]);
  const m1 = cabs(roots.r1);
  const m2 = cabs(roots.r2);
  const rho = Math.max(m1, m2);

  // forma cerrada
  const closed = useMemo(() => {
    const { kind, r1, r2 } = roots;
    if (kind === 'double') {
      const r = r1[0];
      if (Math.abs(r) < 1e-12) return { tex: 'a_n = 0 \\ (n \\ge 2)', dom: (_t: number) => 0, env: false };
      const al = a0;
      const be = a1 / r - a0;
      return {
        tex: `a_n = \\big(${lin([[al, ''], [be, 'n']])}\\big)\\,(${tn(r, 3)})^n`,
        dom: (t: number) => (al + be * t) * (r > 0 ? r ** t : Math.abs(r) ** t),
        env: r < 0,
      };
    }
    if (kind === 'complex') {
      const th = Math.atan2(r1[1], r1[0]);
      const A = a0;
      const B = (a1 / rho - a0 * Math.cos(th)) / Math.sin(th);
      const amp = Math.hypot(A, B);
      return {
        tex: `a_n = ${tn(rho, 3)}^n\\big(${lin([[A, `\\cos(${tn(th, 3)}\\,n)`], [B, `\\sin(${tn(th, 3)}\\,n)`]])}\\big)`,
        dom: (t: number) => amp * rho ** t,
        env: true,
      };
    }
    const x1 = r1[0];
    const x2 = r2[0];
    const al1 = (a1 - x2 * a0) / (x1 - x2);
    const al2 = (x1 * a0 - a1) / (x1 - x2);
    return {
      tex: `a_n = ${lin([[al1, `(${tn(x1, 3)})^n`], [al2, Math.abs(x2) < 5e-4 ? '0^n' : `(${tn(x2, 3)})^n`]], 3)}`,
      dom: (t: number) => al1 * (x1 >= 0 ? x1 ** t : Math.abs(x1) ** t),
      env: x1 < 0,
      al1,
    };
  }, [roots, a0, a1, rho]);

  const scale = (t: number) => (norm && rho > 1e-9 ? rho ** t : 1);
  const vals = seq.map((v, i) => v / scale(i));
  const domVals = Array.from({ length: N + 1 }, (_, i) => closed.dom(i) / scale(i));
  const yAbs = Math.max(1e-9, ...vals.map(Math.abs), ...domVals.map(Math.abs).map((v) => (Number.isFinite(v) ? v : 0)));
  const yMax = yAbs * 1.12;
  const yMin = Math.min(...vals, ...(closed.env ? domVals.map((v) => -Math.abs(v)) : domVals)) < 0 ? -yMax : -yMax * 0.08;

  const applyPreset = (p: Preset) => {
    setPreset(p);
    if (p === 'libre') return;
    setC1(PRESETS[p].c1);
    setC2(PRESETS[p].c2);
  };
  const reset = () => {
    applyPreset('fib');
    setA0(1);
    setA1(1);
    setNorm(false);
  };

  const constrain = (p: Vec2): Vec2 => {
    let x = Math.max(-2.5, Math.min(2.5, Math.round(p[0] * 100) / 100));
    let y = Math.max(-2, Math.min(2, Math.round(p[1] * 100) / 100));
    if (Math.abs(x * x + 4 * y) < 0.06) y = -(x * x) / 4; // imán sobre la parábola de la raíz doble
    return [x, y];
  };

  // mensaje del régimen
  const status = (() => {
    const { kind, r1 } = roots;
    if (kind === 'double') {
      return { tone: 'info' as const, text: en ? `Double root $r = ${tn(r1[0], 3)}$: the solution is $(\\alpha + \\beta n)\\,r^n$. Enable “divide by $\\rho^n$” to see the line $\\alpha + \\beta n$.` : `Raíz doble $r = ${tn(r1[0], 3)}$: la solución es $(\\alpha + \\beta n)\\,r^n$. Activa «dividir por $\\rho^n$» y verás la recta $\\alpha + \\beta n$.` };
    }
    if (kind === 'complex') {
      const th = Math.atan2(r1[1], r1[0]);
      const per = (2 * Math.PI) / th;
      const where = rho < 1 - 1e-9 ? (en ? 'decays' : 'se apaga') : rho > 1 + 1e-9 ? (en ? 'grows' : 'crece') : en ? 'neither grows nor decays' : 'ni crece ni se apaga';
      return { tone: 'info' as const, text: en ? `Complex pair with modulus $\\rho = ${tn(rho, 3)}$ and argument $\\theta = ${tn((th * 180) / Math.PI, 1)}°$: the sequence oscillates with period $2\\pi/\\theta \\approx ${tn(per, 2)}$ steps and ${where}.` : `Par complejo de módulo $\\rho = ${tn(rho, 3)}$ y argumento $\\theta = ${tn((th * 180) / Math.PI, 1)}°$: la sucesión oscila con periodo $2\\pi/\\theta \\approx ${tn(per, 2)}$ pasos y ${where}.` };
    }
    if (Math.abs(m1 - m2) < 1e-9) return { tone: 'warn' as const, text: en ? 'Two real roots have equal modulus and opposite signs: neither dominates, and even and odd terms follow different laws.' : 'Dos raíces reales del mismo módulo y signo opuesto: ninguna domina y los términos pares e impares siguen leyes distintas.' };
    const dom = roots.r1[0];
    if (rho < 1) return { tone: 'good' as const, text: en ? 'Both roots are inside the unit circle: $a_n \\to 0$ for any initial values.' : 'Las dos raíces están dentro del círculo unidad: $a_n \\to 0$ desde cualesquiera valores iniciales.' };
    return {
      tone: 'info' as const,
      text: en ? `The dominant root $r_1 = ${tn(dom, 3)}$ governs: $a_{n+1}/a_n \\to r_1$${dom < 0 ? ' and the sign alternates at each step' : ''}.` : `La raíz dominante $r_1 = ${tn(dom, 3)}$ gobierna: $a_{n+1}/a_n \\to r_1$${dom < 0 ? ' y el signo alterna en cada paso' : ''}.`,
    };
  })();

  const ratio = seq[N - 1] !== 0 ? seq[N] / seq[N - 1] : NaN;
  const plotH = narrow ? 230 : 290;
  const al1 = 'al1' in closed ? (closed.al1 as number) : null;
  const killed = roots.kind === 'real' && al1 !== null && Math.abs(al1) < 1e-9;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Drag the point $(c_1, c_2)$ across the parabola and in and out of the triangle; observe the roots and sequence.' : 'Arrastra el punto $(c_1, c_2)$: cruza la parábola, entra y sal del triángulo, y mira las raíces y la sucesión.'}
      controls={
        <>
          <Select label={en ? 'Case' : 'Caso'} value={preset} onChange={applyPreset} options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k as Preset, label: en ? v.label.replace('Oscilación amortiguada', 'Damped oscillation').replace('Periódica', 'Periodic').replace('Raíz doble', 'Double root').replace('Dominante negativa', 'Negative dominant root').replace('Espiral: raíces', 'Spiral: roots') : v.label })), { value: 'libre', label: en ? 'Custom' : 'Libre' }]} />
          <ControlGroup title={en ? 'Coefficients' : 'Coeficientes'}>
            <Slider label="$c_1$" value={c1} min={-2.5} max={2.5} step={0.01} onChange={(v) => { setC1(v); setPreset('libre'); }} format={(v) => tn(v, 2)} />
            <Slider label="$c_2$" value={c2} min={-2} max={2} step={0.01} onChange={(v) => { setC2(v); setPreset('libre'); }} format={(v) => tn(v, 2)} />
          </ControlGroup>
          <ControlGroup title={en ? 'Initial values' : 'Valores iniciales'}>
            <Slider label="$a_0$" value={a0} min={-3} max={3} step={0.1} onChange={setA0} format={(v) => tn(v, 1)} />
            <Slider label="$a_1$" value={a1} min={-3} max={3} step={0.1} onChange={setA1} format={(v) => tn(v, 1)} />
          </ControlGroup>
          <Toggle label={en ? 'Divide by $\\rho^n$' : 'Dividir por $\\rho^n$'} checked={norm} onChange={setNorm} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={recTex(c1, c2)} />
          <Readout label="$r_1$, $|r_1|$" value={`${cfmt(roots.r1, 3)},  ${m1.toFixed(3)}`} color={ROOT} />
          <Readout label="$r_2$, $|r_2|$" value={`${cfmt(roots.r2, 3)},  ${m2.toFixed(3)}`} color={ROOT} />
          <Readout label={`$a_{${N}}$`} value={bigFmt(seq[N])} />
          {roots.kind === 'real' && Math.abs(m1 - m2) > 1e-9 && <Readout label={`$a_{${N}}/a_{${N - 1}}$ ${en ? 'versus' : 'frente a'} $r_1$`} value={`${Number.isFinite(ratio) ? ratio.toFixed(4).replace('-', '−') : en ? 'n/a' : 'n/d'}  vs  ${roots.r1[0].toFixed(4).replace('-', '−')}`} emphasis />}
          <LiveTex tex={closed.tex} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
          {killed && (
            <Callout tone="warn">
              <RichText text={en ? 'The initial values cancel the coefficient of $r_1$: the sequence follows $r_2$, although any rounding error would awaken $r_1$.' : 'Los valores iniciales anulan el coeficiente de $r_1$: la sucesión sigue a $r_2$, aunque cualquier error de redondeo despertaría a $r_1$.'} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' }}>
            <RichText text={en ? 'Parameters $(c_1, c_2)$' : 'Parámetros $(c_1, c_2)$'} />
          </div>
          <Plot x={[-2.6, 2.6]} y={[-2.1, 2.1]} equal={false} height={plotH} grid="major" margin={{ left: 22, bottom: 20, top: 6, right: 6 }} ariaLabel={en ? 'Parameter plane c1, c2' : 'Plano de parámetros c1, c2'} xLabel="c₁" yLabel="c₂">
            <Polygon points={TRI} fill="var(--viz-3)" fillOpacity={0.14} stroke="var(--viz-3)" width={1.25} />
            <Parametric f={(t) => [t, -(t * t) / 4]} t={[-2.6, 2.6]} color="var(--ink-2)" width={1.5} dashed />
            <PlotText at={[0, -1.55]} style={{ fontSize: 11 }}>{en ? 'complex roots' : 'raíces complejas'}</PlotText>
            <PlotText at={[1.55, 1.55]} style={{ fontSize: 11 }}>{en ? 'real' : 'reales'}</PlotText>
            <PlotText at={[0, -0.55]} style={{ fontSize: 10.5, fill: 'var(--viz-3)' }}>|r| &lt; 1</PlotText>
            <Draggable
              value={[c1, c2]}
              onChange={(p) => {
                setC1(p[0]);
                setC2(p[1]);
                setPreset('libre');
              }}
              constrain={constrain}
              color={PT}
              r={7}
              name={en ? 'coefficients c1, c2' : 'coeficientes c1, c2'}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' }}>
            <RichText text={en ? 'Roots of $x^2 - c_1 x - c_2$' : 'Raíces de $x^2 - c_1 x - c_2$'} />
          </div>
          <Plot x={[-2.4, 2.4]} y={[-2.1, 2.1]} height={plotH} grid="major" margin={{ left: 22, bottom: 20, top: 6, right: 6 }} ariaLabel={en ? 'Characteristic roots in the complex plane' : 'Raíces características en el plano complejo'} xLabel="Re" yLabel="Im">
            <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} color="var(--viz-3)" width={1.5} />
            {rho > 0.05 && Math.abs(rho - 1) > 0.02 && <Parametric f={(t) => [rho * Math.cos(t), rho * Math.sin(t)]} color={ROOT} width={1} dashed opacity={0.6} />}
            {roots.kind === 'complex' && <Segment from={[roots.r1[0], roots.r1[1]]} to={[roots.r2[0], roots.r2[1]]} color="var(--ink-3)" width={1} dashed />}
            {roots.kind === 'double' && <PointMark at={[roots.r1[0], 0]} color={ROOT} r={11} hollow />}
            <PointMark at={[roots.r1[0], roots.r1[1]]} color={ROOT} r={6.5} label={roots.kind === 'double' ? 'r' : 'r_1'} labelOffset={[0, -18]} />
            {roots.kind !== 'double' && <PointMark at={[roots.r2[0], roots.r2[1]]} color={ROOT} r={6.5} label="r_2" labelOffset={[0, roots.r2[1] < 0 ? 18 : -18]} />}
          </Plot>
        </div>
      </div>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.25rem 0.25rem' }}>
        <RichText text={en ? (norm ? `The sequence divided by $\\rho^n$, with $\\rho = ${tn(rho, 3)}$` : 'The sequence $a_0, \\dots, a_{24}$') : norm ? `La sucesión dividida por $\\rho^n$, con $\\rho = ${tn(rho, 3)}$` : 'La sucesión $a_0, \\dots, a_{24}$'} />
      </div>
      <Plot x={[-0.6, N + 0.6]} y={[yMin, yMax]} equal={false} height={narrow ? 200 : 220} grid="major" margin={{ left: 52, bottom: 22, top: 6, right: 8 }} ariaLabel={en ? 'Sequence terms' : 'Términos de la sucesión'}>
        {Number.isFinite(domVals[N]) && (
          <>
            <FunctionGraph f={(t) => closed.dom(t) / scale(t)} domain={[0, N]} color="var(--ink-2)" width={1.4} dashed />
            {closed.env && <FunctionGraph f={(t) => -closed.dom(t) / scale(t)} domain={[0, N]} color="var(--ink-2)" width={1.4} dashed />}
          </>
        )}
        {vals.map((v, i) => (
          <Segment key={`s${i}`} from={[i, 0]} to={[i, v]} color={SEQ} width={1.6} opacity={0.7} />
        ))}
        {vals.map((v, i) => (
          <PointMark key={`p${i}`} at={[i, v]} color={SEQ} r={3.6} />
        ))}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'stability triangle: $|r_1|, |r_2| < 1$' : 'triángulo de estabilidad: $|r_1|, |r_2| < 1$', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'parabola $c_1^2 + 4c_2 = 0$: double root' : 'parábola $c_1^2 + 4c_2 = 0$: raíz doble', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'characteristic roots' : 'raíces características', color: ROOT, kind: 'dot' },
            { label: en ? 'sequence $a_n$' : 'sucesión $a_n$', color: SEQ, kind: 'dot' },
            { label: closed.env ? (en ? 'dominant-term envelope' : 'envolvente del término dominante') : en ? 'dominant term' : 'término dominante', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}



/** Combinación lineal en LaTeX sin términos nulos ni coeficientes 1 delante de un símbolo. */
function lin(terms: [number, string][], digits = 2): string {
  let out = '';
  for (const [c, s] of terms) {
    const mag = tn(Math.abs(c), digits);
    if (mag === '0') continue;
    const body = s ? `${mag === '1' ? '' : `${mag}\\,`}${s}` : mag;
    out += out ? ` ${c < 0 ? '-' : '+'} ${body}` : `${c < 0 ? '-' : ''}${body}`;
  }
  return out || '0';
}

/** a_n = c₁a_{n−1} + c₂a_{n−2} sin coeficientes 1 ni términos nulos. */
function recTex(c1: number, c2: number): string {
  const term = (c: number, v: string, first: boolean) => {
    if (Math.abs(c) < 0.005) return '';
    const sign = c < 0 ? '-' : first ? '' : '+';
    const mag = Math.abs(Math.abs(c) - 1) < 0.005 ? '' : `${tn(Math.abs(c), 2)}\\,`;
    return `${sign} ${mag}${v} `;
  };
  const t1 = term(c1, 'a_{n-1}', true);
  const t2 = term(c2, 'a_{n-2}', !t1);
  return t1 || t2 ? `a_n = ${t1}${t2}`.trim() : 'a_n = 0';
}
