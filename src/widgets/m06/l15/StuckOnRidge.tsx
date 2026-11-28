import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Segment,
  FunctionGraph,
  Draggable,
  Segmented,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { COL, fNS, cdRunNS, dirDeriv, f, panelTitle, PlotText, type NSKind } from './lib';

/*
  Interactivo 3 de m06-l15: atascado en una arista.
  Pregunta: ¿por qué el descenso por coordenadas se detiene en puntos que no son mínimos?
  f(x, y) = |x − y| + ((x + y)/2 − 2)². El vértice de |x − y| (la diagonal) bloquea a la vez a las dos coordenadas: en (t, t),
  con 1 ≤ t ≤ 3, la pendiente lateral de f es ≥ 0 en las cuatro direcciones de los ejes y, sin embargo, a lo largo de la
  diagonal se puede bajar hasta (2, 2). Con el término separable |x| + |y| el fallo desaparece.
  El lector arrastra el punto inicial, reproduce las actualizaciones y ve las tres secciones 1D que explican el bloqueo.
*/

type Kind = NSKind;
const N = 8;
const P0: Vec2 = [4.2, 0.6];
const XR: [number, number] = [-0.6, 5.4];
const YR: [number, number] = [-0.6, 5.4];
const FSTAR: Record<Kind, number> = { coupled: 0, separable: 3 };
const STARTS: Vec2[] = (() => {
  const out: Vec2[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (2 * Math.PI * i) / 14 + 0.3;
    out.push([2.5 + 2.4 * Math.cos(a) * 1.05, 2.5 + 2.4 * Math.sin(a) * 1.05]);
  }
  return out;
})();
const R2 = Math.SQRT1_2;

/** Una sección 1D de f por el punto p en la dirección d, relativa a f(p). */
function Slice({ kind, p, d, title, color }: { kind: Kind; p: Vec2; d: Vec2; title: string; color: string }) {
  const g = (s: number) => fNS(kind, p[0] + s * d[0], p[1] + s * d[1]) - fNS(kind, p[0], p[1]);
  const { lo, hi } = useMemo(() => {
    let lo = 0;
    let hi = 0;
    for (let i = 0; i <= 80; i++) {
      const v = fNS(kind, p[0] + (-2 + (4 * i) / 80) * d[0], p[1] + (-2 + (4 * i) / 80) * d[1]) - fNS(kind, p[0], p[1]);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const pad = Math.max(0.3, 0.12 * (hi - lo));
    return { lo: lo - pad, hi: hi + pad };
  }, [kind, p, d]);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <Plot x={[-2, 2]} y={[lo, hi]} equal={false} height={104} grid={false} ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} ariaLabel={title}>
        <FunctionGraph f={g} domain={[-2, 2]} color={color} width={2.25} samples={160} />
        <PointMark at={[0, 0]} color="var(--ink)" r={4.5} />
      </Plot>
    </div>
  );
}

