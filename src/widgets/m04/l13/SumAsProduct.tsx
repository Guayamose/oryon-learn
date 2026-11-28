import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Plot, Curve, Arrow, Slider, Segmented, Readout, Callout, Legend, RichText, type Vec2 } from '@/widgets/kit';
import { PlotText, tickStyle, unitCircle, pmfCf, convolve, pmfMean, pmfVar, setMass, cMul, cAbs, cArg, cSub, sci, num, r2, useWidth, useNarrow, range } from './lib';

/*
  Interactivo 1 de m04-l13: convolución a la izquierda, producto a la derecha.
  Pregunta: ¿qué le pasa a la función característica cuando se suman dos variables independientes?
  A y B son pmf sobre {0, ..., 5} que el lector edita arrastrando las barras. La ley de A + B es su convolución (abajo).
  A la derecha, φ_A(t) = Σ p_k e^{itk}, φ_B y φ_{A+B} como curvas cerradas en el plano complejo, con t en [0, 2π]:
  φ_{A+B} = φ_A φ_B en cada t (los módulos se multiplican y los ángulos se suman), y se comprueba con la convolución real.
*/

const N = 6;
const COL_A = 'var(--viz-1)';
const COL_B = 'var(--viz-3)';
const COL_S = 'var(--viz-5)';
const T_INIT = 1.2;

type PresetId = 'irregular' | 'dados' | 'binomiales' | 'dirac';
const PRESETS: Record<PresetId, { a: number[]; b: number[] }> = {
  irregular: { a: [0.1, 0.4, 0.3, 0.1, 0.1, 0], b: [0.5, 0.1, 0, 0, 0.1, 0.3] },
  dados: { a: [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6], b: [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6] },
  binomiales: { a: [0.16807, 0.36015, 0.3087, 0.1323, 0.02835, 0.00243], b: [0.00243, 0.02835, 0.1323, 0.3087, 0.36015, 0.16807] },
  dirac: { a: [0, 0, 0, 1, 0, 0], b: [0.1, 0.4, 0.3, 0.1, 0.1, 0] },
};

