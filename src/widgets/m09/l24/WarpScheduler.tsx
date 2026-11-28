import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, Player, useStepper, useWidth, useNarrow, r2, pct } from '@/widgets/kit';
import { simulateScheduler, schedulerBound, type Slot, type SchedPolicy } from './lib';

/*
  Interactivo 1 de m09-l24: el planificador de warps.
  Pregunta: ¿cuántos warps residentes hacen falta para que la unidad aritmética no espere a la memoria?
  Modelo (el mismo que la celda «Simulador del planificador de warps»): una partición de SM con W warps;
  cada warp emite una carga, espera L ciclos y emite c instrucciones aritméticas que dependen de ella.
  Cada ciclo el planificador emite una instrucción de un warp listo, con política codiciosa (sigue con el
  mismo warp mientras pueda) o rotatoria (turno al que lleva más tiempo sin emitir). El lector cambia W, L,
  c y la política, reproduce los ciclos y ve cuándo la unidad aritmética queda ociosa.
  Estado inicial: 4 warps con L = 40 y c = 4 y política codiciosa, que dejan la ALU parada casi dos tercios del tiempo.
*/

const COLOR: Record<Slot, string> = {
  alu: 'var(--viz-1)',
  load: 'var(--viz-2)',
  wait: 'var(--ink-3)',
  ready: 'var(--viz-3)',
  idle: 'var(--viz-8)',
};

