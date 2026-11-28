import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Polygon, Button, Readout, Legend, Player, useStepper, useNarrow, rng, num, type Vec2 } from '@/widgets/kit';
import { POS, NEG, ROC_C, GOOD, BAD, TIE, sweep, PlotText, RectXY } from './lib';

/*
  Interactivo 4 de m11-l07: el AUC cuenta pares.
  Pregunta: ¿por qué el área bajo la ROC es la probabilidad de que un positivo puntúe más que un negativo?
  Datos: el ejemplo de la lección (6 positivos y 8 negativos, con un empate en 0.55) o una muestra aleatoria del modelo
  binormal (d' = 1, puntuación σ(s) redondeada a 0.02, lo que a veces produce empates).
  Arriba, las puntuaciones en una recta y el par que se compara. Abajo, el cuadrado ROC dividido en una rejilla
  n₋ × n₊: la columna j es el j-ésimo negativo y la fila i el i-ésimo positivo, ambos de mayor a menor puntuación.
  La celda (i, j) queda bajo la ROC exactamente cuando el positivo i supera al negativo j (media celda si empatan).
  La animación recorre los pares columna a columna, colorea cada celda y traza la ROC a la vez.
*/

const EX_POS = [0.92, 0.81, 0.7, 0.55, 0.43, 0.3];
const EX_NEG = [0.76, 0.62, 0.55, 0.47, 0.35, 0.22, 0.14, 0.05];

function randomSample(seed: number) {
  const R = rng(seed);
  const sig = (z: number) => 1 / (1 + Math.exp(-z));
  const q = (v: number) => Math.min(0.95, Math.max(0.05, Math.round(sig(v) * 50) / 50));
  const pos = Array.from({ length: 6 }, () => q(R.normal() * 1.1 + 0.6));
  const neg = Array.from({ length: 8 }, () => q(R.normal() * 1.1 - 0.5));
  return { pos, neg };
}