function PmfBars({ p, color, label, onChange }: { p: number[]; color: string; label: string; onChange?: (q: number[]) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(420, 200);
  const dragging = useRef(false);
  const n = p.length;
  const H = 88;
  const padL = 4;
  const padR = 4;
  const padT = 12;
  const padB = 15;
  const step = (w - padL - padR) / n;
  const ymax = onChange ? 0.7 : Math.max(0.2, 1.18 * Math.max(...p));
  const base = H - padB;
  const yOf = (v: number) => r2(padT + (H - padT - padB) * (1 - Math.min(v, ymax) / ymax));
  const handle = (e: RPointerEvent<SVGSVGElement>) => {
    if (!onChange) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.min(n - 1, Math.max(0, Math.floor((e.clientX - rect.left - padL) / step)));
    const v = ((base - (e.clientY - rect.top)) / (H - padT - padB)) * ymax;
    onChange(setMass(p, i, Math.round(Math.max(0, v) * 100) / 100));
  };
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg
        width={w}
        height={H}
        role="img"
        aria-label={`${label}: ${p.map((q, k) => `P(${k}) = ${q.toFixed(2)}`).join(', ')}`}
        style={{ display: 'block', touchAction: onChange ? 'none' : undefined, cursor: onChange ? 'ns-resize' : 'default' }}
        onPointerDown={(e) => {
          if (!onChange) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          handle(e);
        }}
        onPointerMove={(e) => dragging.current && handle(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <line x1={padL} x2={w - padR} y1={base} y2={base} stroke="var(--ink-3)" strokeWidth={1} />
        {p.map((q, k) => {
          const x = r2(padL + step * k + step * 0.16);
          const bw = r2(step * 0.68);
          const y = yOf(q);
          return (
            <g key={k}>
              <rect x={x} y={y} width={bw} height={Math.max(0, r2(base - y))} rx={2} fill={color} fillOpacity={0.82} />
              {q > 0.004 && (
                <text x={r2(x + bw / 2)} y={Math.max(9, r2(y - 3))} textAnchor="middle" style={{ fontSize: 9.5, fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
                  {q.toFixed(2)}
                </text>
              )}
              <text x={r2(x + bw / 2)} y={H - 3} textAnchor="middle" style={{ fontSize: 10, fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>
                {k}
              </text>
            </g>
          );
        })}
        <text x={w - padR} y={11} textAnchor="end" style={{ fontSize: 11.5, fontWeight: 650, fill: color, fontFamily: 'var(--font-sans)' }}>
          {label}
        </text>
      </svg>
    </div>
  );
}

export default function SumAsProduct({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [a, setA] = useState(PRESETS.irregular.a);
  const [b, setB] = useState(PRESETS.irregular.b);
  const [preset, setPreset] = useState<PresetId | 'custom'>('irregular');
  const [t, setT] = useState(T_INIT);
  const narrow = useNarrow();

  const s = useMemo(() => convolve(a, b), [a, b]);
  const grid = useMemo(() => range(241).map((i) => (2 * Math.PI * i) / 240), []);
  const curveA = useMemo(() => grid.map((u) => pmfCf(a, u) as Vec2), [a, grid]);
  const curveB = useMemo(() => grid.map((u) => pmfCf(b, u) as Vec2), [b, grid]);
  // la curva magenta se calcula SOLO con la pmf de la suma (la convolución); la flecha magenta, con el producto
  const curveS = useMemo(() => grid.map((u) => pmfCf(s, u) as Vec2), [s, grid]);
  const circle = useMemo(() => unitCircle(), []);

  const phiA = pmfCf(a, t);
  const phiB = pmfCf(b, t);
  const prod = cMul(phiA, phiB);
  const phiS = pmfCf(s, t);
  // discrepancia máxima entre φ de la convolución (calculada de la pmf de la suma) y el producto, en 49 valores de t
  const err = useMemo(() => {
    let m = 0;
    for (let i = 0; i <= 48; i++) {
      const u = (2 * Math.PI * i) / 48;
      m = Math.max(m, cAbs(cSub(pmfCf(s, u), cMul(pmfCf(a, u), pmfCf(b, u)))));
    }
    return m;
  }, [a, b, s]);

  // una cifra decimal: con grados enteros el redondeo daba sumas que no cuadraban a la vista (98° + −6° ≡ 91°)
  const deg = (r: number) => `${num((r * 180) / Math.PI, 1)}°`;
  const dirac = Math.max(...a) > 0.995 || Math.max(...b) > 0.995;

  const choose = (id: PresetId) => {
    setPreset(id);
    setA(PRESETS[id].a);
    setB(PRESETS[id].b);
  };
  const reset = () => {
    choose('irregular');
    setT(T_INIT);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Arrastra las barras de A y de B hacia arriba o abajo: la masa restante se reparte para que sumen 1. Mueve $t$ y mira cómo el producto de las flechas azul y aguamarina es la flecha magenta.", "Drag the bars for A and B up or down: remaining mass is redistributed so they sum to 1. Move $t$ and see how the product of the blue and aqua arrows is the magenta arrow.")}
      controls={
        <>
          <Segmented
            label={tr("Ejemplos", "Examples")}
            value={preset === 'custom' ? ('' as PresetId) : preset}
            onChange={choose}
            options={[
              { value: 'irregular', label: tr("Irregulares", "Irregular") },
              { value: 'dados', label: tr("Dos dados", "Two dice") },
              { value: 'binomiales', label: tr("Binomiales", "Binomials") },
              { value: 'dirac', label: tr("Átomo + ley", "Atom + law") },
            ]}
          />
          <Slider label={tr("Parámetro $t$ de la transformada", "Transform parameter $t$")} value={t} min={0} max={2 * Math.PI} step={0.01} onChange={setT} format={(v) => v.toFixed(2)} />
        </>
      }
      readouts={
        <>
          <Readout label="$\abs{\varphi_A}\,\abs{\varphi_B}$ = $\abs{\varphi_{A+B}}$" value={`${num(cAbs(phiA), 3)} × ${num(cAbs(phiB), 3)} = ${num(cAbs(prod), 3)}`} emphasis />
          <Readout label="$\arg\varphi_A + \arg\varphi_B$" value={`${deg(cArg(phiA))} + ${deg(cArg(phiB))} ≡ ${deg(cArg(phiS))}`} />
          <Readout label={tr("mayor $\\abs{\\varphi_{A+B} - \\varphi_A\\varphi_B}$ en $[0, 2\\pi]$", "maximum $\\abs{\\varphi_{A+B} - \\varphi_A\\varphi_B}$ on $[0, 2\\pi]$")} value={sci(err)} color={COL_S} />
          <Readout label={tr("$\\E$ de A, B y A + B", "$\\E$ of A, B and A + B")} value={`${num(pmfMean(a), 2)} + ${num(pmfMean(b), 2)} = ${num(pmfMean(s), 2)}`} />
          <Readout label={tr("$\\Var$ de A, B y A + B", "$\\Var$ of A, B and A + B")} value={`${num(pmfVar(a), 2)} + ${num(pmfVar(b), 2)} = ${num(pmfVar(s), 2)}`} />
          {dirac && (
            <Callout tone="info">
              {tr("Una pmf concentrada en $k$ tiene ", "A pmf concentrated at $k$ has ")}{String.raw`$\varphi(t) = e^{itk}$`}{tr(", un giro de ángulo $kt$: sumar una constante desplaza la ley y gira la curva.", ", a rotation through angle $kt$: adding a constant shifts the law and rotates the curve.")}</Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: '0.15rem', minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)' }}>{tr("Ley: convolución", "Law: convolution")}</div>
          <PmfBars
            p={a}
            color={COL_A}
            label="A"
            onChange={(q) => {
              setA(q);
              setPreset('custom');
            }}
          />
          <PmfBars
            p={b}
            color={COL_B}
            label="B"
            onChange={(q) => {
              setB(q);
              setPreset('custom');
            }}
          />
          <PmfBars p={s} color={COL_S} label="A + B = A ∗ B" />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text={tr("Transformada: producto, con $t \\in [0, 2\\pi]$", "Transform: product, with $t \\in [0, 2\\pi]$")} />
          </div>
          <Plot x={[-1.25, 1.25]} y={[-1.25, 1.25]} height={narrow ? 280 : 300} grid={false} axes={false} ariaLabel={tr("Curvas de las funciones características de A, B y A más B en el plano complejo", "Characteristic-function curves of A, B and A plus B in the complex plane")}>
            <Curve points={circle} color="var(--ink-3)" width={1} dashed opacity={0.7} />
            <Curve points={[[-1.25, 0], [1.25, 0]]} color="var(--viz-grid)" width={1} />
            <Curve points={[[0, -1.25], [0, 1.25]]} color="var(--viz-grid)" width={1} />
            <Curve points={curveA} color={COL_A} width={1.6} opacity={0.75} />
            <Curve points={curveB} color={COL_B} width={1.6} opacity={0.75} />
            <Curve points={curveS} color={COL_S} width={2.6} />
            <Arrow to={phiA as Vec2} color={COL_A} width={2.4} />
            <Arrow to={phiB as Vec2} color={COL_B} width={2.4} />
            <Arrow to={prod as Vec2} color={COL_S} width={3} />
            <PlotText at={[1.25, 0.08]} anchor="end" style={tickStyle}>
              Re
            </PlotText>
            <PlotText at={[0.06, 1.2]} anchor="start" style={tickStyle}>
              Im
            </PlotText>
          </Plot>
          <Legend
            items={[
              { label: '$\\varphi_A(t)$', color: COL_A, kind: 'line' },
              { label: '$\\varphi_B(t)$', color: COL_B, kind: 'line' },
              { label: tr("$\\varphi_{A+B}$ (de la pmf de la suma); flecha: $\\varphi_A\\varphi_B$", "$\\varphi_{A+B}$ (from the sum pmf); arrow: $\\varphi_A\\varphi_B$"), color: COL_S, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