export default function StuckOnRidge({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<Kind>('coupled');
  const [p0, setP0] = useState<Vec2>(P0);
  const [ends, setEnds] = useState(false);
  const stepper = useStepper(N + 1, { interval: 650, startAtEnd: true });
  const narrow = useNarrow();
  const s = stepper.step;

  const run = useMemo(() => cdRunNS(kind, p0, N), [kind, p0]);
  const p = run[s];
  const fp = fNS(kind, p[0], p[1]);
  const gap = fp - FSTAR[kind];

  const levels = useMemo(() => [0.05, 0.2, 0.5, 1, 1.8, 3, 4.6, 6.6, 9, 12].map((d) => FSTAR[kind] + d), [kind]);
  const fCont = useMemo(() => (a: number, b: number) => fNS(kind, a, b), [kind]);

  const endPts = useMemo(() => (ends ? STARTS.map((q) => cdRunNS(kind, q, 60)[60]) : []), [ends, kind]);

  const axes: Vec2[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const axisSlopes = axes.map((d) => dirDeriv(kind, p, d));
  const minAxis = Math.min(...axisSlopes);
  const diagSlopes = [dirDeriv(kind, p, [R2, R2]), dirDeriv(kind, p, [-R2, -R2])];
  const minDiag = Math.min(...diagSlopes);
  const stuck = minAxis > -1e-4;

  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (gap < 1e-6) {
    note = kind === 'coupled'
      ? { tone: 'good', text: en ? 'You reached the minimum $(2, 2)$: it is the only point on the diagonal where that direction cannot decrease the objective. Try another start.' : 'Has llegado al mínimo $(2, 2)$: es el único punto de la diagonal en el que tampoco se puede bajar en esa dirección. Prueba otro arranque.' }
      : { tone: 'good', text: en ? 'Minimum reached: $f^\\star = 3$ at any point on the segment $x + y = 2$, $x, y \\ge 0$.' : 'Mínimo alcanzado: $f^\\star = 3$ en cualquier punto del segmento $x + y = 2$, $x, y \\ge 0$.' };
  } else if (stuck) {
    note = { tone: 'warn', text: en ? `**Stuck.** All four axis slopes are $\\ge 0$, so no coordinate update can decrease $f$. Along the diagonal, however, the slope is $${f(minDiag, 2)} < 0$: descent exists in a direction the method cannot take.` : `**Atascado.** Las cuatro pendientes sobre los ejes son $\\ge 0$, así que ninguna actualización de coordenada puede bajar $f$. Pero a lo largo de la diagonal la pendiente es $${f(minDiag, 2)} < 0$: hay descenso, solo que en una dirección que el método no puede tomar.` };
  } else if (kind === 'coupled') {
    note = { tone: 'info', text: en ? 'There is still a negative slope on an axis. Play updates until the point reaches the diagonal $y = x$.' : 'Todavía hay pendiente negativa sobre algún eje. Reproduce las actualizaciones hasta que el punto caiga sobre la diagonal $y = x$.' };
  } else {
    note = { tone: 'info', text: en ? 'With $\\abs{x} + \\abs{y}$, each coordinate encounters only its own kink; keep updating to reach a minimum.' : 'Con $\\abs{x} + \\abs{y}$, cada coordenada solo tropieza con su propio vértice; basta seguir actualizando para llegar a un mínimo.' };
  }

  const h = narrow ? 320 : 420;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setKind('coupled');
        setP0(P0);
        setEnds(false);
        stepper.setPlaying(false);
        stepper.setStep(N);
      }}
      hint={en ? "Drag the starting point (purple) and play. When it stops, inspect the three sections on the right: the point is a minimum along the axes but not along the diagonal. Switch to $\\abs{x} + \\abs{y}$." : "Arrastra el punto inicial (violeta) y reproduce. Cuando se detenga, mira las tres secciones de la derecha: sobre los ejes el punto es un mínimo, sobre la diagonal no. Cambia a $\\abs{x} + \\abs{y}$."}
      controls={
        <>
          <Segmented<Kind>
            label={en ? "Nonsmooth term" : "Término no suave"}
            value={kind}
            onChange={(k) => {
              setKind(k);
              stepper.setPlaying(false);
              stepper.setStep(N);
            }}
            options={[
              { value: 'coupled', label: en ? '|x − y| (coupled)' : '|x − y| (acoplado)' },
              { value: 'separable', label: '|x| + |y| (separable)' },
            ]}
          />
          <Toggle label={en ? "Endpoints of 14 starts" : "Dónde terminan 14 arranques"} checked={ends} onChange={setEnds} color={COL.stuck} />
          <Player locale={locale} stepper={stepper} label={() => `${s} ${en ? 'updates' : 'actualizaciones'}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Current point $(x, y)$" : "Punto actual $(x, y)$"} value={`(${f(p[0], 3)}, ${f(p[1], 3)})`} />
          <Readout label="$f - f^\star$" value={f(gap, 4)} emphasis />
          <Readout label={en ? "Minimum axis slope" : "Pendiente mínima sobre los ejes"} value={f(minAxis, 3)} color={COL.cd} />
          <Readout label={en ? "Minimum diagonal slope" : "Pendiente mínima sobre la diagonal"} value={f(minDiag, 3)} color={COL.gd} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={kind === 'coupled' ? (en ? 'Contours of $\\abs{x - y} + ((x + y)/2 - 2)^2$' : 'Curvas de nivel de $\\abs{x - y} + ((x + y)/2 - 2)^2$') : (en ? 'Contours of $\\abs{x} + \\abs{y} + ((x + y)/2 - 2)^2$' : 'Curvas de nivel de $\\abs{x} + \\abs{y} + ((x + y)/2 - 2)^2$')} />
          </div>
          <Plot x={XR} y={YR} height={h} grid={false} ticks={false} ariaLabel={en ? "Coordinate descent path on contours of f" : "Trayectoria del descenso por coordenadas sobre las curvas de nivel de f"}>
            <Contours f={fCont} levels={levels} color="var(--viz-4)" width={1} resolution={180} />
            {kind === 'coupled' ? (
              <>
                <Segment from={[-0.6, -0.6]} to={[5.4, 5.4]} color="var(--ink-3)" width={1} dashed />
                <Segment from={[1, 1]} to={[3, 3]} color={COL.stuck} width={6} opacity={0.55} />
                <PlotText at={[3, 3]} offset={[14, -12]} color={COL.stuck}>
                  {en ? 'gets stuck here' : 'se atasca aquí'}
                </PlotText>
                <PointMark at={[2, 2]} color="var(--ink)" r={6} hollow />
                <PlotText at={[2, 2]} offset={[24, 14]} color="var(--ink)">
                  (2, 2)
                </PlotText>
              </>
            ) : (
              <>
                <Segment from={[0, 2]} to={[2, 0]} color={COL.warm} width={6} opacity={0.6} />
                <PlotText at={[1, 1]} offset={[22, 4]} color="var(--ink)">
                  {en ? 'minima' : 'mínimos'}
                </PlotText>
              </>
            )}
            {endPts.map((q, i) => (
              <PointMark key={`e${i}`} at={q} color={kind === 'coupled' && Math.hypot(q[0] - 2, q[1] - 2) > 1e-6 ? COL.stuck : 'var(--ink)'} r={3.6} hollow />
            ))}
            <Curve points={run.slice(0, s + 1)} color={COL.cd} width={2.25} />
            {run.slice(0, s + 1).map((q, i) => (
              <PointMark key={`c${i}`} at={q} color={COL.cd} r={3} />
            ))}
            <PointMark at={p} color={COL.cd} r={6} />
            <Draggable
              value={p0}
              onChange={(v) => {
                stepper.setPlaying(false);
                setP0([Math.max(-0.4, Math.min(5.2, v[0])), Math.max(-0.4, Math.min(5.2, v[1]))]);
              }}
              color="var(--viz-7)"
              r={7}
              label="p₀"
              labelOffset={[-8, -14]}
              name={en ? "Starting point" : "Punto inicial"}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <Slice kind={kind} p={p} d={[1, 0]} title={en ? "$f$ moving only $x$ (axis 1)" : "$f$ al mover solo $x$ (el eje 1)"} color={COL.cd} />
          <Slice kind={kind} p={p} d={[0, 1]} title={en ? "$f$ moving only $y$ (axis 2)" : "$f$ al mover solo $y$ (el eje 2)"} color={COL.cd} />
          <Slice kind={kind} p={p} d={[R2, R2]} title={en ? "$f$ along the diagonal $(1, 1)/\\sqrt{2}$" : "$f$ a lo largo de la diagonal $(1, 1)/\\sqrt{2}$"} color={COL.gd} />
        </div>
      </div>
      <Legend
        items={[
          { label: en ? 'coordinate descent' : 'descenso por coordenadas', color: COL.cd },
          ...(kind === 'coupled'
            ? [{ label: en ? 'stuck points $(t, t)$, $1 \\le t \\le 3$' : 'puntos de atasco $(t, t)$, $1 \\le t \\le 3$', color: COL.stuck }]
            : [{ label: en ? 'minima of $f$ ($x + y = 2$, $x, y \\ge 0$)' : 'mínimos de $f$ ($x + y = 2$, $x, y \\ge 0$)', color: COL.warm }]),
          ...(ends ? [{ label: kind === 'coupled' ? (en ? 'endpoint (red: stuck)' : 'final de un arranque (rojo: atascado)') : (en ? 'endpoint' : 'final de un arranque'), color: kind === 'coupled' ? COL.stuck : 'var(--ink)', kind: 'dot' as const }] : []),
          { label: en ? 'section along the diagonal' : 'sección a lo largo de la diagonal', color: COL.gd },
        ]}
      />
    </Widget>
  );
}
