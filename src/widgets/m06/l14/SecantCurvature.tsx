import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, PointMark, Segment, InfiniteLine, Draggable, Segmented, Slider, Toggle, Readout, Callout, Legend, RichText, type Vec2 } from '@/widgets/kit';
import { fnum } from './lib';

/*
  Interactivo 1 de m06-l14: la ecuación secante.
  Pregunta: ¿qué curvatura se puede medir con dos gradientes, y cuándo es utilizable?
  En 1D, f' (abajo) y su secante entre x_k y x_{k+1}: la pendiente y/s es exactamente la media de f'' en el tramo
  (la ecuación secante B s = y es verdad para el hessiano medio). Con la función de dos pozos, dos puntos con
  curvatura positiva en cada extremo pueden dar pendiente de secante negativa: s·y < 0, justo lo que la condición de
  curvatura de Wolfe impide.
*/

type Key = 'wells' | 'convex';
const FUNS: Record<Key, { label: string; f: (x: number) => number; g: (x: number) => number; h: (x: number) => number }> = {
  wells: { label: 'Dos pozos', f: (x) => x ** 4 / 4 - x ** 2 / 2 + 0.15 * x, g: (x) => x ** 3 - x + 0.15, h: (x) => 3 * x * x - 1 },
  convex: { label: 'Convexa', f: (x) => x ** 4 / 4 + x ** 2 / 2 + 0.15 * x, g: (x) => x ** 3 + x + 0.15, h: (x) => 3 * x * x + 1 },
};
const XR: [number, number] = [-1.7, 1.7];
const clampX = (v: number) => Math.max(XR[0] + 0.05, Math.min(XR[1] - 0.05, v));

