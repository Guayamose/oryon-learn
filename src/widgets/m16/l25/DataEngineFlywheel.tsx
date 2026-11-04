import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';

type Round = { index: number; qualityBefore: number; qualityAfter: number; manual: number; accepted: number; useful: number; cumulative: number };
const ROUNDS = 6;
const PROPOSALS = 1000;
const SCALE = 2000;

// Modelo ilustrativo determinista. Las cantidades de propuestas son valores esperados.
function simulate(hours: number, seconds: number, threshold: number, initial: number): Round[] {
  const manual = Math.floor(hours * 3600 / ROUNDS / seconds);
  let quality = initial;
  let cumulative = 0;
  return Array.from({ length: ROUNDS }, (_, index) => {
    const qualityBefore = quality;
    // Dos primeras rondas manuales. Después hay propuestas automáticas sin revisión.
    const accepted = index < 2 ? 0 : PROPOSALS * (1 - threshold);
    const assumedPrecision = quality + (1 - quality) * (1 + threshold) / 2;
    const useful = accepted * assumedPrecision;
    cumulative += manual + accepted;
    quality += (1 - quality) * (1 - Math.exp(-(manual + useful) / SCALE));
    return { index: index + 1, qualityBefore, qualityAfter: quality, manual, accepted, useful, cumulative };
  });
}

