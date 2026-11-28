import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Curve,
  Polygon,
  PointMark,
  Draggable,
  Label,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  ControlGroup,
  Player,
  useStepper,
  useNarrow,
  VIZ,
  type Vec2,
} from '@/widgets/kit';
import { buildHull, evalLine, meetX, short, type Line } from './lib';

/*
  Interactivo 2 de m08-l17: la envolvente inferior de rectas (convex hull trick).
  Pregunta: ¿por qué min_j (a_j x + b_j) se puede responder sin mirar todas las rectas, y por qué con pendientes
  decrecientes y consultas crecientes basta un puntero que solo avanza?
  Las rectas se insertan una a una con pendientes decrecientes; la envolvente inferior se redibuja y las rectas
  dominadas se marcan al ser eliminadas, con las dos intersecciones del criterio. El lector arrastra las rectas
  (cambia su ordenada) y mueve la consulta x: en modo puntero, el puntero solo avanza, y si la consulta retrocede
  el resultado sale mal; en modo búsqueda binaria se cuentan las comparaciones.
*/

const XS = [0.7, 2.13, 3.56, 4.99, 6.42, 7.85, 9.28];
const SLOPES = [1.6, 1.0, 0.55, 0.2, -0.3, -0.75, -1.3];
const B0 = [0.6, 1.56, 3.4, 4.28, 6.98, 10.9, 14.58];
const NL = SLOPES.length;
const X0 = 0;
const X1 = 10;
const Y0 = -1.7;
const Y1 = 9;
const color = (j: number) => VIZ(j + 1);

type Mode = 'ptr' | 'bin';

