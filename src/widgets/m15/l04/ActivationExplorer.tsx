import { useState } from 'react';
import {
  Widget, Plot, Curve, PointMark, Segment, Slider, Toggle, Readout,
  Legend, RichText, num, useNarrow, type Vec2,
} from '@/widgets/kit';

type Activation = {
  id: string;
  title: string;
  color: string;
  value: (x: number) => number;
  derivative: (x: number) => number;
  corner?: boolean;
};
const sigma = (x: number) => 1 / (1 + Math.exp(-x));
const density = (x: number) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
// Regla de Simpson compuesta para Phi(x) = 1/2 + integral de 0 a x de la densidad normal.
// El dominio visible es [-6, 6]; la función y la derivada usan la misma aproximación de Phi.
const normalCdf = (x: number) => {
  const n = 96;
  const step = x / n;
  let sum = density(0) + density(x);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * density(i * step);
  return 0.5 + sum * step / 3;
};

const ACTIVATIONS: Activation[] = [
  { id: 'sigmoid', title: 'Sigmoide', color: 'var(--viz-1)', value: sigma, derivative: (x) => { const s = sigma(x); return s * (1 - s); } },
  { id: 'tanh', title: 'Tanh', color: 'var(--viz-2)', value: Math.tanh, derivative: (x) => 1 - Math.tanh(x) ** 2 },
  { id: 'relu', title: 'ReLU', color: 'var(--viz-3)', value: (x) => Math.max(0, x), derivative: (x) => x > 0 ? 1 : 0, corner: true },
  { id: 'leaky', title: 'Leaky ReLU (0,01)', color: 'var(--viz-4)', value: (x) => x > 0 ? x : 0.01 * x, derivative: (x) => x > 0 ? 1 : 0.01, corner: true },
  { id: 'elu', title: 'ELU (α = 1)', color: 'var(--viz-5)', value: (x) => x > 0 ? x : Math.expm1(x), derivative: (x) => x > 0 ? 1 : Math.exp(x) },
  { id: 'silu', title: 'SiLU', color: 'var(--viz-6)', value: (x) => x * sigma(x), derivative: (x) => { const s = sigma(x); return s + x * s * (1 - s); } },
  { id: 'gelu', title: 'GELU exacta', color: 'var(--viz-7)', value: (x) => x * normalCdf(x), derivative: (x) => normalCdf(x) + x * density(x) },
];
const STEPS = 300;
const GRID = Array.from({ length: STEPS + 1 }, (_, i) => -6 + 12 * i / STEPS);
// Las curvas están fijadas por las definiciones anteriores, no por datos experimentales.
const CURVES = ACTIVATIONS.map((a) => ({
  value: GRID.map((x): Vec2 => [x, a.value(x)]),
  derivative: GRID.map((x): Vec2 => a.corner && x === 0 ? [NaN, NaN] : [x, a.derivative(x)]),
}));
const START = ['sigmoid', 'relu', 'gelu'];