export default function DataEngineFlywheel() {
  const [hours, setHours] = useState(20);
  const [seconds, setSeconds] = useState(30);
  const [threshold, setThreshold] = useState(0.5);
  const [initial, setInitial] = useState(0.4);
  const [selected, setSelected] = useState(6);
  const narrow = useNarrow();
  const rounds = useMemo(() => simulate(hours, seconds, threshold, initial), [hours, seconds, threshold, initial]);
  const current = rounds[selected - 1];
  const final = rounds[ROUNDS - 1];
  const width = narrow ? 360 : 620;
  const left = 45, right = width - 18, top = 16, bottom = 128;
  const x = (index: number) => left + (right - left) * index / (ROUNDS - 1);
  const y = (quality: number) => bottom - (bottom - top) * quality;
  const points = rounds.map((round, index) => `${r2(x(index))},${r2(y(round.qualityAfter))}`).join(' ');
  const reset = () => { setHours(20); setSeconds(30); setThreshold(0.5); setInitial(0.4); setSelected(6); };

  return <Widget layout="bottom" ariaLabel="Simulación hipotética del motor de datos" onReset={reset}
    hint="Cambia el presupuesto, el tiempo de anotación y el umbral. Selecciona una ronda para examinar su balance."
    controls={<>
      <Slider label="Presupuesto humano total, horas" min={2} max={40} step={1} value={hours} onChange={setHours}/>
      <Slider label="Segundos por máscara manual" min={10} max={120} step={5} value={seconds} onChange={setSeconds}/>
      <Slider label="Umbral de aceptación automática" min={0} max={0.95} step={0.05} value={threshold} onChange={setThreshold} format={value => num(value, 2)}/>
      <Slider label="Calidad inicial supuesta" min={0.1} max={0.9} step={0.05} value={initial} onChange={setInitial} format={value => num(value, 2)}/>
      <Slider label="Ronda seleccionada" min={1} max={ROUNDS} step={1} value={selected} onChange={setSelected}/>
    </>}
    readouts={<>
      <Readout label="Manuales por ronda" value={num(current.manual, 0)}/>
      <Readout label="Automáticas aceptadas, esperadas" value={num(current.accepted, 1)}/>
      <Readout label="De ellas, útiles según el supuesto" value={num(current.useful, 1)}/>
      <Readout label="Calidad tras esta ronda" value={num(current.qualityAfter, 3)}/>
      <Readout label="Máscaras acumuladas al final" value={num(final.cumulative, 1)}/>
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Simulación hipotética, no medición de SAM. La calidad es un índice inventado para explorar las reglas del modelo, no IoU ni una métrica validada. Los recuentos automáticos son esperanzas y pueden ser fraccionarios.</p>
    <p style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>Índice de calidad después de cada ronda</p>
    <svg viewBox={`0 0 ${width} 158`} role="img" aria-label={`Calidad supuesta por ronda: ${rounds.map(row => `${row.index}: ${num(row.qualityAfter, 3)}`).join('; ')}. Ronda seleccionada ${selected}.`} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {[0, 0.5, 1].map(tick => <g key={tick}><line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--line)"/><text x={left - 7} y={y(tick) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(tick, 1)}</text></g>)}
      <line x1={x(selected - 1)} x2={x(selected - 1)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="3 3"/>
      <polyline points={points} fill="none" stroke="var(--viz-1)" strokeWidth="2.5"/>
      {rounds.map((row, index) => <g key={row.index}><circle cx={x(index)} cy={y(row.qualityAfter)} r={row.index === selected ? 5 : 3.5} fill="var(--viz-1)"/><text x={x(index)} y="145" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{row.index}</text></g>)}
    </svg>
    <Legend items={[{ label: 'Calidad supuesta', color: 'var(--viz-1)' }, { label: 'Ronda seleccionada', color: 'var(--ink-2)', kind: 'dash' }]}/>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Rondas 1 y 2: solo trabajo manual. Rondas 3 a 6: trabajo manual y propuestas automáticas. Esta secuencia simplificada no reproduce las fases ni las tasas reales de SA-1B.</p>
    <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%', fontSize: narrow ? 'var(--text-xs)' : 'var(--text-sm)', textAlign: 'right' }}><thead><tr><th style={{ textAlign: 'left' }}>Ronda</th><th>Manuales</th><th>Aceptadas</th>{!narrow && <th>Útiles supuestas</th>}<th>{narrow ? 'Calidad' : 'Calidad final'}</th></tr></thead><tbody>{rounds.map(row => <tr key={row.index}><th style={{ textAlign: 'left' }}>{row.index}{row.index === selected ? ' · elegida' : ''}</th><td>{num(row.manual, 0)}</td><td>{num(row.accepted, 1)}</td>{!narrow && <td>{num(row.useful, 1)}</td>}<td>{num(row.qualityAfter, 3)}</td></tr>)}</tbody></table></div>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>En la ronda {selected}, la calidad pasa de {num(current.qualityBefore, 3)} a {num(current.qualityAfter, 3)}. Tras seis rondas el presupuesto asignado es {num(hours, 0)} h; se descartan segundos sobrantes en cada reparto. Se supone que cada máscara manual es útil y que aceptar propuestas no consume tiempo humano.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}><strong>Reglas, no resultados empíricos.</strong> Repartimos las horas a partes iguales: M = suelo(horas × 3600 / (6 × segundos)). Desde la ronda 3 se suponen {PROPOSALS} propuestas por ronda con puntuación s uniformemente distribuida en [0, 1]: A = {PROPOSALS} × (1 − umbral). Suponemos que la probabilidad de utilidad dado s es q + (1 − q) × s. Al promediar sobre las aceptadas, la precisión supuesta es P = q + (1 − q) × (1 + umbral) / 2 y el número útil esperado es U = A × P. Antes de la ronda 3, A = U = 0. El índice se actualiza como q nuevo = q + (1 − q) × (1 − exp(−(M + U)/{SCALE})), con q inicial elegido arriba. El acumulado suma M + A en cada ronda, incluso propuestas no útiles.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>La distribución uniforme, la relación entre puntuación y precisión, el aumento monótono de q y la escala {SCALE} son hipótesis escogidas para el ejercicio. El modelo no contempla coste de entrenamiento, revisión, errores humanos, duplicados, correlación ni degradación por etiquetas incorrectas. No predice calidad real ni identifica un umbral óptimo sin datos independientes.</p>
  </Widget>;
}
