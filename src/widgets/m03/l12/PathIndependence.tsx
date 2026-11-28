import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Segment,
  Arrow,
  Draggable,
  Contours,
  PointMark,
  Select,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  num,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, bezPos, bezWork, bezMinDist, angleSweep, shoelace, mixScore, logMix, type Bez, type F2 } from './lib';
import SafeField from './SafeField';

/*
  Interactivo 2 de m03-l12: ¿depende del camino?
  Pregunta: ¿cuándo el trabajo ∫ F·dr entre A y B no depende del camino, y qué lo impide aunque rot F = 0?
  Dos caminos de A a B (curvas de Bézier cúbicas con dos puntos de control arrastrables cada una). Se calcula el
  trabajo por cuadratura de Gauss-Legendre y el trabajo acumulado a lo largo de cada camino. Con un gradiente, los
  dos acaban en f(B) − f(A). Con rot F = 2 (rotación), la diferencia es 2 por el área del lazo (Green). Con el
  vórtice (−y, x)/(x² + y²), rot F = 0 fuera del origen, pero la diferencia es 2π por el número de vueltas del lazo
  alrededor del agujero.
*/

type FKey = 'vortex' | 'poly' | 'score' | 'rot';

interface FSpec {
  label: string;
  F: F2;
  pot?: (p: Vec2) => number;
  levels?: number[];
  hole?: boolean;
}

const FIELDS: Record<FKey, FSpec> = {
  vortex: {
    label: 'Vórtice (−y, x)/(x² + y²) en el plano perforado',
    F: (p) => {
      const r2v = Math.max(1e-10, p[0] * p[0] + p[1] * p[1]);
      return [-p[1] / r2v, p[0] / r2v];
    },
    hole: true,
  },
  poly: {
    label: 'Gradiente: (2xy, x²), potencial x²y',
    F: (p) => [2 * p[0] * p[1], p[0] * p[0]],
    pot: (p) => p[0] * p[0] * p[1],
    levels: [-24, -16, -10, -6, -3, -1.2, -0.3, 0.3, 1.2, 3, 6, 10, 16, 24],
  },
  score: {
    label: 'Gradiente: el score de la mezcla, ∇log p',
    F: mixScore,
    pot: logMix,
    levels: [-14, -11, -9, -7.5, -6, -5, -4, -3, -2, -1.4, -1.1],
  },
  rot: {
    label: 'Rotación (−y, x): rot F = 2',
    F: (p) => [-p[1], p[0]],
  },
};

const A0: Vec2 = [-1.6, -0.5];
const B0: Vec2 = [1.6, 0.5];
const P1: [Vec2, Vec2] = [
  [-1.2, 1.9],
  [0.9, 2.1],
];
const P2: [Vec2, Vec2] = [
  [-0.8, -2.1],
  [1.2, -1.9],
];
const LX = 3.6;
const LY = 2.7;
const clampP = (p: Vec2): Vec2 => [Math.max(-LX + 0.1, Math.min(LX - 0.1, p[0])), Math.max(-LY + 0.1, Math.min(LY - 0.1, p[1]))];

const C1 = 'var(--viz-1)';
const C2 = 'var(--viz-4)';

function polyline(b: Bez, n = 90): Vec2[] {
  return Array.from({ length: n + 1 }, (_, i) => bezPos(b, i / n));
}