export default function AucPairs({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [seed, setSeed] = useState(0);
  const data = useMemo(() => (seed === 0 ? { pos: EX_POS, neg: EX_NEG } : randomSample(seed)), [seed]);
  const pos = useMemo(() => [...data.pos].sort((a, b) => b - a), [data]);
  const neg = useMemo(() => [...data.neg].sort((a, b) => b - a), [data]);
  const P = pos.length;
  const N = neg.length;
  const total = P * N;
  const stepper = useStepper(total + 1, { interval: 380, startAtEnd: true });
  const k = stepper.step; // pares ya comparados

  // par k-ésimo (columna j = negativo, fila i = positivo)
  const pairAt = (m: number) => ({ j: Math.floor(m / P), i: m % P });
  const verdict = (i: number, j: number) => (pos[i] > neg[j] ? 1 : pos[i] < neg[j] ? -1 : 0);

  let good = 0;
  let bad = 0;
  let ties = 0;
  for (let m = 0; m < k; m++) {
    const { i, j } = pairAt(m);
    const v = verdict(i, j);
    if (v > 0) good++;
    else if (v < 0) bad++;
    else ties++;
  }
  const colsDone = Math.floor(k / P);

  const roc: Vec2[] = useMemo(() => sweep(pos, neg).map((p) => [p.fp / N, p.tp / P]), [pos, neg, N, P]);
  const aucFinal = useMemo(() => {
    let g = 0;
    for (let i = 0; i < P; i++) for (let j = 0; j < N; j++) g += pos[i] > neg[j] ? 1 : pos[i] === neg[j] ? 0.5 : 0;
    return g / total;
  }, [pos, neg, P, N, total]);

  // ROC trazada hasta x = colsDone / N (interpolando un tramo diagonal si lo corta)
  const X = colsDone / N;
  const rocDrawn: Vec2[] = [];
  for (let m = 0; m < roc.length; m++) {
    if (roc[m][0] <= X + 1e-12) rocDrawn.push(roc[m]);
    else {
      const a = roc[m - 1];
      const b = roc[m];
      if (b[0] > a[0] && X > a[0]) rocDrawn.push([X, a[1] + ((b[1] - a[1]) * (X - a[0])) / (b[0] - a[0])]);
      break;
    }
  }
  // área bajo la ROC trazada
  let areaDrawn = 0;
  for (let m = 1; m < rocDrawn.length; m++) areaDrawn += (rocDrawn[m][0] - rocDrawn[m - 1][0]) * (rocDrawn[m][1] + rocDrawn[m - 1][1]) * 0.5;

  const cur = k < total ? pairAt(k) : null;
  const curV = cur ? verdict(cur.i, cur.j) : 0;
  const curColor = curV > 0 ? GOOD : curV < 0 ? BAD : TIE;

  const cellW = 1 / N;
  const cellH = 1 / P;
  const lblStyle = { fontWeight: 500, fontSize: narrow ? 9 : 10.5, fill: 'var(--viz-text)' } as const;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        stepper.setPlaying(false);
        stepper.setStep(total);
        setSeed(0);
      }}
      hint={en ? "Play the animation or advance pair by pair. Each cell is a (positive, negative) pair: green if the positive scores higher, red if lower, half yellow for a tie." : "Reproduce la animación o avanza par a par. Cada celda es un par (positivo, negativo): verde si el positivo puntúa más, rojo si menos, media celda amarilla si empatan."}
      controls={
        <>
          <Player stepper={stepper} label={(s) => (s >= total ? `${en ? 'all' : 'los'} ${total} ${en ? 'pairs' : 'pares'}` : `${en ? 'pair' : 'par'} ${s + 1} ${en ? 'of' : 'de'} ${total}`)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                setSeed((s) => s + 1);
                stepper.setPlaying(false);
                stepper.setStep(total);
              }}
            >
              {en ? 'Random sample' : 'Muestra aleatoria'}
            </Button>
            {seed !== 0 && (
              <Button
                onClick={() => {
                  setSeed(0);
                  stepper.setPlaying(false);
                  stepper.setStep(total);
                }}
              >
                {en ? 'Lesson example' : 'Ejemplo de la lección'}
              </Button>
            )}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Pairs compared" : "Pares comparados"} value={`${k} ${en ? 'of' : 'de'} ${total}`} />
          <Readout label={en ? "Correctly ordered" : "Bien ordenados"} value={String(good)} color={GOOD} />
          <Readout label={en ? "Reversed" : "Invertidos"} value={String(bad)} color={BAD} />
          <Readout label={en ? "Ties (worth ½)" : "Empates (cuentan ½)"} value={String(ties)} color={TIE} />
          <Readout label={en ? "(correct + ½ ties) / total pairs" : "(bien + ½ empates) / total de pares"} value={num((good + ties / 2) / total, 4)} emphasis />
          <Readout label={en ? "Area under drawn ROC" : "Área bajo la ROC trazada"} value={num(areaDrawn, 4)} color={ROC_C} emphasis />
          {k >= total && <Readout label="AUC final" value={num(aucFinal, 4)} />}
        </>
      }
    >
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 0.1rem 0.2rem' }}>{en ? 'Scores' : 'Puntuaciones'}</div>
      <Plot x={[-0.06, 1.06]} y={[-1.25, 1]} equal={false} height={narrow ? 100 : 112} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 6, bottom: 2 }} ariaLabel={en ? "Positive and negative scores on a line" : "Puntuaciones de positivos y negativos en una recta"}>
        <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1} />
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <PlotText key={v} at={[v, -1.05]} style={lblStyle}>
            {num(v, 2)}
          </PlotText>
        ))}
        <PlotText at={[-0.035, 0.55]} style={{ ...lblStyle, fontWeight: 700 }}>
          +
        </PlotText>
        <PlotText at={[-0.035, -0.55]} style={{ ...lblStyle, fontWeight: 700 }}>
          −
        </PlotText>
        {cur && <Segment from={[pos[cur.i], 0.55]} to={[neg[cur.j], -0.55]} color={curColor} width={3} />}
        {pos.map((s, i) => (
          <PointMark key={`p${i}`} at={[s, 0.55]} color={POS} r={cur && cur.i === i ? 7 : 5} />
        ))}
        {neg.map((s, j) => (
          <PointMark key={`n${j}`} at={[s, -0.55]} color={NEG} r={cur && cur.j === j ? 7 : 5} />
        ))}
      </Plot>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem 0.2rem' }}>
        {`${en ? 'ROC square = grid of' : 'Cuadrado ROC = rejilla de'} ${N} ${en ? 'negatives' : 'negativos'} × ${P} ${en ? 'positives (descending score)' : 'positivos (de mayor a menor puntuación)'}`}
      </div>
      <div style={{ maxWidth: 520, margin: '0 auto' }}>
        <Plot x={[-0.13, 1.03]} y={[-0.12, 1.03]} equal grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={en ? "Pair grid and ROC curve" : "Rejilla de pares y curva ROC"}>
          {Array.from({ length: k }, (_, m) => {
            const { i, j } = pairAt(m);
            const v = verdict(i, j);
            const x0 = j * cellW;
            const y0 = i * cellH;
            if (v === 0)
              return (
                <g key={m}>
                  <RectXY x0={x0} x1={x0 + cellW} y0={y0} y1={y0 + cellH} fill={TIE} opacity={0.12} />
                  {/* con un empate la ROC cruza la celda en diagonal: queda debajo el triángulo inferior derecho */}
                  <Polygon points={[[x0, y0], [x0 + cellW, y0], [x0 + cellW, y0 + cellH]]} fill={TIE} fillOpacity={0.55} />
                </g>
              );
            return <RectXY key={m} x0={x0} x1={x0 + cellW} y0={y0} y1={y0 + cellH} fill={v > 0 ? GOOD : BAD} opacity={0.42} />;
          })}
          {Array.from({ length: N + 1 }, (_, j) => (
            <Segment key={`v${j}`} from={[j * cellW, 0]} to={[j * cellW, 1]} color="var(--viz-grid)" width={1} />
          ))}
          {Array.from({ length: P + 1 }, (_, i) => (
            <Segment key={`h${i}`} from={[0, i * cellH]} to={[1, i * cellH]} color="var(--viz-grid)" width={1} />
          ))}
          <Segment from={[0, 0]} to={[1, 1]} color="var(--ink-3)" width={1} dashed />
          {cur && <RectXY x0={cur.j * cellW} x1={(cur.j + 1) * cellW} y0={cur.i * cellH} y1={(cur.i + 1) * cellH} fill="none" stroke="var(--ink)" strokeWidth={2.5} />}
          {rocDrawn.length > 1 && <Curve points={rocDrawn} color={ROC_C} width={3} />}
          {neg.map((s, j) => (
            <PlotText key={`cn${j}`} at={[(j + 0.5) * cellW, 0]} offset={[0, 11]} style={{ ...lblStyle, fill: cur && cur.j === j ? 'var(--ink)' : 'var(--viz-text)' }}>
              {num(s, 2)}
            </PlotText>
          ))}
          {pos.map((s, i) => (
            <PlotText key={`cp${i}`} at={[0, (i + 0.5) * cellH]} anchor="end" offset={[-4, 0]} style={{ ...lblStyle, fill: cur && cur.i === i ? 'var(--ink)' : 'var(--viz-text)' }}>
              {num(s, 2)}
            </PlotText>
          ))}
        </Plot>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'positive (rows)' : 'positivo (filas)', color: POS, kind: 'dot' },
            { label: en ? 'negative (columns)' : 'negativo (columnas)', color: NEG, kind: 'dot' },
            { label: en ? 'correctly ordered' : 'bien ordenado', color: GOOD, kind: 'area' },
            { label: en ? 'reversed' : 'invertido', color: BAD, kind: 'area' },
            { label: en ? 'tie' : 'empate', color: TIE, kind: 'area' },
            { label: 'ROC', color: ROC_C, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
