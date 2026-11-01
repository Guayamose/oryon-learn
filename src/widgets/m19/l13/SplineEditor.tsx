import { useEffect, useState } from 'react';
import { Draggable, FunctionGraph, Legend, Plot, PointMark, Slider, Widget, num, type Vec2 } from '@/widgets/kit';

type Knots = Vec2[];
const INITIAL: Knots = [[-3, -3], [-1, -1], [1, 1], [3, 3]];
const normal = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

function evaluate(z: number, knots: Knots, derivatives: number[]) {
  if (z <= -3 || z >= 3) return { y: z, derivative: 1 };
  const i = z < knots[1][0] ? 0 : z < knots[2][0] ? 1 : 2;
  const [x0, y0] = knots[i], [x1, y1] = knots[i + 1];
  const w = x1 - x0, h = y1 - y0, s = h / w, t = (z - x0) / w;
  const d0 = derivatives[i], d1 = derivatives[i + 1];
  const denominator = s + (d1 + d0 - 2 * s) * t * (1 - t);
  const y = y0 + h * (s * t * t + d0 * t * (1 - t)) / denominator;
  const derivative = s * s * (d1 * t * t + 2 * s * t * (1 - t) + d0 * (1 - t) * (1 - t)) / (denominator * denominator);
  return { y, derivative };
}

function invert(y: number, knots: Knots, derivatives: number[]) {
  if (y <= -3 || y >= 3) return y;
  const i = y < knots[1][1] ? 0 : y < knots[2][1] ? 1 : 2;
  const [x0, y0] = knots[i], [x1, y1] = knots[i + 1];
  const w = x1 - x0, h = y1 - y0, s = h / w;
  const d0 = derivatives[i], d1 = derivatives[i + 1], dy = y - y0;
  const a = dy * (d0 + d1 - 2 * s) + h * (s - d0);
  const b = h * d0 - dy * (d0 + d1 - 2 * s);
  const c = -s * dy;
  const t = 2 * c / (-b - Math.sqrt(Math.max(0, b * b - 4 * a * c)));
  return x0 + w * t;
}

/** Spline racional cuadrática monótona de Durkan et al., con colas identidad. */
export default function SplineEditor() {
  const [knots, setKnots] = useState<Knots>(INITIAL);
  const [d1, setD1] = useState(1);
  const [d2, setD2] = useState(1);
  const [probe, setProbe] = useState(0.35);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const derivatives = [1, d1, d2, 1];
  const result = evaluate(probe, knots, derivatives);
  const inverse = invert(result.y, knots, derivatives);
  const density = (y: number) => { const z = invert(y, knots, derivatives); return normal(z) / evaluate(z, knots, derivatives).derivative; };
  const densityTop = Math.max(0.6, ...Array.from({ length: 401 }, (_, i) => { const z = -4 + i * 8 / 400; return normal(z) / evaluate(z, knots, derivatives).derivative * 1.12; }));
  const derivativeTop = Math.max(2, ...Array.from({ length: 201 }, (_, i) => evaluate(-3 + i * 6 / 200, knots, derivatives).derivative * 1.1));
  const change = (index: number, point: Vec2) => setKnots(current => current.map((old, i): Vec2 => i !== index ? old : [Math.max(current[i - 1][0] + 0.2, Math.min(current[i + 1][0] - 0.2, point[0])), Math.max(current[i - 1][1] + 0.2, Math.min(current[i + 1][1] - 0.2, point[1]))]));
  return <Widget layout="bottom" hint="Arrastra los nudos interiores, ajusta sus derivadas positivas y comprueba la inversa." onReset={() => { setKnots(INITIAL); setD1(1); setD2(1); setProbe(0.35); }}
    controls={<><Slider label="Derivada del primer nudo" value={d1} min={0.2} max={3} step={0.1} onChange={setD1} /><Slider label="Derivada del segundo nudo" value={d2} min={0.2} max={3} step={0.1} onChange={setD2} /><Slider label="Punto z" value={probe} min={-3.5} max={3.5} step={0.05} onChange={setProbe} /></>}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>x = f(z)</span><br /><strong>{num(result.y, 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>f′(z)</span><br /><strong>{num(result.derivative, 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>f⁻¹(x)</span><br /><strong>{num(inverse, 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>pX(x)</span><br /><strong>{num(normal(probe) / result.derivative, 4)}</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>Los nudos interiores se mantienen ordenados en ambos ejes. Los extremos y sus derivadas son fijos para unir las colas identidad.</p>
      {mounted ? <>
        <Plot x={[-4, 4]} y={[-4, 4]} xStep={1} yStep={1} height={250} equal={false} xLabel="z" yLabel="x = f(z)" ariaLabel="Spline racional cuadrática editable">
          <FunctionGraph f={z => evaluate(z, knots, derivatives).y} color="var(--viz-1)" width={2.5} />
          {[1, 2].map(i => <Draggable key={i} value={knots[i]} onChange={p => change(i, p)} color="var(--viz-2)" name={`Nudo ${i}`} />)}
          <PointMark at={[probe, result.y]} color="var(--viz-3)" r={5} />
        </Plot>
        <div style={{ marginTop: '0.6rem' }}><Plot x={[-4, 4]} y={[0, derivativeTop]} xStep={1} height={180} equal={false} xLabel="z" yLabel="f′(z)" ariaLabel="Derivada del spline"><FunctionGraph f={z => evaluate(z, knots, derivatives).derivative} color="var(--viz-1)" width={2} /></Plot></div>
        <div style={{ marginTop: '0.6rem' }}><Plot x={[-4, 4]} y={[0, densityTop]} xStep={1} height={180} equal={false} xLabel="x" yLabel="densidad" ariaLabel="Densidad gaussiana transformada"><FunctionGraph f={density} color="var(--viz-2)" width={2} /><PointMark at={[result.y, normal(probe) / result.derivative]} color="var(--viz-3)" r={4} /></Plot></div>
      </> : <div style={{ minHeight: 630 }} />}
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: 'Spline y derivada', color: 'var(--viz-1)', kind: 'line' }, { label: 'Nudos y densidad transformada', color: 'var(--viz-2)', kind: 'line' }, { label: 'Punto de prueba', color: 'var(--viz-3)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>Cada tramo es racional cuadrático con anchura, altura y derivadas positivas; se enlaza con derivada continua y es estrictamente creciente. Fuera de [−3, 3] se usa la identidad. La inversa resuelve la ecuación cuadrática de su tramo con una raíz estable, sin búsqueda iterativa. Para Z normal estándar, pX(f(z)) = pZ(z)/f′(z). Las escalas verticales se ajustan al estado para que los cambios sigan visibles.</p>
    </div>
  </Widget>;
}
