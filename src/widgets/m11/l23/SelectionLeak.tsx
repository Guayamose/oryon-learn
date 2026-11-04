import { useEffect, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, Frame, SvgText, scaleOf, logScaleOf, linearTicks, mean, sd, num, panelTitle, r2 } from './lib';
import { simulate, kGridFor, Q_INFO, DELTA, type SimOut } from './sim';

/*
  Interactivo 2 de m11-l23: la fuga de la selección.
  Pregunta: ¿cuánto se equivoca la validación cruzada cuando eliges las k mejores variables con todas las filas y validas después?
  Modelo explícito (ver sim.ts): p variables N(0, 1) independientes; sin señal o con q = 10 variables con diferencia de medias δ = 1.
  Para cada repetición se calculan «fuera» (selección antes de la CV), «dentro» (selección dentro de cada pliegue) y «real»
  (exactitud del procedimiento entrenado con todas las filas, en 1000 ejemplos nuevos).
*/

const P_STEPS = [100, 300, 1000, 3000, 10000];
const N_STEPS = [30, 40, 60, 100, 150, 200];
const C_OUT = 'var(--viz-2)';
const C_IN = 'var(--viz-1)';
const C_TRUE = 'var(--ink-2)';

export default function SelectionLeak() {
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [signal, setSignal] = useState<'none' | 'info'>('none');
  const [pIdx, setPIdx] = useState(2);
  const [nIdx, setNIdx] = useState(2);
  const [kIdx, setKIdx] = useState(6);
  const [seed, setSeed] = useState(1);
  const [res, setRes] = useState<SimOut | null>(null);
  const [busy, setBusy] = useState(true);

  const p = P_STEPS[pIdx];
  const n = N_STEPS[nIdx];
  const grid = kGridFor(p);
  const ki = Math.min(kIdx, grid.length - 1);
  const k = grid[ki];
  const reps = Math.max(12, Math.min(36, Math.floor(2.4e7 / (p * n))));

  useEffect(() => {
    setBusy(true);
    const id = window.setTimeout(() => {
      setRes(simulate({ n, p, signal: signal === 'info', reps, seed, kGrid: kGridFor(p) }));
      setBusy(false);
    }, 30);
    return () => window.clearTimeout(id);
  }, [n, p, signal, reps, seed]);

  const reset = () => {
    setSignal('none');
    setPIdx(2);
    setNIdx(2);
    setKIdx(6);
    setSeed(1);
  };

  const out = res && res.kGrid.length === grid.length ? res.outside[ki] : [];
  const ins = res && res.kGrid.length === grid.length ? res.inside[ki] : [];
  const tru = res && res.kGrid.length === grid.length ? res.truth[ki] : [];
  const mOut = mean(out);
  const mIn = mean(ins);
  const mTr = mean(tru);
  const bestT = res ? mean(res.bestT) : NaN;

  // panel superior: tiras
  const H1 = narrow ? 150 : 160;
  const mg1 = { l: narrow ? 70 : 92, r: 14, t: 14, b: 32 };
  const sx1 = scaleOf(0.3, 1, mg1.l, w - mg1.r);
  const rows = [
    { key: 'out', label: narrow ? 'fuera' : 'selección fuera', vals: out, color: C_OUT, hollow: false },
    { key: 'in', label: narrow ? 'dentro' : 'selección dentro', vals: ins, color: C_IN, hollow: false },
    { key: 'tru', label: narrow ? 'real' : 'exactitud real', vals: tru, color: C_TRUE, hollow: true },
  ];
  const rowY = (i: number) => r2(mg1.t + 4 + ((i + 0.5) * (H1 - mg1.t - mg1.b - 4)) / 3);

  // panel inferior: curvas frente a k
  const H2 = narrow ? 190 : 210;
  const mg2 = { l: 44, r: 14, t: 14, b: 38 };
  const kMax = grid[grid.length - 1];
  const sx2 = logScaleOf(1, kMax, mg2.l, w - mg2.r);
  const sy2 = scaleOf(0.4, 1, H2 - mg2.b, mg2.t);
  const kTicks = [1, 2, 5, 10, 20, 50, 100, 200].filter((v) => v <= kMax).map((v) => ({ v, label: String(v) }));
  const series = res && res.kGrid.length === grid.length
    ? [
        { key: 'out', color: C_OUT, ys: res.outside.map(mean) },
        { key: 'in', color: C_IN, ys: res.inside.map(mean) },
        { key: 'tru', color: C_TRUE, ys: res.truth.map(mean) },
      ]
    : [];

  const gap = 100 * (mOut - mTr);
  const status = (() => {
    if (!res) return null;
    if (signal === 'none')
      return { tone: 'warn' as const, text: `No hay nada que aprender: el acierto real de cualquier modelo es el 50 %. Elegir ${k} de ${p} variables con todas las filas y validar después da ${num(100 * mOut, 0)} %; el mayor $\\abs{t}$ entre las ${p} variables de ruido es de media ${num(bestT, 1)}, que sobre una sola variable sería un hallazgo. Con la selección dentro de cada pliegue, ${num(100 * mIn, 0)} %.` };
    return { tone: 'info' as const, text: `Con ${Q_INFO} variables reales (diferencia de medias $\\delta = ${DELTA}$) el modelo sí aprende, y aun así la selección fuera de la CV da ${num(100 * mOut, 0)} % cuando el procedimiento acierta el ${num(100 * mTr, 0)} % en datos nuevos: un optimismo de ${num(gap, 0)} puntos. La CV con la selección dentro queda en ${num(100 * mIn, 0)} %, ${mIn < mTr - 0.015 ? 'algo por debajo de lo real porque entrena con el 80 % de las filas' : 'prácticamente lo real: es la estimación honrada'}.` };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Empieza sin señal, sube $p$ hasta 10 000 y recorre $k$. Después activa la señal moderada y compara la fila de «fuera» con la «real». El panel inferior muestra todas las $k$ a la vez."
      controls={
        <>
          <Segmented
            label="Datos"
            value={signal}
            onChange={setSignal}
            options={[
              { value: 'none', label: 'Sin ninguna señal' },
              { value: 'info', label: `Señal: ${Q_INFO} variables reales` },
            ]}
          />
          <Slider label="Variables $p$" value={pIdx} min={0} max={P_STEPS.length - 1} step={1} onChange={setPIdx} format={() => String(p)} />
          <Slider label="Ejemplos $n$" value={nIdx} min={0} max={N_STEPS.length - 1} step={1} onChange={setNIdx} format={() => String(n)} />
          <Slider label="Variables que se conservan $k$" value={ki} min={0} max={grid.length - 1} step={1} onChange={setKIdx} format={() => String(k)} />
          <Button onClick={() => setSeed((s) => s + 1)}>Otras {reps} repeticiones</Button>
        </>
      }
      readouts={
        <>
          <Readout label="CV con la selección fuera del bucle" value={res ? `${num(100 * mOut, 1)} % ± ${num(100 * sd(out), 1)}` : '…'} color={C_OUT} emphasis />
          <Readout label="CV con la selección dentro del pipeline" value={res ? `${num(100 * mIn, 1)} % ± ${num(100 * sd(ins), 1)}` : '…'} color={C_IN} />
          <Readout label="Exactitud real del procedimiento (1000 ejemplos nuevos)" value={res ? `${num(100 * mTr, 1)} % ± ${num(100 * sd(tru), 1)}` : '…'} color={C_TRUE} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={`Exactitud con $k = ${k}$ variables en ${reps} conjuntos de datos distintos ($n = ${n}$, $p = ${p}$, CV estratificada de 5 pliegues)${busy ? ' · calculando…' : ''}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, opacity: busy ? 0.55 : 1, transition: 'opacity 120ms' }}>
        <Frame width={w} height={H1} m={mg1} sx={sx1} sy={(v) => v} xTicks={linearTicks(0.3, 1, narrow ? 4 : 7, (v) => `${Math.round(100 * v)} %`)} yTicks={[]} xLabel="exactitud" ariaLabel="Exactitud de CV con selección fuera y dentro del bucle y exactitud real, por conjunto de datos" clip={false}>
          <line x1={sx1(0.5)} x2={sx1(0.5)} y1={mg1.t} y2={H1 - mg1.b} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
          <SvgText x={sx1(0.5) + 4} y={mg1.t + 2} size={10.5} weight={500}>
            azar
          </SvgText>
          {rows.map((row, ri) => {
            const yy = rowY(ri);
            const mu = row.vals.length ? mean(row.vals) : NaN;
            return (
              <g key={row.key}>
                <SvgText x={mg1.l - 8} y={yy + 4} anchor="end" size={10.5} color={row.color}>
                  {row.label}
                </SvgText>
                {row.vals.map((v, i) => (
                  <circle key={i} cx={sx1(Math.max(0.3, Math.min(1, v)))} cy={r2(yy + ((i % 5) - 2) * 3.4)} r={3.6} fill={row.hollow ? 'none' : row.color} stroke={row.hollow ? row.color : 'var(--viz-surface)'} strokeWidth={row.hollow ? 1.4 : 1} opacity={0.85} />
                ))}
                {Number.isFinite(mu) && <line x1={sx1(mu)} x2={sx1(mu)} y1={r2(yy - 13)} y2={r2(yy + 13)} stroke={row.color} strokeWidth={3} />}
              </g>
            );
          })}
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={`Media de las ${reps} repeticiones según cuántas variables conservas (la línea vertical marca $k = ${k}$)`} />
        </div>
        <Frame width={w} height={H2} m={mg2} sx={sx2} sy={sy2} xTicks={kTicks} yTicks={linearTicks(0.4, 1, 6, (v) => `${Math.round(100 * v)} %`)} xLabel="variables conservadas k (escala logarítmica)" ariaLabel="Exactitud media frente al número de variables conservadas" clip>
          <line x1={mg2.l} x2={w - mg2.r} y1={sy2(0.5)} y2={sy2(0.5)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
          <line x1={sx2(k)} x2={sx2(k)} y1={mg2.t} y2={H2 - mg2.b} stroke="var(--ink-3)" strokeWidth={1.4} />
          {series.map((s) => (
            <g key={s.key}>
              <polyline fill="none" stroke={s.color} strokeWidth={2.2} strokeDasharray={s.key === 'tru' ? '6 4' : undefined} points={s.ys.map((v, i) => `${sx2(grid[i])},${sy2(v)}`).join(' ')} />
              {s.ys.map((v, i) => (
                <circle key={i} cx={sx2(grid[i])} cy={sy2(v)} r={i === ki ? 4.6 : 2.6} fill={s.color} stroke="var(--viz-surface)" strokeWidth={1} />
              ))}
            </g>
          ))}
        </Frame>
      </div>
      <Legend
        items={[
          { label: 'selección con todas las filas, luego CV', color: C_OUT, kind: 'dot' },
          { label: 'selección dentro de cada pliegue', color: C_IN, kind: 'dot' },
          { label: 'exactitud real (datos nuevos)', color: C_TRUE, kind: 'dash' },
          { label: 'azar (50 %)', color: 'var(--ink-3)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
