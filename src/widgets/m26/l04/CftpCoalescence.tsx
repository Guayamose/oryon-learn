import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Callout, Curve, Plot, PointMark, Readout, Slider, Widget, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const INITIAL_SEED = 2604;
const MAX_HORIZON = 64;
const STATIONARY = [6 / 13, 4 / 13, 3 / 13];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-7)'];
const PAIRS: [number, number][] = [[0, 1], [0, 2], [1, 2]];

// Fila de P elegida por inversión de su distribución acumulada con el mismo U.
// La función es creciente en el estado para cada U; P = [[.8,.2,0],[.3,.4,.3],[0,.4,.6]].
function update(state: number, u: number): number {
  if (state === 0) return u < 0.8 ? 0 : 1;
  if (state === 1) return u < 0.3 ? 0 : u < 0.7 ? 1 : 2;
  return u < 0.4 ? 1 : 2;
}

/** Resuelve A X = B por eliminación con pivote parcial, para el pequeño sistema de pares. */
function solve(A: number[][], B: number[][]): number[][] {
  const matrix = A.map((row, i) => [...row, ...B[i]]);
  const n = A.length;
  for (let j = 0; j < n; j++) {
    let pivot = j;
    for (let i = j + 1; i < n; i++) if (Math.abs(matrix[i][j]) > Math.abs(matrix[pivot][j])) pivot = i;
    [matrix[j], matrix[pivot]] = [matrix[pivot], matrix[j]];
    const divisor = matrix[j][j];
    for (let k = j; k < 2 * n; k++) matrix[j][k] /= divisor;
    for (let i = 0; i < n; i++) {
      if (i === j) continue;
      const factor = matrix[i][j];
      for (let k = j; k < 2 * n; k++) matrix[i][k] -= factor * matrix[j][k];
    }
  }
  return matrix.map((row) => row.slice(n));
}

/**
 * Ley exacta al detenerse en la primera coalescencia hacia delante.
 * Integramos los cinco intervalos donde el mapa común es constante. Q describe
 * pares distintos (0,1), (0,2), (1,2); R describe absorción en (0,0), (1,1),
 * (2,2). La fila inicial es (0,2) de (I-Q)^(-1)R. No es una simulación.
 */
function forwardLaw(): number[] {
  const breaks = [0, 0.3, 0.4, 0.7, 0.8, 1];
  const Q = PAIRS.map(() => [0, 0, 0]);
  const R = PAIRS.map(() => [0, 0, 0]);
  for (let j = 0; j < breaks.length - 1; j++) {
    const u = (breaks[j] + breaks[j + 1]) / 2;
    const weight = breaks[j + 1] - breaks[j];
    PAIRS.forEach(([lo, hi], i) => {
      const a = update(lo, u);
      const b = update(hi, u);
      if (a === b) R[i][a] += weight;
      else Q[i][PAIRS.findIndex(([x, y]) => x === a && y === b)] += weight;
    });
  }
  const system = Q.map((row, i) => row.map((value, j) => (i === j ? 1 : 0) - value));
  return solve(system, R)[1];
}

const FORWARD = forwardLaw();

/** Etiquetas en el margen izquierdo, alejadas del estado final en tiempo cero. */
function TraceAxes({ horizon }: { horizon: number }) {
  const { sx, sy } = usePlot();
  const times = horizon === 1 ? [-1, 0] : [-horizon, -horizon / 2, 0];
  return (
    <g aria-hidden="true" fill="var(--ink-2)" fontSize="11">
      {[0, 1, 2].map((state) => <text key={state} x={r2(sx(-horizon) - 10)} y={r2(sy(state) + 4)} textAnchor="end">{state}</text>)}
      {times.map((time) => <text key={time} x={r2(sx(time))} y={r2(sy(-0.4) + 10)} textAnchor="middle">{time < 0 ? `−${-time}` : '0'}</text>)}
    </g>
  );
}