export default function SecantCurvature() {
  const [key, setKey] = useState<Key>('wells');
  const [a, setA] = useState(-0.9);
  const [s, setS] = useState(1.8);
  const [tangent, setTangent] = useState(true);
  const F = FUNS[key];

  const sEff = Math.abs(s) < 0.05 ? (s < 0 ? -0.05 : 0.05) : s;
  const b = clampX(a + sEff);
  const sReal = b - a;
  const ga = F.g(a);
  const gb = F.g(b);
  const y = gb - ga;
  const slope = y / sReal;
  const sy = sReal * y;
  const hA = F.h(a);
  const hB = F.h(b);
  // media de f'' en el tramo (Simpson), para ver que coincide con y/s
  const hMean = useMemo(() => {
    const N = 200;
    const hh = sReal / N;
    let acc = F.h(a) + F.h(b);
    for (let i = 1; i < N; i++) acc += (i % 2 === 0 ? 2 : 4) * F.h(a + i * hh);
    return acc / (3 * N);
  }, [F, a, b, sReal]);

  const descent = ga * sReal < 0;
  const wolfe = descent ? gb * sReal >= 0.9 * ga * sReal : null;
  const armijo = descent ? F.f(b) <= F.f(a) + 1e-4 * sReal * ga : null;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  const reset = () => {
    setKey('wells');
    setA(-0.9);
    setS(1.8);
    setTangent(true);
  };
  const onDragA = (p: Vec2) => setA(clampX(p[0]));
  const onDragB = (p: Vec2) => setS(clampX(p[0]) - a);
  const curveA = (p: Vec2): Vec2 => [clampX(p[0]), F.g(clampX(p[0]))];

  const bad = sy <= 0;
  const msg = bad
    ? `La pendiente de la secante es $y/s = ${fnum(slope, 3)} < 0$: la curvatura media del tramo es negativa. La ecuación secante $B_{k+1}s = y$ pediría $B_{k+1} < 0$, y una actualización BFGS aquí dejaría de ser definida positiva${hA > 0 && hB > 0 ? '. Fíjate: la curvatura $f\'\'$ es positiva en los dos extremos, y aun así el tramo entero no la tiene' : ''}.${descent && armijo ? ' Armijo acepta este paso porque $f$ baja, pero la condición de curvatura de Wolfe no se cumple: por eso BFGS exige Wolfe.' : ''}`
    : `$s\\,y = ${fnum(sy, 3)} > 0$: la secante tiene pendiente positiva, $B_{k+1} = y/s = ${fnum(slope, 3)}$ es una curvatura admisible y la actualización conserva la definición positiva.`;

  return (
    <Widget
      onReset={reset}
      hint="Arrastra los dos puntos sobre la curva de f' (o usa los deslizadores). Con «Dos pozos», prueba un paso largo que cruce la zona de curvatura negativa."
      controls={
        <>
          <Segmented<Key> label="Función" value={key} onChange={setKey} options={(Object.keys(FUNS) as Key[]).map((k) => ({ value: k, label: FUNS[k].label }))} />
          <Slider label="Posición de $x_k$" value={a} min={-1.6} max={1.6} step={0.05} onChange={(v) => setA(clampX(v))} format={(v) => fnum(v, 2)} color="var(--viz-2)" />
          <Slider label="Paso $s = x_{k+1} - x_k$" value={sEff} min={-3} max={3} step={0.05} onChange={setS} format={(v) => fnum(v, 2)} color="var(--viz-3)" />
          <Toggle label="Mostrar la tangente en $x_k$" checked={tangent} onChange={setTangent} />
        </>
      }
      readouts={
        <>
          <Readout label="$s = x_{k+1} - x_k$" value={fnum(sReal, 3)} />
          <Readout label="$y = f'(x_{k+1}) - f'(x_k)$" value={fnum(y, 3)} />
          <Readout label="Pendiente de la secante $y/s$" value={fnum(slope, 3)} color="var(--viz-5)" emphasis />
          <Readout label="Media de $f''$ en el tramo" value={fnum(hMean, 3)} />
          <Readout label="$f''(x_k)$ y $f''(x_{k+1})$" value={`${fnum(hA, 2)} y ${fnum(hB, 2)}`} />
          <Readout label="$s\,y$" value={fnum(sy, 3)} color={bad ? 'var(--viz-8)' : undefined} />
          <Readout label="Dirección del paso" value={descent ? 'de descenso' : 'de ascenso'} />
          <Readout label="Armijo" value={armijo === null ? 'no aplica' : armijo ? 'se cumple' : 'no se cumple'} />
          <Readout label="Wolfe: curvatura" value={wolfe === null ? 'no aplica' : wolfe ? 'se cumple' : 'no se cumple'} color={wolfe === false ? 'var(--viz-8)' : undefined} />
          <Callout tone={bad ? 'warn' : 'good'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text="La función $f$" />
          </div>
          <Plot x={XR} y={[-0.75, 1.15]} equal={false} height={170} grid="major" ariaLabel="Gráfica de f con los puntos x_k y x_{k+1}">
            <FunctionGraph f={F.f} color="var(--viz-1)" width={2.4} />
            <PointMark at={[a, F.f(a)]} color="var(--viz-2)" r={5.5} />
            <PointMark at={[b, F.f(b)]} color="var(--viz-3)" r={5.5} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text="Su gradiente $f'$: la secante entre los dos puntos mide la curvatura" />
          </div>
          <Plot x={XR} y={[-3.4, 3.6]} equal={false} height={230} grid="major" ariaLabel="Gráfica de f' y la recta secante entre los dos puntos">
            <FunctionGraph f={F.g} color="var(--viz-1)" width={2.4} />
            {tangent && <InfiniteLine point={[a, ga]} direction={[1, hA]} color="var(--ink-3)" width={1.6} dashed />}
            <InfiniteLine point={[a, ga]} direction={[1, slope]} color="var(--viz-5)" width={2.4} />
            <Segment from={[lo, F.g(lo)]} to={[hi, F.g(hi)]} color="var(--viz-5)" width={4} opacity={0.5} />
            <Draggable value={[a, ga]} onChange={onDragA} constrain={curveA} color="var(--viz-2)" r={8} label="x_k" labelOffset={[0, -16]} name="punto x_k" />
            <Draggable value={[b, gb]} onChange={onDragB} constrain={curveA} color="var(--viz-3)" r={8} label="x_{k+1}" labelOffset={[0, -16]} name="punto x_{k+1}" />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: "$f'$", color: 'var(--viz-1)', kind: 'line' },
                { label: 'secante: pendiente $y/s$', color: 'var(--viz-5)', kind: 'line' },
                ...(tangent ? [{ label: "tangente: pendiente $f''(x_k)$", color: 'var(--ink-3)', kind: 'dash' as const }] : []),
                { label: '$x_k$', color: 'var(--viz-2)', kind: 'dot' as const },
                { label: '$x_{k+1}$', color: 'var(--viz-3)', kind: 'dot' as const },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
