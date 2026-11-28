import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  PointMark,
  FunctionGraph,
  Label,
  Slider,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  useNarrow,
  usePlot,
  num,
} from '@/widgets/kit';
import { BATTERS, AT_BATS, batterStats, batterSSE, avg } from './lib';

/*
  Interactivo 3 de m05-l23: los bateadores de Efron y Morris.
  Pregunta: ¿cuánto conviene contraer los promedios de 18 jugadores tras 45 turnos para predecir el resto de la temporada?
  Cada fila es un jugador: el punto azul es su promedio en los primeros 45 turnos, el anillo su promedio en el resto de
  la temporada de 1970 y la flecha lleva al pronóstico ȳ + c (yᵢ − ȳ), aguamarina si mejora al EMV y roja si empeora.
  Debajo, el error cuadrático total del pronóstico en función de c: una parábola cuyo mínimo (que solo se conoce a
  posteriori) cae muy cerca del c que James-Stein calcula sin ver el resto de la temporada.
*/

const C_X = 'var(--viz-1)';
const C_JS = 'var(--viz-5)';
const C_GOOD = 'var(--viz-3)';
const C_BAD = 'var(--viz-8)';
const C_TRUE = 'var(--ink-2)';
const C_CURVE = 'var(--viz-2)';

export default function BaseballShrinkage({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const st = useMemo(() => batterStats(), []);
  const [c, setC] = useState(0.6);

  const pred = st.y.map((v) => st.ybar + c * (v - st.ybar));
  const sse = batterSSE(c, st.y, st.ybar);
  const sseMLE = batterSSE(1, st.y, st.ybar);
  const sseJS = batterSSE(st.cJS, st.y, st.ybar);
  const better = BATTERS.filter((b, i) => Math.abs(pred[i] - b.rest) < Math.abs(st.y[i] - b.rest) - 1e-12).length;
  const worse = BATTERS.filter((b, i) => Math.abs(pred[i] - b.rest) > Math.abs(st.y[i] - b.rest) + 1e-12).length;

  const k = BATTERS.length;
  const xlo = 0.13;
  const xhi = 0.42;
  const nameW = narrow ? 78 : 96;
  const ymaxSSE = 0.085;

  return (
    <Widget
      locale={locale}
      onReset={() => setC(0.6)}
      hint={en ? 'Lower the factor $c$ from 1 (the MLE) and inspect total error; try the James–Stein value and compare it with the minimum of the parabola.' : 'Baja el factor $c$ desde 1 (el EMV) y mira el error total; prueba el valor de James-Stein y compáralo con el mínimo de la parábola.'}
      controls={
        <>
          <Slider label={en ? 'Shrinkage factor $c$' : 'Factor de contracción $c$'} value={c} min={0} max={1} step={0.005} onChange={setC} format={(v) => num(v, 3)} color={C_JS} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setC(1)}>{en ? 'MLE (c = 1)' : 'EMV (c = 1)'}</Button>
            <Button variant="primary" onClick={() => setC(Math.round(st.cJS * 1000) / 1000)}>
              {`James-Stein (c = ${num(st.cJS, 3)})`}
            </Button>
            <Button onClick={() => setC(0)}>{en ? 'Grand mean (c = 0)' : 'Media global (c = 0)'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Grand mean $\\bar{y}$' : 'Media global $\\bar{y}$'} value={avg(st.ybar)} />
          <Readout label={en ? 'Total error with this $c$' : 'Error total con este $c$'} value={num(sse, 4)} emphasis color={C_CURVE} />
          <Readout label={en ? 'MLE error · JS' : 'Error del EMV · JS'} value={`${num(sseMLE, 4)} · ${num(sseJS, 4)}`} />
          <Readout label={en ? 'MLE / this $c$' : 'EMV / este $c$'} value={num(sseMLE / sse, 2)} />
          <Readout label={en ? 'Improve · worsen' : 'Mejoran · empeoran'} value={`${better} · ${worse}`} />
          <Readout label={en ? 'Optimal $c$ in hindsight' : '$c$ óptimo a posteriori'} value={num(st.cStar, 3)} />
          {Math.abs(c - st.cJS) < 0.004 ? (
            <Callout tone="good">
              <RichText text={en ? `James–Stein chooses $c = ${num(st.cJS, 3)}$ using only the first 45 at-bats; the best $c$ with the whole season known is ${num(st.cStar, 3)}. Error falls from ${num(sseMLE, 4)} to ${num(sseJS, 4)}.` : `James-Stein elige $c = ${num(st.cJS, 3)}$ solo con los 45 primeros turnos; el mejor $c$ con la temporada completa en la mano es ${num(st.cStar, 3)}. El error baja de ${num(sseMLE, 4)} a ${num(sseJS, 4)}.`} />
            </Callout>
          ) : c > 0.95 ? (
            <Callout tone="info">
              <RichText text={en ? 'With $c = 1$, each player is predicted by their own average: the MLE. Clemente, at .400, will not repeat that mark.' : 'Con $c = 1$ cada jugador se predice con su propio promedio: es el EMV. Clemente, con .400, no repetirá esa marca.'} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
        <RichText text={en ? `Batting average: first ${AT_BATS} at-bats, forecast and rest of the 1970 season` : `Promedio de bateo: primeros ${AT_BATS} turnos, pronóstico y resto de la temporada de 1970`} />
      </div>
      <Plot x={[xlo, xhi]} y={[-0.6, k + 0.6]} equal={false} height={narrow ? 380 : 420} grid={false} axes={false} ticks={false} margin={{ left: nameW, right: 10, top: 4, bottom: 18 }} ariaLabel={en ? 'Observed averages, shrunk forecasts and averages for the rest of the season' : 'Promedios observados, pronósticos contraídos y promedios del resto de la temporada'}>
        {[0.15, 0.2, 0.25, 0.3, 0.35, 0.4].map((t) => (
          <g key={t}>
            <Segment from={[t, 0.3]} to={[t, k + 0.5]} color="var(--viz-grid)" width={1} />
            <Label at={[t, -0.6]} text={avg(t)} offset={[0, 2]} size={11} color="var(--viz-text)" />
          </g>
        ))}
        <Segment from={[st.ybar, 0.3]} to={[st.ybar, k + 0.5]} color={C_JS} width={1.5} dashed />
        {BATTERS.map((b, i) => {
          const y = k - i;
          const ok = Math.abs(pred[i] - b.rest) <= Math.abs(st.y[i] - b.rest) + 1e-12;
          return (
            <g key={b.name}>
              <NameLabel y={y} x={xlo} text={b.name} size={narrow ? 10.5 : 11.5} />
              <PointMark at={[b.rest, y]} color={C_TRUE} r={4.5} hollow />
              <PointMark at={[st.y[i], y]} color={C_X} r={3.5} />
              <Arrow from={[st.y[i], y]} to={[pred[i], y]} color={ok ? C_GOOD : C_BAD} width={2} headSize={7} />
            </g>
          );
        })}
      </Plot>
      <div style={{ marginTop: '0.2rem' }}>
        <Legend
          items={[
            { label: en ? 'first 45 at-bats $y_i$ (MLE)' : 'primeros 45 turnos $y_i$ (EMV)', color: C_X, kind: 'dot' },
            { label: en ? 'rest of the season' : 'resto de la temporada', color: C_TRUE, kind: 'dot' },
            { label: en ? 'forecast better than MLE' : 'pronóstico mejor que el EMV', color: C_GOOD, kind: 'arrow' },
            { label: en ? 'worse' : 'peor', color: C_BAD, kind: 'arrow' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.15rem 0.25rem' }}>
        <RichText text={en ? 'Total squared error $\\sum_i (\\bar y + c\\,(y_i - \\bar y) - \\text{rest}_i)^2$ versus $c$' : 'Error cuadrático total $\\sum_i (\\bar y + c\\,(y_i - \\bar y) - \\text{resto}_i)^2$ según $c$'} />
      </div>
      <Plot x={[0, 1]} y={[0, ymaxSSE]} equal={false} height={narrow ? 160 : 190} grid xStep={0.1} yStep={0.02} margin={{ left: 44, bottom: 20, top: 6, right: 10 }} xLabel="c" ariaLabel={en ? 'Total squared error versus shrinkage factor' : 'Error cuadrático total en función del factor de contracción'}>
        <FunctionGraph f={(x) => batterSSE(x, st.y, st.ybar)} domain={[0, 1]} color={C_CURVE} width={2.5} />
        <Segment from={[st.cJS, 0]} to={[st.cJS, ymaxSSE]} color={C_JS} width={1.5} dashed />
        <Segment from={[st.cStar, 0]} to={[st.cStar, ymaxSSE * 0.55]} color={C_TRUE} width={1.25} dashed />
        <Label at={[st.cJS, ymaxSSE]} text="James-Stein" offset={[40, 8]} size={11} color={C_JS} />
        <Label at={[st.cStar, ymaxSSE * 0.55]} text={en ? 'optimal' : 'óptimo'} offset={[-24, 0]} size={11} color={C_TRUE} />
        <PointMark at={[1, sseMLE]} color={C_X} r={4.5} />
        <Label at={[1, sseMLE]} text={en ? 'MLE' : 'EMV'} offset={[-22, -12]} size={11} color={C_X} />
        <PointMark at={[c, sse]} color={C_CURVE} r={6} />
      </Plot>
    </Widget>
  );
}

/** Nombre del jugador en el margen izquierdo, alineado a la derecha (Label del kit centra el texto y el SVG recorta el margen). */
function NameLabel({ x, y, text, size }: { x: number; y: number; text: string; size: number }) {
  const { sx, sy, overlay, width } = usePlot();
  if (!overlay) return null;
  return createPortal(
    <div
      style={{
        position: 'absolute',
        right: Math.round((width - sx(x) + 6) * 100) / 100,
        top: Math.round(sy(y) * 100) / 100,
        transform: 'translateY(-50%)',
        font: `500 ${size}px var(--font-sans)`,
        color: 'var(--ink-2)',
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
      }}
    >
      {text}
    </div>,
    overlay,
  );
}