export default function ConvexHullTrick({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [bs, setBs] = useState<number[]>(B0);
  const [x, setX] = useState(2.4);
  const [queries, setQueries] = useState<number[]>([2.4]);
  const [mode, setMode] = useState<Mode>('ptr');
  const stepper = useStepper(NL, { interval: 1100, startAtEnd: true });
  const narrow = useNarrow();
  const step = stepper.step;

  const lines: Line[] = useMemo(() => SLOPES.map((m, j) => ({ m, b: bs[j] })), [bs]);
  const events = useMemo(() => buildHull(lines), [lines]);
  const ev = events[step];
  const hull = ev.hull;
  const inserted = step + 1;
  const poppedEver = new Set<number>();
  for (let k = 0; k <= step; k++) for (const p of events[k].popped) poppedEver.add(p.j);
  const poppedNow = new Set(ev.popped.map((p) => p.j));

  // tramos de la envolvente: recta hull[i] gana en [bp[i], bp[i+1]]
  const bp = [X0, ...hull.slice(0, -1).map((j, i) => meetX(lines[j], lines[hull[i + 1]])), X1].map((v) => Math.min(X1, Math.max(X0, v)));
  const envPts: Vec2[] = [];
  hull.forEach((j, i) => {
    envPts.push([bp[i], evalLine(lines[j], bp[i])]);
    envPts.push([bp[i + 1], evalLine(lines[j], bp[i + 1])]);
  });

  // mínimo verdadero entre las rectas insertadas
  let best = 0;
  for (let j = 1; j < inserted; j++) if (evalLine(lines[j], x) < evalLine(lines[best], x)) best = j;
  const yMin = evalLine(lines[best], x);

  // puntero: reproduce la serie de consultas sobre la envolvente actual
  let ptr = 0;
  let moves = 0;
  let decreasing = false;
  queries.forEach((q, t) => {
    if (t > 0 && q < queries[t - 1] - 1e-12) decreasing = true;
    while (ptr + 1 < hull.length && evalLine(lines[hull[ptr + 1]], q) <= evalLine(lines[hull[ptr]], q)) {
      ptr++;
      moves++;
    }
  });
  const ptrLine = hull[ptr];
  const ptrWrong = mode === 'ptr' && evalLine(lines[ptrLine], x) > yMin + 1e-9;

  // búsqueda binaria sobre los cortes
  let lo = 0;
  let hi = hull.length - 1;
  let comps = 0;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    comps++;
    if (meetX(lines[hull[mid]], lines[hull[mid + 1]]) <= x) lo = mid + 1;
    else hi = mid;
  }

  const answerLine = mode === 'ptr' ? ptrLine : hull[lo];

  const onX = (v: number) => {
    setX(v);
    setQueries((q) => (q.length && Math.abs(q[q.length - 1] - v) < 1e-12 ? q : [...q.slice(-400), v]));
  };

  const reset = () => {
    setBs(B0);
    setX(2.4);
    setQueries([2.4]);
    setMode('ptr');
    stepper.setPlaying(false);
    stepper.setStep(NL - 1);
  };

  const pop = ev.popped[0];
  const popInfo = pop
    ? {
        a: meetX(lines[pop.prev], lines[ev.added]),
        b: meetX(lines[pop.prev], lines[pop.j]),
      }
    : null;

  const stripY0 = -1.45;
  const stripY1 = -0.95;

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Advance insertions, drag points to move lines, and slide query $x$. Try moving $x$ left in pointer mode.' : 'Avanza las inserciones, arrastra los puntos para mover las rectas y desliza la consulta $x$. Prueba a mover $x$ hacia la izquierda en modo puntero.'}
      controls={
        <>
          <ControlGroup title={en ? 'Line insertion' : 'Inserción de rectas'}>
            <Player stepper={stepper} label={(s) => `${s + 1} ${en ? 'of' : 'de'} ${NL}`} />
          </ControlGroup>
          <Slider label={en ? 'Query $x$' : 'Consulta $x$'} value={x} min={X0} max={X1} step={0.05} onChange={onX} format={(v) => v.toFixed(2)} color="var(--ink)" />
          <Segmented<Mode>
            label={en ? 'Query method' : 'Cómo se responde'}
            value={mode}
            options={[
              { value: 'ptr', label: en ? 'Pointer' : 'Puntero' },
              { value: 'bin', label: en ? 'Binary search' : 'Búsqueda binaria' },
            ]}
            onChange={setMode}
          />
          {mode === 'ptr' && (
            <Button onClick={() => setQueries([x])}>{en ? 'New query sequence' : 'Nueva serie de consultas'}</Button>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Lines on the envelope' : 'Rectas en la envolvente'} value={`${hull.length} ${en ? 'of' : 'de'} ${inserted}`} />
          <Readout label={`${en ? 'Minimum' : 'Mínimo'} ${en ? 'at' : 'en'} x = ${x.toFixed(2)}`} value={`${short(yMin, 2)}  (ℓ${best})`} emphasis />
          <Readout label={en ? 'Method answer' : 'Respuesta del método'} value={`ℓ${answerLine}`} color={color(answerLine)} />
          {mode === 'ptr' ? (
            <Readout label={en ? 'Pointer advances / queries' : 'Avances del puntero / consultas'} value={`${moves} / ${queries.length}`} />
          ) : (
            <Readout label={en ? 'Search comparisons' : 'Comparaciones de la búsqueda'} value={`${comps}  (⌈log₂ ${hull.length}⌉ = ${Math.ceil(Math.log2(Math.max(1, hull.length)))})`} />
          )}
          <Readout label={en ? 'Naive method evaluations' : 'Evaluaciones del método ingenuo'} value={`${inserted} ${en ? 'per query' : 'por consulta'}`} />
          {ptrWrong ? (
            <Callout tone="warn">
              <RichText text={en ? `The pointer stayed at $\\ell_{${ptrLine}}$, but the minimum at $x$ is $\\ell_{${best}}$: a query moved backward and the pointer never moves back. Nonmonotone queries require binary search.` : `El puntero se quedó en $\\ell_{${ptrLine}}$, pero el mínimo en $x$ es $\\ell_{${best}}$: una consulta retrocedió y el puntero no vuelve atrás. Con consultas no monótonas hace falta la búsqueda binaria.`} />
            </Callout>
          ) : popInfo ? (
            <Callout tone="info">
              <RichText
                text={en ? `Inserting $\\ell_{${ev.added}}$ makes $\\ell_{${pop.j}}$ redundant: $\\ell_{${pop.prev}}$ and $\\ell_{${ev.added}}$ intersect at $x = ${popInfo.a.toFixed(2)}$, left of where $\\ell_{${pop.j}}$ would start winning ($x = ${popInfo.b.toFixed(2)}$).` : `Al insertar $\\ell_{${ev.added}}$ sobra $\\ell_{${pop.j}}$: $\\ell_{${pop.prev}}$ y $\\ell_{${ev.added}}$ se cortan en $x = ${popInfo.a.toFixed(2)}$, a la izquierda de donde $\\ell_{${pop.j}}$ empezaría a ganar ($x = ${popInfo.b.toFixed(2)}$).`}
              />
            </Callout>
          ) : mode === 'ptr' && decreasing ? (
            <Callout tone="info">
              <RichText text={en ? 'Some queries decreased; this time the pointer is correct, but that is not guaranteed.' : 'Ha habido consultas decrecientes; esta vez el puntero acierta, pero no está garantizado.'} />
            </Callout>
          ) : null}
        </>
      }
    >
      <Plot x={[X0, X1]} y={[Y0, Y1]} equal={false} height={narrow ? 320 : 400} grid="major" xStep={1} yStep={2} ticks={!narrow} ariaLabel={en ? 'Lines, lower envelope and query' : 'Rectas, envolvente inferior y consulta'}>
        {/* rectas eliminadas en pasos anteriores, muy tenues */}
        {lines.map((l, j) =>
          j < inserted && poppedEver.has(j) && !poppedNow.has(j) ? (
            <Segment key={`g${j}`} from={[X0, evalLine(l, X0)]} to={[X1, evalLine(l, X1)]} color={color(j)} width={1.2} opacity={0.18} dashed />
          ) : null,
        )}
        {/* envolvente inferior */}
        <Curve points={envPts} color="var(--accent)" width={9} opacity={0.22} />
        {lines.map((l, j) => {
          if (j >= inserted || (poppedEver.has(j) && !poppedNow.has(j))) return null;
          const gone = poppedNow.has(j);
          const onHull = hull.includes(j);
          return (
            <Segment
              key={j}
              from={[X0, evalLine(l, X0)]}
              to={[X1, evalLine(l, X1)]}
              color={gone ? 'var(--viz-8)' : color(j)}
              width={onHull ? 2.2 : 1.6}
              opacity={gone ? 0.75 : onHull ? 0.95 : 0.5}
              dashed={gone}
            />
          );
        })}
        <Curve points={envPts} color="var(--ink)" width={2.4} opacity={0.85} />
        {/* criterio de eliminación */}
        {popInfo && (
          <>
            <PointMark at={[popInfo.a, evalLine(lines[ev.added], popInfo.a)]} color="var(--ink-2)" r={4.5} />
            <PointMark at={[popInfo.b, evalLine(lines[pop!.j], popInfo.b)]} color="var(--viz-8)" r={4.5} hollow />
          </>
        )}
        {/* tramos de la envolvente sobre el eje y el puntero */}
        {hull.map((j, i) => (
          <Polygon
            key={`s${i}`}
            points={[
              [bp[i], stripY0],
              [bp[i + 1], stripY0],
              [bp[i + 1], stripY1],
              [bp[i], stripY1],
            ]}
            fill={color(j)}
            fillOpacity={0.55}
          />
        ))}
        {(() => {
          const i = mode === 'ptr' ? ptr : lo;
          return (
            <Polygon
              points={[
                [bp[i], stripY0 - 0.12],
                [bp[i + 1], stripY0 - 0.12],
                [bp[i + 1], stripY1 + 0.12],
                [bp[i], stripY1 + 0.12],
              ]}
              fill="none"
              stroke={ptrWrong ? 'var(--viz-8)' : 'var(--ink)'}
              width={2.2}
              fillOpacity={0}
            />
          );
        })()}
        {/* consulta */}
        <Segment from={[x, stripY1]} to={[x, Y1]} color="var(--ink-2)" width={1.2} dashed />
        <PointMark at={[x, yMin]} color={color(best)} r={6} />
        {mode === 'ptr' && ptrWrong && <PointMark at={[x, evalLine(lines[ptrLine], x)]} color="var(--viz-8)" r={5.5} hollow />}
        {/* asas y etiquetas */}
        {lines.map((l, j) => {
          if (j >= inserted) return null;
          const hx = XS[j];
          const hy = evalLine(l, hx);
          return (
            <g key={`h${j}`}>
              {hy > Y0 && hy < Y1 && (
                <Label at={[hx, hy]} tex={`\\ell_{${j}}`} offset={[6, -24]} color={color(j)} size={13} />
              )}
              <Draggable
                value={[hx, Math.min(Y1 - 0.2, Math.max(Y0 + 0.8, hy))]}
                onChange={(p) => setBs((b) => b.map((v, k) => (k === j ? Math.round((p[1] - SLOPES[j] * hx) * 100) / 100 : v)))}
                constrain={(p) => [hx, Math.min(Y1 - 0.2, Math.max(Y0 + 0.8, p[1]))]}
                color={color(j)}
                r={5.5}
                name={`${en ? 'line' : 'recta'} ${j}`}
              />
            </g>
          );
        })}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'lower envelope' : 'envolvente inferior', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'line removed this step' : 'recta eliminada en este paso', color: 'var(--viz-8)', kind: 'dash' },
            { label: en ? 'bands: winning line for each $x$ interval; the frame is the method’s interval' : 'franjas: qué recta gana en cada tramo de $x$; el marco es el tramo del método', color: 'var(--accent)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
