import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Callout, RichText, Legend, useStepper, Player } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, logScaleOf, scaleOf, linearTicks, makeRng, panelTitle, successiveHalving, brackets, type Tick } from './lib';
import { CURVES_VAL, CURVES_TEST27 } from './data';

/*
  Interactivo 2 de m11-l09: la carrera de successive halving.
  Pregunta: ¿qué pierde successive halving al juzgar pronto y cómo reparte el riesgo Hyperband?
  Curvas reales: error de validación (400 ejemplos) tras 1..27 épocas de las 81 primeras configuraciones del pool
  de la celda «Curvas de aprendizaje» (SGD lineal, dígito par o impar). Tres carreras de 27 (ids 0-26, 27-53, 54-80).
  Curvas del modelo: e_i(r) = ν_i + (0.5 − ν_i)·exp(−r/τ_i) + ruido, con ν_i ~ U(0.06, 0.20) y τ_i log-uniforme
  en [0.3, 8] independientes (la velocidad no dice nada de la calidad final) y ruido normal de desviación 0.006 en
  cada evaluación. La «mejor a 27 épocas» es, en las curvas reales, la de menor error de validación a 27 épocas
  y, en el modelo, la de menor e_i(27) sin ruido.
  Successive halving y los brackets de Hyperband son los mismos algoritmos que las celdas (ver lib.ts).
*/

const R = 27;
type Src = 'real' | 'model';
type Mode = 'sh' | 'hb';

interface Curves {
  n: number;
  val: (i: number, r: number) => number; // lo que ve el algoritmo
  truth: (i: number) => number; // calidad a 27 épocas con la que se juzga el resultado
  label: string;
}

function realCurves(): Curves {
  return {
    n: CURVES_VAL.length,
    val: (i, r) => CURVES_VAL[i][r - 1] / 400,
    truth: (i) => CURVES_VAL[i][R - 1] / 400,
    label: 'error de validación',
  };
}

function modelCurves(seed: number): Curves {
  const g = makeRng(5000 + seed);
  const n = 81;
  const nu: number[] = [];
  const tau: number[] = [];
  const noise: number[][] = [];
  for (let i = 0; i < n; i++) {
    nu.push(0.06 + 0.14 * g.uniform());
    tau.push(10 ** (Math.log10(0.3) + (Math.log10(8) - Math.log10(0.3)) * g.uniform()));
    noise.push(Array.from({ length: R }, () => 0.006 * g.normal()));
  }
  const clean = (i: number, r: number) => nu[i] + (0.5 - nu[i]) * Math.exp(-r / tau[i]);
  return { n, val: (i, r) => clean(i, r) + noise[i][r - 1], truth: (i) => clean(i, R), label: 'error (modelo)' };
}

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, k) => a + k);

