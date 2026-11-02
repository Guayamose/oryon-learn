import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Segment, Contours, PointMark, Draggable, Slider, ControlGroup, Readout, Callout, RichText, useNarrow, clamp, type Vec2 } from '@/widgets/kit';
import { PlotText } from './lib';

/*
  Interactivo 4 de m09-l09: la celda bilineal.
  Pregunta: ¿qué pesos da la interpolación bilineal a las cuatro esquinas y por qué no es una función lineal?
  El lector mueve el punto P dentro de la celda [0, 1]² y fija los valores de las esquinas. Cada esquina pesa el área
  del rectángulo opuesto a ella (mismo color), y los cuatro pesos suman 1. El fondo son las curvas de nivel del
  interpolante a + b x + c y + d xy: con d ≠ 0 son hipérbolas, no rectas. Modelo explícito, sin datos externos.
*/

const CORNERS: { key: 'f00' | 'f10' | 'f01' | 'f11'; at: Vec2; color: string; tex: string }[] = [
  { key: 'f00', at: [0, 0], color: 'var(--viz-1)', tex: 'f_{00}' },
  { key: 'f10', at: [1, 0], color: 'var(--viz-2)', tex: 'f_{10}' },
  { key: 'f01', at: [0, 1], color: 'var(--viz-3)', tex: 'f_{01}' },
  { key: 'f11', at: [1, 1], color: 'var(--viz-7)', tex: 'f_{11}' },
];
const DEF = { f00: 0.1, f10: 0.9, f01: 0.6, f11: 0.2 };


export default function BilinearCell() {
  const [v, setV] = useState(DEF);
  const [p, setP] = useState<Vec2>([0.3, 0.65]);
  const narrow = useNarrow();
  const [x, y] = p;
  const w = { f00: (1 - x) * (1 - y), f10: x * (1 - y), f01: (1 - x) * y, f11: x * y };
  const val = w.f00 * v.f00 + w.f10 * v.f10 + w.f01 * v.f01 + w.f11 * v.f11;
  const a = v.f00;
  const b = v.f10 - v.f00;
  const c = v.f01 - v.f00;
  const d = v.f00 - v.f10 - v.f01 + v.f11;
  const f = useMemo(() => (s: number, t: number) => a + b * s + c * t + d * s * t, [a, b, c, d]);
  const lo = Math.min(v.f00, v.f10, v.f01, v.f11);
  const hi = Math.max(v.f00, v.f10, v.f01, v.f11);
  const levels = useMemo(() => (hi - lo < 1e-6 ? [] : Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 5)), [lo, hi]);
  // diagonal (t, t): a + (b + c) t + d t², cuadrática si d ≠ 0
  const diag = (t: number) => f(t, t);

  /** el rectángulo opuesto a cada esquina: entre P y la esquina contraria */
  const rect = (corner: Vec2): Vec2[] => {
    const ox = 1 - corner[0];
    const oy = 1 - corner[1];
    return [[x, y], [ox, y], [ox, oy], [x, oy]];
  };

  return (
    <Widget
      onReset={() => {
        setV(DEF);
        setP([0.3, 0.65]);
      }}
      hint="Arrastra $P$ por la celda: cada esquina pesa el área del rectángulo opuesto, del mismo color. Las bandas del fondo se intensifican cuanto mayor es el valor; cambia las esquinas y mira sus curvas de nivel."
      controls={
        <ControlGroup title="Valores en las esquinas">
          {CORNERS.map((co) => (
            <Slider key={co.key} label={`$${co.tex}$ en $(${co.at[0]}, ${co.at[1]})$`} value={v[co.key]} min={0} max={1} step={0.05} onChange={(nv) => setV((s) => ({ ...s, [co.key]: nv }))} color={co.color} />
          ))}
        </ControlGroup>
      }
      readouts={
        <>
          {CORNERS.map((co) => (
            <Readout key={`w${co.key}`} label={`Peso de $${co.tex}$ (área opuesta)`} value={w[co.key].toFixed(3)} color={co.color} />
          ))}
          <Readout label="$f(P)$: suma de peso por valor" value={val.toFixed(3)} emphasis />
          <Readout label="Coeficiente del término cruzado $d\,xy$" value={d.toFixed(2).replace('-', '−')} emphasis />
          <Readout label="Sobre la diagonal, $f(t, t)$ en $t = 0.5$" value={diag(0.5).toFixed(3)} />
          <Readout label="Media de $f_{00}$ y $f_{11}$ (lo que daría una función lineal)" value={((v.f00 + v.f11) / 2).toFixed(3)} />
          <Callout tone={Math.abs(d) < 1e-9 ? 'good' : 'info'}>
            <RichText text={Math.abs(d) < 1e-9 ? 'Con $d = 0$ el interpolante es lineal: sus curvas de nivel son rectas paralelas.' : 'Con $d \\neq 0$ el interpolante no es lineal: es lineal en cada dirección de los ejes, pero las curvas de nivel son hipérbolas.'} />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.14, 1.14]} y={[-0.12, 1.12]} height={narrow ? 340 : 520} grid={false} axes={false} ticks={false} ariaLabel="Celda unidad con un punto arrastrable y las áreas que dan los pesos bilineales">
        <Contours f={f} levels={levels} color="var(--ink-3)" width={0.8} resolution={90} fillRamp={(_l, i) => `color-mix(in srgb, var(--ink-3) ${8 + 7 * i}%, transparent)`} />
        {/* recorta lo que el contorno dibuje fuera de la celda */}
        <Polygon points={[[-9, -9], [10, -9], [10, 0], [-9, 0]]} fill="var(--viz-surface)" fillOpacity={1} width={0} stroke="none" />
        <Polygon points={[[-9, 1], [10, 1], [10, 10], [-9, 10]]} fill="var(--viz-surface)" fillOpacity={1} width={0} stroke="none" />
        <Polygon points={[[-9, -9], [0, -9], [0, 10], [-9, 10]]} fill="var(--viz-surface)" fillOpacity={1} width={0} stroke="none" />
        <Polygon points={[[1, -9], [10, -9], [10, 10], [1, 10]]} fill="var(--viz-surface)" fillOpacity={1} width={0} stroke="none" />
        {CORNERS.map((co) => (
          <Polygon key={co.key} points={rect(co.at)} fill={co.color} fillOpacity={0.2} stroke={co.color} width={2} />
        ))}
        <Segment from={[0, 0]} to={[1, 1]} color="var(--ink-3)" width={1} dashed />
        <Polygon points={[[0, 0], [1, 0], [1, 1], [0, 1]]} fill="none" fillOpacity={0} stroke="var(--ink-2)" width={1.5} />
        {CORNERS.map((co) => (
          <g key={`c${co.key}`}>
            <PointMark at={co.at} color={co.color} r={6} />
            <PlotText at={co.at} offset={[co.at[0] ? 0 : 0, co.at[1] ? -16 : 17]} style={{ fill: co.color }}>
              {v[co.key].toFixed(2)}
            </PlotText>
          </g>
        ))}
        <Draggable value={p} onChange={(q) => setP([clamp(q[0], 0, 1), clamp(q[1], 0, 1)])} constrain={(q) => [clamp(q[0], 0, 1), clamp(q[1], 0, 1)]} snap={0.01} color="var(--ink)" r={7} label="P" labelOffset={[10, -22]} name="punto P" />
      </Plot>
    </Widget>
  );
}