/** Compara funciones, pendientes locales y regiones de pendiente pequeña en una escala común. */
export default function ActivationExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const title = (a: Activation) => en ? ({ sigmoid: 'Sigmoid', leaky: 'Leaky ReLU (0.01)', gelu: 'Exact GELU' } as Record<string, string>)[a.id] ?? a.title : a.title;
  const [selected, setSelected] = useState<string[]>(START);
  const [z, setZ] = useState(1);
  const [threshold, setThreshold] = useState(0.1);
  const narrow = useNarrow();
  const active = ACTIVATIONS.filter((a) => selected.includes(a.id));
  const change = (id: string, enabled: boolean) => setSelected((old) => enabled ? [...old, id] : old.filter((v) => v !== id));

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Choose curves, move z and change the threshold. The thick stroke marks slopes with magnitude at or below the threshold.' : 'Elige curvas, mueve z y cambia el umbral. El trazo grueso señala pendiente de magnitud menor o igual al umbral.'}
      onReset={() => { setSelected(START); setZ(1); setThreshold(0.1); }}
      controls={<>
        <Slider label={en ? 'Point $z$' : 'Punto $z$'} value={z} min={-6} max={6} step={0.05} onChange={setZ} format={(v) => num(v, 2)} />
        <Slider label={en ? String.raw`Slope threshold $\varepsilon$` : String.raw`Umbral de pendiente $\varepsilon$`} value={threshold} min={0.01} max={0.3} step={0.01} onChange={setThreshold} format={(v) => num(v, 2)} />
        {ACTIVATIONS.map((a) => <Toggle key={a.id} label={title(a)} checked={selected.includes(a.id)} onChange={(v) => change(a.id, v)} color={a.color} />)}
      </>}
      readouts={<>
        {active.map((a) => {
          const undefinedAtCorner = a.corner && Math.abs(z) < 1e-12;
          const slope = a.derivative(z);
          return <Readout key={a.id} label={title(a)} value={undefinedAtCorner ? `f(z) = ${num(a.value(z), 3)}; ${en ? 'derivative undefined' : 'derivada no definida'}` : `f(z) = ${num(a.value(z), 3)}; f′(z) = ${num(slope, 3)}${Math.abs(slope) <= threshold ? (en ? ' · small slope' : ' · pendiente pequeña') : ''}`} />;
        })}
      </>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', fontWeight: 600, padding: '0.3rem' }}><RichText text={en ? 'Activation $f(z)$' : 'Activación $f(z)$'} /></div>
          <Plot x={[-6, 6]} y={[-1.4, 6.3]} equal={false} height={narrow ? 225 : 270} grid="major" ariaLabel={en ? 'Plots of the selected activations' : 'Gráficas de las activaciones seleccionadas'}>
            <Segment from={[z, -1.4]} to={[z, 6.3]} color="var(--ink-3)" dashed width={1} />
            {ACTIVATIONS.map((a, i) => selected.includes(a.id) && <Curve key={a.id} points={CURVES[i].value} color={a.color} width={2} />)}
            {active.map((a) => <PointMark key={a.id} at={[z, a.value(z)]} color={a.color} r={4.5} />)}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', fontWeight: 600, padding: '0.3rem' }}><RichText text={en ? "Derivative $f'(z)$ and small slope" : "Derivada $f'(z)$ y pendiente pequeña"} /></div>
          <Plot x={[-6, 6]} y={[-0.3, 1.3]} equal={false} height={narrow ? 225 : 270} grid="major" ariaLabel={en ? 'Derivatives and sections with small slopes' : 'Derivadas y tramos de pendiente pequeña'}>
            <Segment from={[-6, threshold]} to={[6, threshold]} color="var(--ink-3)" dashed width={1} />
            <Segment from={[-6, -threshold]} to={[6, -threshold]} color="var(--ink-3)" dashed width={1} />
            <Segment from={[z, -0.3]} to={[z, 1.3]} color="var(--ink-3)" dashed width={1} />
            {ACTIVATIONS.map((a, i) => selected.includes(a.id) && <g key={a.id}>
              <Curve points={CURVES[i].derivative} color={a.color} width={1.5} opacity={0.7} />
              <Curve points={CURVES[i].derivative.map(([x, y]): Vec2 => Number.isFinite(y) && Math.abs(y) <= threshold ? [x, y] : [NaN, NaN])} color={a.color} width={5} />
            </g>)}
            {active.filter((a) => !(a.corner && Math.abs(z) < 1e-12)).map((a) => <PointMark key={a.id} at={[z, a.derivative(z)]} color={a.color} r={4.5} />)}
          </Plot>
        </div>
      </div>
      <Legend items={active.map((a) => ({ label: title(a), color: a.color, kind: 'line' as const }))} />
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.5rem' }}>
        <RichText text={en ? String.raw`Thick strokes indicate $|f'(z)|\le\varepsilon$ on a grid with spacing 0.04; horizontal dashed lines mark $\pm\varepsilon$. The sigmoid's slope never exceeds 0.25. This local criterion also detects isolated stationary points, which are not necessarily saturation regions. At zero, ReLU and Leaky ReLU have no ordinary derivative. For GELU the normal density is numerically integrated using Simpson's rule.` : String.raw`Los trazos gruesos indican $|f'(z)|\le\varepsilon$ sobre una rejilla de paso 0,04; las líneas discontinuas horizontales marcan $\pm\varepsilon$. La sigmoide nunca supera la pendiente 0,25. Este criterio local también detecta puntos estacionarios aislados, que no son necesariamente regiones de saturación. En cero, ReLU y Leaky ReLU no tienen derivada ordinaria. Para GELU se integra numéricamente la densidad normal con la regla de Simpson.`} />
      </div>
    </Widget>
  );
}
