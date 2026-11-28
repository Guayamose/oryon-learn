import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Label, Select, Segmented, Slider, Button, Readout, Callout, RichText, Legend, ControlGroup, useWidth, useNarrow, rng, r2, num } from '@/widgets/kit';
import { matmulOp, convOp, rk4Op, dotTrials, type BugKey, type LinOp } from './lib';

/*
  Interactivo 3 de m09-l15: el banco de la prueba del producto escalar.
  Pregunta: ¿cómo se sabe que un VJP escrito a mano es de verdad el traspuesto del JVP?
  El lector elige una operación (producto por una matriz 6×6, una correlación 1D con un kernel de 5 o un paso de
  RK4 de Lotka-Volterra) y un error típico en su VJP. Para cada pareja de vectores gaussianos u, ȳ se calcula
  a = ⟨ȳ, J u⟩ con el JVP (calculado aparte: directamente o propagando tangentes) y b = ⟨Jᵀȳ, u⟩ con el VJP.
  Arriba, los puntos (a, b) y la diagonal; abajo, el error relativo |a − b| / max(|a|, |b|) en escala log con la
  unidad de redondeo. Todo sale de estas operaciones exactas y de vectores generados con rng(semilla).
*/

const OK = 'var(--viz-3)';
const BAD = 'var(--viz-8)';
const U = 2 ** -53;

type OpKey = 'matmul' | 'conv' | 'rk4';
const BUGS: Record<OpKey, { value: BugKey; label: string }[]> = {
  matmul: [
    { value: 'none', label: 'Correcto: Aᵀȳ' },
    { value: 'transpose', label: 'Transposición olvidada: Aȳ' },
    { value: 'two', label: 'Factor 2' },
    { value: 'sign', label: 'Signo cambiado' },
    { value: 'shift', label: 'Índice desplazado en uno' },
  ],
  conv: [
    { value: 'none', label: 'Correcto: correlación traspuesta' },
    { value: 'transpose', label: 'Kernel sin voltear' },
    { value: 'two', label: 'Factor 2' },
    { value: 'sign', label: 'Signo cambiado' },
    { value: 'shift', label: 'Índice desplazado en uno' },
  ],
  rk4: [
    { value: 'none', label: 'Correcto: etapas al revés con Jᵀ' },
    { value: 'transpose', label: 'J en lugar de Jᵀ en cada etapa' },
    { value: 'two', label: 'Factor 2' },
    { value: 'sign', label: 'Signo cambiado' },
    { value: 'shift', label: 'Jacobiano de la etapa 1 en las cuatro' },
  ],
};

function buildOp(k: OpKey, h: number): LinOp {
  if (k === 'matmul') {
    const g = rng(7);
    const A = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => g.normal()));
    return matmulOp(A);
  }
  if (k === 'conv') return convOp([0.5, -1.2, 2.0, 0.7, -0.3], 16);
  return rk4Op([10, 5], h);
}