export default function PathIndependence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fk, setFk] = useState<FKey>('vortex');
  const [A, setA] = useState<Vec2>(A0);
  const [B, setB] = useState<Vec2>(B0);
  const [c1, setC1] = useState<Vec2>(P1[0]);
  const [d1, setD1] = useState<Vec2>(P1[1]);
  const [c2, setC2] = useState<Vec2>(P2[0]);
  const [d2, setD2] = useState<Vec2>(P2[1]);
  const spec = FIELDS[fk];

  const b1: Bez = [A, c1, d1, B];
  const b2: Bez = [A, c2, d2, B];

  const res = useMemo(() => {
    const bad1 = spec.hole && bezMinDist(b1, [0, 0]) < 0.06;
    const bad2 = spec.hole && bezMinDist(b2, [0, 0]) < 0.06;
    const w1 = bad1 ? null : bezWork(spec.F, b1, 100);
    const w2 = bad2 ? null : bezWork(spec.F, b2, 100);
    const loop: Vec2[] = [...polyline(b1, 160), ...polyline(b2, 160).reverse()];
    const sweep = spec.hole ? angleSweep(loop, [0, 0]) : 0;
    return { w1, w2, bad1, bad2, loopArea: shoelace(loop), turns: Math.round(sweep / (2 * Math.PI)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fk, A, B, c1, d1, c2, d2]);

  const diff = res.w1 && res.w2 ? res.w1.total - res.w2.total : NaN;
  const pot = spec.pot ? spec.pot(B) - spec.pot(A) : null;

  const cumRange = useMemo(() => {
    const all = [...(res.w1?.cum ?? [0]), ...(res.w2?.cum ?? [0]), ...(pot !== null ? [pot] : [])].filter((v) => Number.isFinite(v));
    const lo = Math.min(0, ...all);
    const hi = Math.max(0, ...all);
    const pad = Math.max(0.6, 0.12 * (hi - lo));
    return [lo - pad, hi + pad] as [number, number];
  }, [res, pot]);

  const reset = () => {
    setFk('vortex');
    setA(A0);
    setB(B0);
    setC1(P1[0]);
    setD1(P1[1]);
    setC2(P2[0]);
    setD2(P2[1]);
  };
  const sameSide = () => {
    setC2([-1.2, 1.0]);
    setD2([0.8, 1.2]);
  };
  const oppositeSides = () => {
    setC2(P2[0]);
    setD2(P2[1]);
  };

  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (res.bad1 || res.bad2) note = { tone: 'warn', text: (en ? 'A path passes very close to the origin, where the field is undefined: work does not exist.' : 'Un camino pasa casi por el origen, donde el campo no está definido: el trabajo no existe.') };
  else if (fk === 'vortex')
    note =
      res.turns === 0
        ? { tone: 'good', text: (en ? 'The loop $P_1 - P_2$ does not enclose the hole: although $F$ is not a gradient on the punctured plane, the two works agree. Send one path on each side of the origin.' : 'El lazo $P_1 - P_2$ no rodea el agujero: aunque $F$ no sea un gradiente en el plano perforado, los dos trabajos coinciden. Haz que un camino pase por cada lado del origen.') }
        : { tone: 'warn', text: en ? `The loop winds around the origin ${Math.abs(res.turns)} ${Math.abs(res.turns) === 1 ? 'time' : 'times'}: $W_1 - W_2 = 2\\pi \\cdot (${res.turns})$ although $\\operatorname{rot}F = 0$ throughout the domain. The domain is not simply connected.` : `El lazo rodea el origen ${Math.abs(res.turns)} ${Math.abs(res.turns) === 1 ? 'vez' : 'veces'}: $W_1 - W_2 = 2\\pi \\cdot (${res.turns})$ aunque $\\operatorname{rot}F = 0$ en todo el dominio. El dominio no es simplemente conexo.` };
  else if (fk === 'rot') note = { tone: 'warn', text: (en ? 'With $\\operatorname{rot}F = 2$ work depends on the path: the difference is $2 \\times$ the loop area (Green’s theorem). If paths cross, areas subtract.' : 'Con $\\operatorname{rot}F = 2$ el trabajo depende del camino: la diferencia es $2 \\times$ el área del lazo (teorema de Green). Si los caminos se cruzan, las áreas se restan.') };
  else note = { tone: 'good', text: (en ? 'This is a gradient: $W_1 = W_2 = f(B) - f(A)$ for any paths. Move the control points and the accumulated curves change, but end at the same height.' : 'Es un gradiente: $W_1 = W_2 = f(B) - f(A)$ para cualesquiera caminos. Mueve los puntos de control y las curvas acumuladas cambian, pero acaban en la misma altura.') };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag $A$, $B$ and each path’s control points. With the vortex, take one path above the origin and the other below; then pass both on the same side." : "Arrastra $A$, $B$ y los puntos de control de cada camino. Con el vórtice, lleva un camino por encima del origen y otro por debajo; después pasa ambos por el mismo lado."}
      controls={
        <>
          <Select label={en ? "Field" : "Campo"} value={fk} options={(Object.keys(FIELDS) as FKey[]).map((k) => ({ value: k, label: en ? ({ vortex: 'Vortex (−y, x)/(x² + y²) on the punctured plane', poly: 'Gradient: (2xy, x²), potential x²y', score: 'Gradient: mixture score, ∇log p', rot: 'Rotation (−y, x): curl F = 2' } as const)[k] : FIELDS[k].label }))} onChange={setFk} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={oppositeSides}>{en ? 'Paths on opposite sides' : 'Caminos en lados opuestos'}</Button>
            <Button onClick={sameSide}>{en ? 'Path 2 above' : 'Camino 2 por arriba'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={(en ? 'Work $W_1$ (path 1)' : 'Trabajo $W_1$ (camino 1)')} value={res.w1 ? num(res.w1.total, 4) : (en ? 'n/a' : 's/d')} color={C1} />
          <Readout label={(en ? 'Work $W_2$ (path 2)' : 'Trabajo $W_2$ (camino 2)')} value={res.w2 ? num(res.w2.total, 4) : (en ? 'n/a' : 's/d')} color={C2} />
          <Readout label={(en ? '$W_1 - W_2$ (loop circulation)' : '$W_1 - W_2$ (circulación del lazo)')} value={Number.isFinite(diff) ? num(diff, 4) : (en ? 'n/a' : 's/d')} emphasis />
          {pot !== null && <Readout label={'$f(B) - f(A)$'} value={num(pot, 4)} />}
          {fk === 'rot' && <Readout label={(en ? '$2 \\times$ oriented loop area' : '$2 \\times$ área orientada del lazo')} value={num(2 * res.loopArea, 4)} />}
          {fk === 'vortex' && <Readout label={(en ? '$2\\pi \\times$ turns around the origin' : '$2\\pi \\times$ vueltas alrededor del origen')} value={num(2 * Math.PI * res.turns, 4)} />}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-LX, LX]} y={[-LY, LY]} ticks={false} grid={false} axes={false} ariaLabel={en ? "Two paths from A to B in a vector field" : "Dos caminos de A a B en un campo vectorial"}>
        {spec.pot && spec.levels && <Contours f={(x, y) => spec.pot!([x, y])} levels={spec.levels} color="var(--viz-axis)" width={1} resolution={110} />}
        <SafeField f={spec.F} step={0.6} scale={0.5} color="var(--ink-3)" />
        {spec.hole && (
          <>
            <PointMark at={[0, 0]} color="var(--ink-2)" r={6} hollow />
            <PlotText at={[0, 0]} offset={[0, 20]} style={{ fontSize: 11 }}>
              agujero
            </PlotText>
          </>
        )}
        {[[A, c1, d1, B, C1], [A, c2, d2, B, C2]].map((row, i) => {
          const pts = row as unknown as [Vec2, Vec2, Vec2, Vec2, string];
          return (
            <g key={i}>
              <Segment from={pts[0]} to={pts[1]} color={pts[4]} width={1} dashed opacity={0.5} />
              <Segment from={pts[1]} to={pts[2]} color={pts[4]} width={1} dashed opacity={0.5} />
              <Segment from={pts[2]} to={pts[3]} color={pts[4]} width={1} dashed opacity={0.5} />
            </g>
          );
        })}
        <Curve points={polyline(b1)} color={C1} width={3} />
        <Curve points={polyline(b2)} color={C2} width={3} />
        <Arrow from={bezPos(b1, 0.47)} to={bezPos(b1, 0.55)} color={C1} width={3} headSize={11} />
        <Arrow from={bezPos(b2, 0.47)} to={bezPos(b2, 0.55)} color={C2} width={3} headSize={11} />
        <Draggable value={c1} onChange={(p) => setC1(clampP(p))} color={C1} r={5} snap={0.05} name={en ? "Path 1 control 1" : "Control 1 del camino 1"} />
        <Draggable value={d1} onChange={(p) => setD1(clampP(p))} color={C1} r={5} snap={0.05} name={en ? "Path 1 control 2" : "Control 2 del camino 1"} />
        <Draggable value={c2} onChange={(p) => setC2(clampP(p))} color={C2} r={5} snap={0.05} name={en ? "Path 2 control 1" : "Control 1 del camino 2"} />
        <Draggable value={d2} onChange={(p) => setD2(clampP(p))} color={C2} r={5} snap={0.05} name={en ? "Path 2 control 2" : "Control 2 del camino 2"} />
        <Draggable value={A} onChange={(p) => setA(clampP(p))} color="var(--ink)" r={7} label="A" labelOffset={[-14, -14]} snap={0.05} name={en ? "Point A" : "Punto A"} />
        <Draggable value={B} onChange={(p) => setB(clampP(p))} color="var(--ink)" r={7} label="B" labelOffset={[14, -14]} snap={0.05} name={en ? "Point B" : "Punto B"} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>{en ? 'Work accumulated from A (horizontal axis: fraction of path traversed)' : 'Trabajo acumulado desde A (eje horizontal: fracción del camino recorrida)'}</div>
        <Plot x={[0, 1]} y={cumRange} equal={false} height={150} grid="major" xStep={0.25} margin={{ left: 34, bottom: 22, top: 8, right: 10 }} ariaLabel={en ? "Work accumulated along each path" : "Trabajo acumulado a lo largo de cada camino"}>
          {pot !== null && <Segment from={[0, pot]} to={[1, pot]} color="var(--ink-2)" width={1.2} dashed />}
          {res.w1 && <Curve points={res.w1.cum.map((v, i) => [i / 100, v] as Vec2)} color={C1} width={2.5} />}
          {res.w2 && <Curve points={res.w2.cum.map((v, i) => [i / 100, v] as Vec2)} color={C2} width={2.5} />}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'path 1: $W_1 = \\int_{P_1} \\vb{F}\\cdot\\dd\\vb{r}$' : 'camino 1: $W_1 = \\int_{P_1} \\vb{F}\\cdot\\dd\\vb{r}$', color: C1, kind: 'line' },
            { label: en ? 'path 2: $W_2$' : 'camino 2: $W_2$', color: C2, kind: 'line' },
            ...(spec.pot
              ? [
                  { label: en ? 'below, dashed: $f(B) - f(A)$' : 'abajo, discontinua: $f(B) - f(A)$', color: 'var(--ink-2)', kind: 'dash' as const },
                  { label: en ? 'potential contours' : 'curvas de nivel del potencial', color: 'var(--viz-axis)', kind: 'line' as const },
                ]
              : []),
          ]}
        />
      </div>
    </Widget>
  );
}
