import { useMemo, useRef, useState } from 'react';
import { Widget, Plot, FunctionGraph, PointMark, Slider, Button, Readout, Legend, num, pct, rng } from '@/widgets/kit';
import { generate, value } from './AlphaEnvelope';

const nextStream = () => { const r = rng(456); r.int(0, 1); return r; };

/** Evidencia bayesiana acumulada y planes de horizonte tres para el tigre. */
export default function TigerBelief() {
  const [accuracy, setAccuracy] = useState(.85);
  const [logOdds, setLogOdds] = useState(0);
  const [heard, setHeard] = useState('');
  const [count, setCount] = useState(0);
  const stream = useRef(nextStream());
  const [tiger, setTiger] = useState(() => rng(456).int(0, 1));
  const [outcome, setOutcome] = useState('sin abrir');
  const belief = logOdds >= 0 ? 1 / (1 + Math.exp(-logOdds)) : Math.exp(logOdds) / (1 + Math.exp(logOdds));
  const vectors = useMemo(() => generate(3, accuracy).kept, [accuracy]);
  const best = vectors.reduce((a, b) => value(a.v, belief) >= value(b.v, belief) ? a : b);
  const listen = (left: boolean) => {
    const evidence = Math.log(accuracy / (1 - accuracy));
    setLogOdds(b => b + (left ? evidence : -evidence));
    setHeard(h => (h + (left ? 'I' : 'D')).slice(-12));
    setCount(n => n + 1);
  };
  const simulate = () => {
    const correct = stream.current.uniform() < accuracy;
    listen(correct ? tiger === 0 : tiger !== 0);
  };
  const open = (door: number) => {
    const reward = (door === tiger ? -100 : 10) - count;
    setOutcome(`${door === tiger ? 'tigre' : 'segura'}, total ${num(reward, 0)}`);
    setTiger(stream.current.int(0, 1));
    setLogOdds(0); setHeard(''); setCount(0);
  };
  return <Widget hint="Simula una escucha o elige un sonido. Abre una puerta para revelar el resultado y reiniciar." onReset={() => { setAccuracy(.85); setLogOdds(0); setHeard(''); setCount(0); stream.current = nextStream(); setTiger(rng(456).int(0,1)); setOutcome('sin abrir'); }}
    controls={<><Slider label="Precisión del oído" value={accuracy} min={.5} max={.95} step={.05} onChange={v => { setAccuracy(v); setLogOdds(0); setHeard(''); setCount(0); stream.current = nextStream(); setTiger(rng(456).int(0,1)); setOutcome('sin abrir'); }} /><div style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem' }}><Button onClick={simulate}>Simular escucha</Button><Button onClick={() => listen(true)}>Oír izquierda</Button><Button onClick={() => listen(false)}>Oír derecha</Button><Button onClick={() => open(0)}>Abrir izquierda</Button><Button onClick={() => open(1)}>Abrir derecha</Button></div></>}
    readouts={<><Readout label="Tigre a la izquierda" value={pct(belief)} /><Readout label="Últimos sonidos" value={heard ? `${count > 12 ? '…' : ''}${heard}` : 'ninguno'} /><Readout label="Número de sonidos" value={String(count)} /><Readout label="Última apertura" value={outcome} /><Readout label="Mejor acción, horizonte 3" value={['Escuchar', 'Abrir izquierda', 'Abrir derecha'][best.a]} /><Readout label="Valor inmediato de abrir izquierda" value={num(10 - 110 * belief, 2)} /><Readout label="Valor inmediato de abrir derecha" value={num(-100 + 110 * belief, 2)} /></>}>
    <Legend items={[{ label: 'Planes de escucha', color: 'var(--viz-1)', kind: 'line' }, { label: 'Abrir izquierda', color: 'var(--viz-2)', kind: 'line' }, { label: 'Abrir derecha', color: 'var(--viz-3)', kind: 'line' }]} />
    <div style={{ padding: '.5rem 1rem', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
      Creencia de tigre a la izquierda
      <div role="meter" aria-label="Creencia de tigre a la izquierda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(belief * 100)} style={{ height: 10, marginTop: 5, borderRadius: 5, overflow: 'hidden', background: 'var(--surface-3)' }}>
        <div style={{ width: `${belief * 100}%`, height: '100%', background: 'var(--viz-1)' }} />
      </div>
    </div>
    <Plot x={[-.04, 1.04]} y={[-30, 15]} equal={false} height={260} margin={{ left: 42, right: 16 }} ariaLabel="Planes de horizonte tres y punto en la creencia actual">
      {vectors.map((row, i) => <FunctionGraph key={i} domain={[0, 1]} f={p => value(row.v, p)} color={['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'][row.a]} width={1.5} />)}
      <PointMark at={[belief, value(best.v, belief)]} color="var(--viz-5)" r={5} />
    </Plot>
  </Widget>;
}