export default function DotProductBench({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const bugLabel = (label: string) => locale === 'en' ? ({ 'Correcto: Aᵀȳ': 'Correct: Aᵀȳ', 'Transposición olvidada: Aȳ': 'Forgotten transpose: Aȳ', 'Factor 2': 'Factor of 2', 'Signo cambiado': 'Reversed sign', 'Índice desplazado en uno': 'Index shifted by one', 'Correcto: correlación traspuesta': 'Correct: transposed correlation', 'Kernel sin voltear': 'Kernel not flipped', 'Correcto: etapas al revés con Jᵀ': 'Correct: reverse stages with Jᵀ', 'J en lugar de Jᵀ en cada etapa': 'J instead of Jᵀ at each stage', 'Jacobiano de la etapa 1 en las cuatro': 'Stage 1 Jacobian in all four' } as Record<string, string>)[label] ?? label : label;
  const narrow = useNarrow();
  const [op, setOp] = useState<OpKey>('matmul');
  const [bug, setBug] = useState<BugKey>('transpose');
  const [trials, setTrials] = useState(20);
  const [seed, setSeed] = useState(1);
  const [h, setH] = useState(0.1);

  const L = useMemo(() => buildOp(op, h), [op, h]);
  const data = useMemo(() => {
    const g = rng(1000 + seed);
    return dotTrials(L, bug, trials, () => g.normal());
  }, [L, bug, trials, seed]);

  const worst = Math.max(...data.map((d) => (Number.isFinite(d.rel) ? d.rel : Infinity)));
  const pass = worst < 1e-12;
  // pendiente de mínimos cuadrados de b frente a a (por el origen) y correlación
  const sab = data.reduce((s, d) => s + d.a * d.b, 0);
  const saa = data.reduce((s, d) => s + d.a * d.a, 0);
  const sbb = data.reduce((s, d) => s + d.b * d.b, 0);
  const slope = sab / saa;
  const corr = sab / Math.sqrt(saa * sbb);

  const diag = (() => {
    if (locale === 'en') {
      if (pass) return `All points lie on the diagonal: maximum discrepancy ${sciE(worst)} is on the order of a few units of rounding ($u = 2^{-53} \\approx 1.1\\times 10^{-16}$).`;
      if (Math.abs(slope - 2) < 0.02 && corr > 0.999) return 'The points lie on $b = 2a$: the VJP is exactly twice the transpose. This is the signature of a factor of 2.';
      if (Math.abs(slope + 1) < 0.02 && corr < -0.999) return 'The points lie on $b = -a$: a sign is reversed.';
      if (Math.abs(corr) > 0.98) return `Nearly aligned but off the diagonal (slope ${num(slope, 3)}): a small systematic error, many orders of magnitude above rounding. The gradient may look right, but the test reveals the error.`;
      return `A cloud with no clear relationship to the diagonal (correlation ${num(corr, 2)}): the VJP implements another linear map, not $\\mat{J}\\T$.`;
    }
    if (pass) return `Todos los puntos sobre la diagonal: la discrepancia máxima, ${sciE(worst)}, es del orden de unas pocas unidades de redondeo ($u = 2^{-53} \\approx 1.1\\times 10^{-16}$).`;
    if (Math.abs(slope - 2) < 0.02 && corr > 0.999) return 'Los puntos caen sobre la recta $b = 2a$: el VJP es exactamente el doble del traspuesto. Es la firma de un factor 2.';
    if (Math.abs(slope + 1) < 0.02 && corr < -0.999) return 'Los puntos caen sobre $b = -a$: un signo cambiado.';
    if (Math.abs(corr) > 0.98) return `Casi alineados pero fuera de la diagonal (pendiente ${num(slope, 3)}): un error pequeño y sistemático, muchos órdenes de magnitud por encima del redondeo. A simple vista el gradiente «se parece» al bueno; la prueba no deja lugar a dudas.`;
    return `Nube sin relación clara con la diagonal (correlación ${num(corr, 2)}): el VJP implementa otra aplicación lineal, no $\\mat{J}\\T$.`;
  })();

  const reset = () => {
    setOp('matmul');
    setBug('transpose');
    setTrials(20);
    setSeed(1);
    setH(0.1);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Cambia el error del VJP y mira la forma que dejan los puntos. Con el VJP correcto la discrepancia baja a 10⁻¹⁶; cada error tiene su firma.", "Change the VJP error and observe the shape of the points. With the correct VJP the discrepancy falls to 10⁻¹⁶; each error has its own signature.")}
      controls={
        <>
          <Select
            label={tr("Operación", "Operation")}
            value={op}
            options={[
              { value: 'matmul', label: tr("Producto por A (6×6)", "Multiplication by A (6×6)") },
              { value: 'conv', label: tr("Correlación 1D (kernel 5, n = 16)", "1D correlation (kernel 5, n = 16)") },
              { value: 'rk4', label: tr("Un paso de RK4 (Lotka-Volterra)", "One RK4 step (Lotka–Volterra)") },
            ]}
            onChange={(v) => setOp(v as OpKey)}
          />
          <Select label="VJP" value={bug} options={BUGS[op].map((b) => ({ ...b, label: bugLabel(b.label) }))} onChange={(v) => setBug(v as BugKey)} />
          <ControlGroup title={tr("Ensayos", "Trials")}>
            <Slider label={tr("parejas $(\\vb{u}, \\bar{\\vb{y}})$", "pairs $(\\vb{u}, \\bar{\\vb{y}})$")} value={trials} min={5} max={60} step={1} onChange={setTrials} format={(v) => String(v)} />
            {op === 'rk4' && <Slider label={tr("paso $h$", "step $h$")} value={h} min={0.01} max={0.3} step={0.01} onChange={setH} />}
            <Button onClick={() => setSeed(seed + 1)}>{tr("Otra tanda de vectores", "Another batch of vectors")}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Discrepancia relativa máxima", "Maximum relative discrepancy")} value={sciE(worst)} color={pass ? OK : BAD} emphasis />
          <Readout label={tr("Pendiente de $b$ frente a $a$", "Slope of $b$ versus $a$")} value={num(slope, 4)} />
          <Readout label={tr("Correlación", "Correlation")} value={num(corr, 4)} />
          <Callout tone={pass ? 'good' : 'warn'}>
            <RichText text={diag} />
          </Callout>
        </>
      }
    >
      <Scatter data={data} pass={pass} narrow={narrow} locale={locale} />
      <RelStrip data={data} pass={pass} locale={locale} />
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: locale === 'en' ? 'trial: $(a, b) = (\\langle\\bar{\\vb{y}}, \\mat{J}\\vb{u}\\rangle,\\ \\langle \\text{VJP}(\\bar{\\vb{y}}), \\vb{u}\\rangle)$' : 'ensayo: $(a, b) = (\\langle\\bar{\\vb{y}}, \\mat{J}\\vb{u}\\rangle,\\ \\langle \\text{VJP}(\\bar{\\vb{y}}), \\vb{u}\\rangle)$', color: pass ? OK : BAD, kind: 'dot' },
            { label: tr("diagonal $b = a$", "diagonal $b = a$"), color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sciE = (x: number) => {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  if (x >= 1e-3) return num(x, 3);
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  return `${num(m, 1)}·10${String(e).split('').map((c) => SUP[c]).join('')}`;
};

function Scatter({ data, pass, narrow, locale }: { data: { a: number; b: number }[]; pass: boolean; narrow: boolean; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const s = Math.max(1e-300, ...data.map((d) => Math.max(Math.abs(d.a), Math.abs(d.b))));
  const lim = 1.1;
  return (
    <Plot x={[-lim, lim]} y={[-lim, lim]} height={narrow ? 280 : 320} grid="major" xStep={0.5} yStep={0.5} ticks={false} ariaLabel={tr("Puntos (a, b) de la prueba del producto escalar frente a la diagonal", "Dot-product test points (a, b) versus diagonal")}>
      <Segment from={[-lim, -lim]} to={[lim, lim]} color="var(--ink-2)" width={1.5} dashed />
      {data.map((d, i) => (
        <PointMark key={i} at={[r2((d.a / s) * 1000) / 1000, r2((d.b / s) * 1000) / 1000]} color={pass ? OK : BAD} r={4} />
      ))}
      <Label at={[lim - 0.05, -0.08]} text="a = ⟨ȳ, J u⟩" size={11} offset={[-46, 14]} />
      <Label at={[0.04, lim - 0.06]} text="b = ⟨VJP(ȳ), u⟩" size={11} offset={[52, 0]} />
    </Plot>
  );
}

function RelStrip({ data, pass, locale }: { data: { rel: number }[]; pass: boolean; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, width] = useWidth<HTMLDivElement>(620, 260);
  const lo = -17;
  const hi = 1;
  const padL = 46;
  const W = Math.max(100, width - padL - 10);
  const H = 64;
  const xs = (e: number) => r2(padL + ((e - lo) / (hi - lo)) * W);
  const pts = data.map((d, i) => {
    const e = d.rel > 0 && Number.isFinite(d.rel) ? Math.log10(d.rel) : d.rel === 0 ? lo : hi;
    return { x: xs(Math.max(lo, Math.min(hi, e))), y: r2(18 + ((i * 37) % 23) + 4) };
  });
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0, marginTop: '0.35rem' }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>{tr("Discrepancia relativa |a − b| / max(|a|, |b|) de cada ensayo (escala log)", "Relative discrepancy |a − b| / max(|a|, |b|) for each trial (log scale)")}</div>
      <svg width={width} height={H + 18} role="img" aria-label={tr("Discrepancias relativas en escala logarítmica", "Relative discrepancies on a log scale")} style={{ display: 'block' }}>
        <rect x={xs(lo)} y={12} width={r2(xs(-13) - xs(lo))} height={H - 18} fill={OK} fillOpacity={0.1} />
        <text x={r2(xs(-13) - 4)} y={r2(H - 10)} textAnchor="end" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>
          {tr("redondeo", "rounding")}
        </text>
        <line x1={xs(Math.log10(U))} x2={xs(Math.log10(U))} y1={8} y2={H - 4} stroke="var(--ink-2)" strokeDasharray="3 3" />
        <text x={r2(xs(Math.log10(U)) + 4)} y={18} style={{ font: '10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
          u = 2⁻⁵³
        </text>
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y + 6} r={3.5} fill={pass ? OK : BAD} fillOpacity={0.8} />
        ))}
        {[-16, -12, -8, -4, 0].map((e) => (
          <g key={e}>
            <line x1={xs(e)} x2={xs(e)} y1={H - 6} y2={H - 1} stroke="var(--viz-axis)" />
            <text x={xs(e)} y={H + 12} textAnchor="middle" style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {e === 0 ? '1' : `10${String(e).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])}`}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