/** Enseña la reutilización de mapas de CFTP y el sesgo de detener un acoplamiento hacia delante. */
export default function CftpCoalescence({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [power, setPower] = useState(2);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const horizon = 2 ** power;
  // La posición j guarda U_{-(j+1)}: aumentar el horizonte no altera números ya usados.
  const uniforms = useMemo(() => {
    const random = rng(seed);
    return Array.from({ length: MAX_HORIZON }, () => random.uniform());
  }, [seed]);
  const trajectories = useMemo(() => {
    const states = [0, 1, 2];
    const paths: Vec2[][] = states.map((s) => [[-horizon, s]]);
    for (let j = horizon - 1; j >= 0; j--) {
      for (let i = 0; i < states.length; i++) {
        states[i] = update(states[i], uniforms[j]);
        paths[i].push([-j, states[i]]);
      }
    }
    return { paths, states };
  }, [horizon, uniforms]);
  const merged = trajectories.states[0] === trajectories.states[2];

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Duplica la ventana hacia el pasado; los mapas cercanos al presente conservan sus mismos números aleatorios.")}
      onReset={() => { setPower(2); setSeed(INITIAL_SEED); }}
      controls={
        <>
          <Slider label={tr("Ventana hasta el presente")} value={power} min={0} max={6} step={1} onChange={setPower} format={(v) => `${2 ** v}${en ? (v === 0 ? " step" : " steps") : (v === 0 ? " paso" : " pasos")}`} />
          <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevos mapas")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ventana")} value={`−${horizon}${en ? " to 0" : " a 0"}`} />
          <Readout label={tr("Semilla")} value={String(seed)} />
          <Readout label={tr("U en el paso −1")} value={num(uniforms[0], 4)} />
          <Readout label={tr("Estados finales desde 0, 1 y 2")} value={trajectories.states.join(', ')} />
          <Callout tone={merged ? 'good' : 'warn'}>
            {merged
              ? `${en ? "The endpoints reach the same state " : "Los extremos llegan al mismo estado "}${trajectories.states[0]}${en ? " at present. By monotonicity, all initial states have that same image." : " en el presente. Por monotonía, todos los estados iniciales tienen esa misma imagen."}`
              : tr("Los extremos aún no coinciden en el presente. Amplía el pasado; conserva los mapas ya usados y vuelve a empezar desde los extremos.")}
          </Callout>
        </>
      }
    >
      <Plot x={[-1.12 * horizon, 0.12 * horizon]} y={[-0.6, 2.3]} equal={false} height={230} margin={{ left: 35, right: 18, top: 12, bottom: 15 }} axes={false} grid="major" xStep={Math.max(1, horizon / 4)} yStep={1} ariaLabel={tr("Trayectorias de tres estados bajo los mismos mapas desde el pasado hasta el presente")}>
        <TraceAxes horizon={horizon} />
        {trajectories.paths.map((path, i) => <g key={i} strokeDasharray={i === 2 ? '1 5' : undefined}><Curve points={path} color={COLORS[i]} width={2.5} dashed={i === 1} /></g>)}
        {trajectories.states.map((state, i) => <PointMark key={i} at={[0, state]} color={COLORS[i]} r={3.5} />)}
      </Plot>
      <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo: pasado a la izquierda, presente en 0")}{""}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
        {COLORS.map((color, i) => <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}><span aria-hidden="true" style={{ width: '1.8rem', borderTop: `3px ${i === 0 ? 'solid' : i === 1 ? 'dashed' : 'dotted'} ${color}` }} />{en ? 'Starts from ' : 'Parte de '}{i}</span>)}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.5rem 0' }}>
        {"\n        "}{tr("Los segmentos unen estados en instantes enteros; las líneas coincidentes quedan superpuestas. Si una ventana no coalesce, no se entrega una muestra. Aquí se muestran como máximo")}{" "}{MAX_HORIZON} {" "}{tr("pasos; no coalescer en ese límite no demuestra que sea imposible.")}{"\n      "}</p>

      <div style={{ margin: '1rem 0.5rem 0', borderTop: '1px solid var(--line)', paddingTop: '0.8rem' }}>
        <strong>{""}{tr("¿Y si esperamos hacia delante hasta que se unan?")}{""}</strong>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem 0' }}>
          {"\n          "}{tr("Partiendo de los extremos 0 y 2 y deteniéndonos en su primer encuentro, calculamos la ley de ese estado con el sistema absorbente de pares. Compárala con la distribución estacionaria de la misma cadena:")}{"\n        "}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.4rem', textAlign: 'center', fontSize: 'var(--text-sm)' }}>
          {FORWARD.map((probability, i) => (
            <div key={i} style={{ minWidth: 0, padding: '0.4rem', border: '1px solid var(--line)', borderRadius: '0.4rem' }}>
              <strong>{""}{tr("Estado")}{" "}{i}</strong>
              <div>{""}{tr("Hacia delante")}{""}</div>
              <div>{pct(probability, 1)}</div>
              <div>{""}{tr("Estacionaria")}{""}</div>
              <div>{pct(STATIONARY[i], 1)}</div>
            </div>
          ))}
        </div>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0 0' }}>
          {"\n          "}{tr("La ley del primer encuentro es (51, 10, 30) / 91; la estacionaria es (6, 4, 3) / 13. Las tres posibilidades usan los mismos mapas, pero detenerse en un tiempo futuro elegido por la coalescencia sesga la salida.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