export default function HalvingRace() {
  const narrow = useNarrow();
  const [src, setSrc] = useState<Src>('real');
  const [mode, setMode] = useState<Mode>('sh');
  const [race, setRace] = useState(0);
  const [seed, setSeed] = useState(1);
  const [eta, setEta] = useState(3);
  const [rMin, setRMin] = useState(1);
  const [ghost, setGhost] = useState(true);
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);

  const C = useMemo(() => (src === 'real' ? realCurves() : modelCurves(seed)), [src, seed]);
  const ids = useMemo(() => range(27 * race, 27 * race + 27), [race]);

  // successive halving en la carrera elegida
  const sh = useMemo(() => successiveHalving(ids, C.val, rMin, eta, R), [ids, C, rMin, eta]);
  // la mejor a 27 épocas; si hay empate y la elegida es una de las empatadas, se marca esa
  const target = useMemo(() => {
    const lo = Math.min(...ids.map((i) => C.truth(i)));
    const tied = ids.filter((i) => C.truth(i) <= lo + 1e-12);
    return tied.includes(sh.best) ? sh.best : tied[0];
  }, [ids, C, sh]);

  // Hyperband: R = 27, eta = 3, cada bracket con configuraciones nuevas (ids consecutivos desde 0)
  const hb = useMemo(() => {
    let next = 0;
    return brackets(R, 3).map((b) => {
      const bIds = range(next, next + b.n);
      next += b.n;
      const run = successiveHalving(bIds, C.val, b.r, 3, R);
      const best = bIds.reduce((x, i) => (C.truth(i) < C.truth(x) ? i : x), bIds[0]);
      return { ...b, ids: bIds, run, best };
    });
  }, [C]);
  const hbPick = hb.reduce((x, b) => (b.run.bestErr < x.run.bestErr ? b : x), hb[0]);
  const hbCost = hb.reduce((s, b) => s + b.run.cost, 0);
  const hbAll = hb.flatMap((b) => b.ids);
  const hbOracle = hbAll.reduce((x, i) => (C.truth(i) < C.truth(x) ? i : x), hbAll[0]);

  const stepper = useStepper(sh.rounds.length, { interval: 1300, startAtEnd: true });
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(sh.rounds.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sh]);
  const k = Math.min(stepper.step, sh.rounds.length - 1);

  // ronda en la que cae la mejor a 27 épocas (−1 si no cae)
  const targetRound = sh.rounds.findIndex((rd) => rd.alive.includes(target) && rd.kept.length > 0 && !rd.kept.includes(target));
  const rankAt = (i: number, rd: { r: number; alive: number[] }) => 1 + rd.alive.filter((j) => C.val(j, rd.r) < C.val(i, rd.r)).length;

  // escalas comunes
  const allY = (mode === 'sh' ? ids : hbAll).flatMap((i) => Array.from({ length: R }, (_, q) => C.val(i, q + 1)));
  const yLo = Math.max(0, Math.min(...allY) - 0.01);
  const yHi = Math.min(0.6, Math.max(...allY) + 0.01);
  const xTicks: Tick[] = [1, 3, 9, 27].map((v) => ({ v, label: String(v) }));

  const C_ALIVE = 'var(--viz-1)';
  const C_OUT = 'var(--ink-3)';
  const C_TARGET = 'var(--viz-2)';
  const C_PICK = 'var(--viz-5)';

  const path = (i: number, r1: number, sx: (v: number) => number, sy: (v: number) => number) => {
    let d = '';
    for (let r = 1; r <= r1; r++) d += `${r === 1 ? 'M' : 'L'}${sx(r)},${sy(C.val(i, r))}`;
    return d;
  };

  const panel = (pIds: number[], run: ReturnType<typeof successiveHalving>, upto: number, best: number, width: number, height: number) => {
    const m = { l: narrow ? 34 : 40, r: 10, t: 10, b: 32 };
    const sx = logScaleOf(1, R, m.l, width - m.r);
    const sy = scaleOf(yLo, yHi, height - m.b, m.t);
    const last = new Map<number, { r: number; out: boolean }>();
    for (let q = 0; q <= upto; q++) {
      const rd = run.rounds[q];
      for (const i of rd.alive) last.set(i, { r: rd.r, out: q < upto && !rd.kept.includes(i) });
    }
    const finalRound = upto === run.rounds.length - 1;
    const order = [...pIds].sort((a, b) => (a === best ? 1 : 0) - (b === best ? 1 : 0));
    return (
      <Frame width={width} height={height} m={m} sx={sx} sy={sy} xTicks={xTicks} yTicks={linearTicks(yLo, yHi, 4)} xLabel="épocas (escala log)" ariaLabel="Curvas de aprendizaje en la carrera de successive halving">
        {run.rounds.slice(0, upto + 1).map((rd) => (
          <line key={`v${rd.r}`} x1={sx(rd.r)} x2={sx(rd.r)} y1={m.t} y2={height - m.b} stroke="var(--viz-axis)" strokeWidth={1} strokeDasharray="3 3" />
        ))}
        {ghost && order.map((i) => <path key={`gh${i}`} d={path(i, R, sx, sy)} fill="none" stroke={i === best ? C_TARGET : 'var(--ink-3)'} strokeWidth={1} strokeDasharray="2 3" opacity={i === best ? 0.75 : 0.18} />)}
        {order.map((i) => {
          const f = last.get(i);
          if (!f) return null;
          const isPick = finalRound && i === run.best;
          const col = i === best ? C_TARGET : f.out ? C_OUT : isPick ? C_PICK : C_ALIVE;
          return (
            <g key={`c${i}`}>
              <path d={path(i, f.r, sx, sy)} fill="none" stroke={col} strokeWidth={i === best || isPick ? 2.6 : 1.4} opacity={f.out && i !== best ? 0.55 : 1} />
              {f.out && (
                <g transform={`translate(${sx(f.r)},${sy(C.val(i, f.r))})`}>
                  <line x1={-3.5} y1={-3.5} x2={3.5} y2={3.5} stroke={col} strokeWidth={1.6} />
                  <line x1={-3.5} y1={3.5} x2={3.5} y2={-3.5} stroke={col} strokeWidth={1.6} />
                </g>
              )}
              {isPick && <circle cx={sx(f.r)} cy={sy(C.val(i, f.r))} r={4.5} fill={C_PICK} />}
            </g>
          );
        })}
      </Frame>
    );
  };

  const rd = sh.rounds[k];
  const H = narrow ? 270 : 320;
  const target27 = C.truth(target);
  const pick27 = C.truth(sh.best);
  const reset = () => {
    setSrc('real');
    setMode('sh');
    setRace(0);
    setSeed(1);
    setEta(3);
    setRMin(1);
    setGhost(true);
  };

  const shMsg =
    targetRound >= 0
      ? `La mejor a 27 épocas (naranja) cae en la ronda ${targetRound + 1}, tras ${sh.rounds[targetRound].r} ${sh.rounds[targetRound].r === 1 ? 'época' : 'épocas'}, en el puesto ${rankAt(target, sh.rounds[targetRound])} de ${sh.rounds[targetRound].alive.length}: arrancaba despacio. Successive halving elige otra, con ${num(pick27, 4)} a 27 épocas frente a ${num(target27, 4)}.`
      : target === sh.best
        ? `La mejor a 27 épocas sobrevive a todas las rondas y es la elegida, con ${sh.cost} épocas en lugar de ${27 * R}.`
        : `La mejor a 27 épocas sobrevive hasta la última ronda, pero el error de la última evaluación favorece a otra.`;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Reproduce la carrera ronda a ronda. Sube el presupuesto mínimo y mira si la curva naranja sobrevive. En Hyperband, compara los cuatro brackets."
      controls={
        <>
          <Segmented
            label="Curvas"
            value={src}
            onChange={(v) => setSrc(v as Src)}
            options={[
              { value: 'real', label: 'SGD real' },
              { value: 'model', label: 'Modelo' },
            ]}
          />
          <Segmented
            label="Algoritmo"
            value={mode}
            onChange={(v) => setMode(v as Mode)}
            options={[
              { value: 'sh', label: 'Successive halving' },
              { value: 'hb', label: 'Hyperband' },
            ]}
          />
          {mode === 'sh' && (
            <>
              <Segmented
                label="Carrera (27 configuraciones)"
                value={String(race)}
                onChange={(v) => setRace(Number(v))}
                options={[
                  { value: '0', label: '1' },
                  { value: '1', label: '2' },
                  { value: '2', label: '3' },
                ]}
              />
              <Segmented
                label="$\eta$ (se queda 1 de cada $\eta$)"
                value={String(eta)}
                onChange={(v) => setEta(Number(v))}
                options={[
                  { value: '2', label: '2' },
                  { value: '3', label: '3' },
                ]}
              />
              <Segmented
                label="Presupuesto mínimo $r_{\min}$ (épocas)"
                value={String(rMin)}
                onChange={(v) => setRMin(Number(v))}
                options={[
                  { value: '1', label: '1' },
                  { value: '3', label: '3' },
                  { value: '9', label: '9' },
                ]}
              />
            </>
          )}
          <Toggle label="Curvas completas (lo que el algoritmo no ve)" checked={ghost} onChange={setGhost} />
          {src === 'model' && <Button onClick={() => setSeed((x) => x + 1)}>Otras curvas del modelo</Button>}
        </>
      }
      readouts={
        mode === 'sh' ? (
          <>
            <Readout label="Ronda" value={`${k + 1} de ${sh.rounds.length}: ${rd.alive.length} ${rd.alive.length === 1 ? 'viva' : 'vivas'} a ${rd.r} ${rd.r === 1 ? 'época' : 'épocas'}`} />
            <Readout label={`Coste en épocas (entrenarlas todas: ${27 * R})`} value={String(rd.cost)} emphasis />
            <Readout label="Elegida: error a 27 épocas" value={num(pick27, 4)} color={C_PICK} />
            <Readout label="Mejor a 27 épocas" value={num(target27, 4)} color={C_TARGET} />
            {src === 'real' && <Readout label="Test (397) de la elegida / de la mejor" value={`${num(CURVES_TEST27[sh.best] / 397, 4)} / ${num(CURVES_TEST27[target] / 397, 4)}`} />}
            <Callout tone={target === sh.best ? 'good' : 'warn'}>
              <RichText text={shMsg} />
            </Callout>
          </>
        ) : (
          <>
            {hb.map((b) => (
              <Readout
                key={b.s}
                label={`Ganadora del bracket $s = ${b.s}$, error a 27 épocas`}
                value={`${num(C.truth(b.run.best), 4)} (coste ${b.run.cost})`}
                color={b === hbPick ? C_PICK : undefined}
                emphasis={b === hbPick}
              />
            ))}
            <Readout label="Coste total de Hyperband" value={`${hbCost} épocas`} />
            <Readout label="Mejor de las 49 a 27 épocas" value={num(C.truth(hbOracle), 4)} color={C_TARGET} />
            <Callout tone="info">
              <RichText
                text={`Cada bracket hace successive halving con configuraciones nuevas y un $r_{\\min}$ distinto. Gana el bracket $s = ${hbPick.s}$. Los brackets conservadores no tiran a nadie antes de ${hb[2].r} épocas: si la buena arranca despacio, ahí sobrevive.`}
              />
            </Callout>
          </>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        {mode === 'sh' ? (
          <>
            <div style={panelTitle}>
              <RichText text={`${src === 'real' ? 'Error de validación de 27 configuraciones reales' : 'Modelo de curvas con arranques lentos'}; los puntos de corte son las rondas`} />
            </div>
            {panel(ids, sh, k, target, w, H)}
            <div style={{ marginTop: '0.4rem' }}>
              <Player stepper={stepper} label={(s) => `ronda ${s + 1}: ${sh.rounds[s].alive.length} a ${sh.rounds[s].r} ep.`} />
            </div>
          </>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem' }}>
            {hb.map((b) => (
              <div key={b.s} style={{ minWidth: 0 }}>
                <div style={panelTitle}>{`Bracket s = ${b.s}: ${b.n} configuraciones desde ${b.r} ${b.r === 1 ? 'época' : 'épocas'}`}</div>
                {panel(b.ids, b.run, b.run.rounds.length - 1, b.best, narrow ? w : Math.floor((w - 8) / 2), narrow ? 220 : 210)}
              </div>
            ))}
          </div>
        )}
      </div>
      <Legend
        items={[
          { label: 'viva', color: C_ALIVE, kind: 'line' },
          { label: 'eliminada', color: C_OUT, kind: 'line' },
          { label: 'mejor a 27 épocas', color: C_TARGET, kind: 'line' },
          { label: 'elegida', color: C_PICK, kind: 'line' },
          ...(ghost ? [{ label: 'curva completa', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
        ]}
      />
    </Widget>
  );
}
