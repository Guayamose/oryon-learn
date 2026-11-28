import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Draggable, FunctionGraph, Legend, Plot, PointMark, Slider, Widget, num, type Vec2 } from '@/widgets/kit';

const Z = [-2, -1, 0, 1, 2];
const INITIAL = [-2, -1, 0, 1, 2];
const density = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
const segment = (z: number) => z < -1 ? 0 : z < 0 ? 1 : z < 1 ? 2 : 3;
const slope = (y: number[], i: number) => y[i + 1] - y[i];
const forward = (z: number, y: number[]) => { const i = segment(z); return y[i] + (z - Z[i]) * slope(y, i); };

/** Biyeción lineal a trozos y transformación exacta de una densidad gaussiana. */
export default function DensityChangeVolume({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [heights, setHeights] = useState(INITIAL);
  const [probe, setProbe] = useState(0.35);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const idx = segment(probe);
  const x = forward(probe, heights);
  const atKnot = Z.slice(1, -1).some((z, i) => Math.abs(z - probe) < 1e-9 && Math.abs(slope(heights, i) - slope(heights, i + 1)) > 1e-9);
  const derivative = slope(heights, idx);
  const px = density(probe) / derivative;
  const densityCeiling = Math.max(0.55, ...heights.slice(1).map((v, i) => 0.44 / (v - heights[i])));
  const setHeight = (i: number, point: Vec2) => {
    setHeights(current => current.map((value, k) => k === i ? Math.min(current[i + 1] - 0.15, Math.max(current[i - 1] + 0.15, point[1])) : value));
  };
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the interior control points or use the arrow keys. Move the probe to compare the slope and density." : "Arrastra los puntos interiores o usa las flechas del teclado. Mueve después el punto de prueba y compara pendiente y densidad."} onReset={() => { setHeights(INITIAL); setProbe(0.35); }}
    controls={<Slider label={en ? "Probe z" : "Punto de prueba z"} value={probe} min={-2.4} max={2.4} step={0.05} onChange={setProbe} />}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>x = f(z)</span><br /><strong>{num(x, 3)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Slope f′(z)" : "Pendiente f′(z)"}</span><br /><strong>{atKnot ? (en ? "Undefined at the knot" : 'No definida en el nudo') : num(derivative, 3)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Density pZ(z)" : "Densidad pZ(z)"}</span><br /><strong>{num(density(probe), 3)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Density pX(x)" : "Densidad pX(x)"}</span><br /><strong>{atKnot ? (en ? "Formula undefined at the knot" : 'No definida por la fórmula en el nudo') : num(px, 3)}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? "The control points stay in order to keep the transformation invertible." : "Los puntos de control permanecen ordenados para que la transformación siga siendo invertible."}</p>
      {mounted ? <>
        <Plot x={[-2.6, 2.6]} y={[-2.6, 2.6]} xStep={1} height={260} equal={false} xLabel="z" yLabel="x = f(z)" ariaLabel={en ? "Increasing transformation and its control points" : "Transformación creciente y puntos de control"}>
          <FunctionGraph f={z => forward(z, heights)} color="var(--viz-1)" width={2.5} />
          {[1, 2, 3].map(i => <Draggable key={i} value={[Z[i], heights[i]]} onChange={p => setHeight(i, p)} constrain={p => [Z[i], p[1]]} color="var(--viz-2)" name={`${en ? 'Knot' : 'Nudo'} ${i}`} />)}
          <PointMark at={[probe, x]} color="var(--viz-3)" r={5} />
        </Plot>
        <div style={{ marginTop: '0.7rem' }}>
          <Plot x={[-3.5, 3.5]} y={[0, densityCeiling]} xStep={1} height={230} equal={false} xLabel={en ? "z or x value" : "valor de z o x"} yLabel={en ? "density" : "densidad"} ariaLabel={en ? "Standard normal and transformed densities" : "Densidad normal y densidad transformada"}>
            <FunctionGraph f={density} color="var(--viz-1)" width={2} />
            {[0, 1, 2, 3].map(i => {
              const a = i === 0 ? -3.5 : heights[i] + 1e-6;
              const b = i === 3 ? 3.5 : heights[i + 1] - 1e-6;
              return <FunctionGraph key={i} domain={[a, b]} f={v => density(Z[i] + (v - heights[i]) / slope(heights, i)) / slope(heights, i)} color="var(--viz-2)" width={2.5} />;
            })}
            {!atKnot && <PointMark at={[x, px]} color="var(--viz-3)" r={4} />}
          </Plot>
        </div>
      </> : <div style={{ minHeight: 500 }} />}
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: (en ? "Transformation and density of Z" : 'Transformación y densidad de Z'), color: 'var(--viz-1)', kind: 'line' }, { label: (en ? "Control points and density of X" : 'Controles y densidad de X'), color: 'var(--viz-2)', kind: 'line' }, { label: (en ? "Probe" : 'Punto de prueba'), color: 'var(--viz-3)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
        {en ? <>Z is standard normal. The function interpolates linearly between knots z = −2, −1, 0, 1, 2 and extends the outermost slopes. The outer heights are fixed and the inner heights are separated by at least 0.15. Each segment therefore has positive slope and the function is a bijection from ℝ to ℝ. Away from the knots, pX(f(z)) = pZ(z)/f′(z). A small slope concentrates density, and a large slope disperses it. The derivative can be undefined at a knot. An isolated density value does not affect any probability.</> : <>Z es normal estándar. La función interpola linealmente los nudos z = −2, −1, 0, 1, 2 y prolonga las pendientes extremas; las alturas extremas permanecen fijas y las interiores separadas al menos 0,15. Así cada tramo tiene pendiente positiva y la función es una biyección de ℝ en ℝ. Fuera de los nudos, pX(f(z)) = pZ(z)/f′(z): una pendiente pequeña concentra la densidad y una grande la dispersa. En un nudo puede no existir derivada y el valor aislado de la densidad no cambia ninguna probabilidad.</>}
      </p>
    </div>
  </Widget>;
}