export default function WarpScheduler({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [W, setW] = useState(4);
  const [L, setL] = useState(40);
  const [c, setC] = useState(4);
  const [policy, setPolicy] = useState<SchedPolicy>('gto');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 280);
  const cycles = narrow || w < 460 ? 60 : 96;

  const sim = useMemo(() => simulateScheduler(W, L, c, cycles, 0, policy), [W, L, c, cycles, policy]);
  const steady = useMemo(() => simulateScheduler(W, L, c, 6000, 2000, policy).aluUtil, [W, L, c, policy]);
  const other = useMemo(() => simulateScheduler(W, L, c, 6000, 2000, policy === 'gto' ? 'lrr' : 'gto').aluUtil, [W, L, c, policy]);
  const bound = schedulerBound(W, L, c);
  const need = Math.ceil((c + 1 + L) / (c + 1));
  const stepper = useStepper(cycles, { interval: 90, startAtEnd: true });
  const shownT = stepper.step + 1;

  const labelW = 54;
  const cell = r2((w - labelW - 4) / cycles);
  const rowH = W > 10 ? 13 : 17;
  const top = 18;
  const gridH = W * rowH;
  const aluY = top + gridH + 10;
  const svgH = aluY + rowH + 26;
  const issuedSoFar = sim.issued.slice(0, shownT);
  const aluSoFar = issuedSoFar.filter((s) => s === 'alu').length;

  const reset = () => {
    setW(4);
    setL(40);
    setC(4);
    setPolicy('gto');
    stepper.setPlaying(false);
    stepper.setStep(cycles - 1);
  };

  const tickEvery = cycles > 70 ? 20 : 10;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Increase resident warps until the ALU strip is full. Then increase latency: how many warps are needed now? Finally, switch to round-robin with just enough warps.' : 'Sube los warps residentes hasta que la franja de la ALU quede llena. Después alarga la latencia: ¿cuántos warps hacen falta ahora? Por último, cambia a la política rotatoria con los warps justos.'}
      controls={
        <>
          <Segmented
            label={english ? 'Scheduler policy' : 'Política del planificador'}
            value={policy}
            options={[
              { value: 'gto', label: english ? 'greedy' : 'codiciosa' },
              { value: 'lrr', label: english ? 'round-robin' : 'rotatoria' },
            ]}
            onChange={setPolicy}
          />
          <Slider label={english ? 'Resident warps W' : 'Warps residentes W'} value={W} min={1} max={16} step={1} onChange={(v) => setW(Math.round(v))} format={(v) => `${Math.round(v)}`} />
          <Slider label={english ? 'Load latency L (cycles)' : 'Latencia de la carga L (ciclos)'} value={L} min={4} max={120} step={4} onChange={(v) => setL(Math.round(v))} format={(v) => `${Math.round(v)}`} />
          <Slider label={english ? 'Arithmetic instructions per load c' : 'Instrucciones aritméticas por carga c'} value={c} min={1} max={16} step={1} onChange={(v) => setC(Math.round(v))} format={(v) => `${Math.round(v)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'ALU utilization (steady state)' : 'Uso de la ALU (régimen estacionario)'} value={pct(steady, 0)} emphasis />
          <Readout label={english ? 'Bound: min(c/(c+1), W·c/(c+1+L))' : 'Cota: min(c/(c+1), W·c/(c+1+L))'} value={pct(bound, 0)} />
          <Readout label={english ? `With ${policy === 'gto' ? 'round-robin' : 'greedy'} policy` : `Con la política ${policy === 'gto' ? 'rotatoria' : 'codiciosa'}`} value={pct(other, 0)} />
          <Readout label={english ? 'Warps needed: ⌈(c+1+L)/(c+1)⌉' : 'Warps necesarios: ⌈(c+1+L)/(c+1)⌉'} value={`${need}`} color={W >= need ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label={english ? `Cycles with ALU in window (0 to ${shownT - 1})` : `Ciclos con ALU en la ventana (0 a ${shownT - 1})`} value={`${aluSoFar} ${english ? 'of' : 'de'} ${shownT}`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={r2(svgH)} viewBox={`0 0 ${w} ${r2(svgH)}`} role="img" aria-label={english ? 'Gantt chart of warps in an SM partition: what each warp issues each cycle' : 'Diagrama de Gantt de los warps de una partición de SM: qué emite cada warp en cada ciclo'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {Array.from({ length: Math.floor((cycles - 1) / tickEvery) + 1 }, (_, k) => k * tickEvery).map((t) => (
            <text key={`t${t}`} x={r2(labelW + t * cell)} y={12} fontSize={10} fill="var(--viz-text)">{t}</text>
          ))}
          {sim.grid.map((row, wi) => (
            <g key={`w${wi}`}>
              <text x={labelW - 6} y={r2(top + wi * rowH + rowH * 0.7)} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">{`warp ${wi}`}</text>
              {row.slice(0, shownT).map((s, t) =>
                s === 'wait' ? (
                  <rect key={t} x={r2(labelW + t * cell)} y={r2(top + wi * rowH + rowH * 0.42)} width={r2(Math.max(cell, 0.5))} height={r2(rowH * 0.16)} fill={COLOR.wait} opacity={0.45} />
                ) : s === 'ready' ? (
                  <rect key={t} x={r2(labelW + t * cell + 0.3)} y={r2(top + wi * rowH + 2.5)} width={r2(Math.max(cell - 0.6, 0.4))} height={r2(rowH - 5)} fill={COLOR.ready} opacity={0.22} />
                ) : (
                  <rect key={t} x={r2(labelW + t * cell + 0.3)} y={r2(top + wi * rowH + 1.5)} width={r2(Math.max(cell - 0.6, 0.4))} height={r2(rowH - 3)} fill={COLOR[s]} rx={1} />
                ),
              )}
            </g>
          ))}
          {/* franja de la unidad aritmética */}
          <text x={labelW - 6} y={r2(aluY + rowH * 0.7)} textAnchor="end" fontSize={10.5} fontWeight={650} fill="var(--ink-2)">ALU</text>
          <rect x={labelW} y={aluY} width={r2(cycles * cell)} height={rowH} fill="none" stroke="var(--line)" />
          {issuedSoFar.map((s, t) => (
            <rect key={`a${t}`} x={r2(labelW + t * cell + 0.3)} y={r2(aluY + 1.5)} width={r2(Math.max(cell - 0.6, 0.4))} height={r2(rowH - 3)} fill={s === 'alu' ? COLOR.alu : s === 'load' ? COLOR.load : COLOR.idle} opacity={s === 'alu' ? 1 : s === 'load' ? 0.85 : 0.55} />
          ))}
          {stepper.step < cycles - 1 && <line x1={r2(labelW + shownT * cell)} x2={r2(labelW + shownT * cell)} y1={top - 2} y2={r2(aluY + rowH + 2)} stroke="var(--ink)" strokeWidth={1.5} />}
          <text x={labelW} y={r2(svgH - 6)} fontSize={10.5} fill="var(--viz-text)">{english ? 'clock cycle →' : 'ciclo de reloj →'}</text>
        </svg>
      </div>
      <Player locale={locale} stepper={stepper} label={(s) => `${english ? 'cycle' : 'ciclo'} ${s} / ${cycles - 1}`} />
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'issues arithmetic' : 'emite aritmética', color: COLOR.alu, kind: 'area' },
            { label: english ? 'issues a load' : 'emite una carga', color: COLOR.load, kind: 'area' },
            { label: english ? 'waiting for memory' : 'espera a la memoria', color: COLOR.wait, kind: 'line' },
            { label: english ? 'ready, not scheduled' : 'listo, sin turno', color: COLOR.ready, kind: 'area' },
            { label: english ? 'ALU idle' : 'ALU ociosa', color: COLOR.idle, kind: 'area' },
          ]}
        />
      </div>
      <Callout tone={steady >= bound - 0.005 && W >= need ? 'good' : 'warn'}>
        {english ? W < need
          ? `With ${W} warps there are cycles when all wait for memory and the ALU does nothing. Each warp contributes only ${c} compute cycles per ${c + 1 + L} cycles in its period: ${need} are needed.`
          : policy === 'gto'
            ? `With ${W} warps one is always ready: while some wait for their load, others compute. Latency remains ${L} cycles, but is hidden.`
            : `With ${W} warps there would be enough, but round-robin advances them all at the same pace: they reach their loads almost together and wait together. Utilization stays at ${pct(steady, 0)}, far from the ${pct(bound, 0)} bound.`
        : W < need
          ? `Con ${W} warps hay ciclos en los que todos esperan a la memoria y la ALU no hace nada. Cada warp solo aporta ${c} ciclos de cálculo por cada ${c + 1 + L} de periodo: hacen falta ${need}.`
          : policy === 'gto'
            ? `Con ${W} warps siempre hay alguno listo: mientras unos esperan su carga, otros calculan. La latencia sigue siendo de ${L} ciclos, pero queda oculta.`
            : `Con ${W} warps bastaría, pero la rotación hace avanzar a todos al mismo ritmo: llegan a sus cargas casi a la vez y esperan juntos. El uso se queda en ${pct(steady, 0)}, lejos del ${pct(bound, 0)} de la cota.`}
      </Callout>
    </Widget>
  );
}
