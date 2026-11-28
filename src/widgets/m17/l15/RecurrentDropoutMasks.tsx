import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct, rng } from '@/widgets/kit';

type Mode = 'fresh' | 'locked' | 'zoneout';
const D = 8, T = 50;

export default function RecurrentDropoutMasks({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [mode, setMode] = useState<Mode>('locked');
  const [p, setP] = useState(.25), [seed, setSeed] = useState(17);
  const result = useMemo(() => {
    const random = rng(seed), locked = Array.from({ length: D }, () => random.uniform() >= p);
    const values = Array.from({ length: D }, () => 1), grid: boolean[][] = [];
    for (let t = 0; t < T; t++) {
      const row: boolean[] = [];
      for (let j = 0; j < D; j++) {
        const active = mode === 'locked' ? locked[j] : mode === 'zoneout' ? random.uniform() < p : random.uniform() >= p;
        row.push(active);
        if (mode === 'zoneout') values[j] *= active ? 1 : .95;
        else values[j] *= active ? 1 : 0;
      }
      grid.push(row);
    }
    return { grid, values };
  }, [mode, p, seed]);
  const mean = result.values.reduce((a, b) => a + b, 0) / D;
  return <Widget layout="bottom" ariaLabel={en?"Recurrent masks and zoneout":"Máscaras recurrentes y zoneout"} onReset={() => { setMode('locked'); setP(.25); setSeed(17); }}
    hint={en?"Compare a new draw per step, a fixed draw and an identity path with zoneout.":"Compara un sorteo nuevo por paso, uno fijo y una ruta de identidad con zoneout."}
    controls={<>
      <Segmented<Mode> label={en?"Rule":"Regla"} value={mode} onChange={setMode} options={[{ value: 'fresh', label: (en?"New per step":"Nueva por paso") }, { value: 'locked', label: (en?"Fixed":"Fija") }, { value: 'zoneout', label: 'Zoneout' }]} />
      <Slider label={en?"Probability p":"Probabilidad p"} min={0} max={.75} step={.05} value={p} onChange={setP} />
      <Slider label={en?"Seed":"Semilla"} min={1} max={50} step={1} value={seed} onChange={setSeed} />
    </>}
    readouts={<><Readout label={en?"Steps":"Pasos"} value="50" /><Readout label={en?"Final mean signal":"Señal media final"} value={num(mean, 4)} /><Readout label={en?"Nonzero coordinates":"Coordenadas no nulas"} value={pct(result.values.filter(x => x > 0).length / D)} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? <>Each row is a coordinate and each column a step. Color means retain; in zoneout it means copy the previous state. A fixed seed reproduces draws.</> : <>Cada fila es una coordenada y cada columna un paso. Color indica conservar; en zoneout indica copiar el estado anterior. Una semilla fija reproduce los sorteos.</>}</p>
    <svg viewBox="0 0 500 112" role="img" aria-label={en?"Mask grid for 8 coordinates and 50 steps":"Cuadrícula de máscaras para 8 coordenadas y 50 pasos"} style={{ width: '100%', height: 'auto' }}>
      {result.grid.flatMap((row, t) => row.map((active, j) => <rect key={`${t}-${j}`} x={t * 10} y={j * 14} width="9" height="12" rx="1" fill={active ? 'var(--viz-1)' : 'var(--surface-2)'} stroke="var(--line)" strokeWidth=".4" />))}
    </svg>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? <>Scalar model per coordinate, initialized at 1: the first two rules multiply by a binary mask without rescaling; zoneout copies with probability p and otherwise multiplies by 0.95. This is not a trained LSTM. Inverted training dropout uses different rescaling and does not have the same trajectory.</> : <>Modelo escalar por coordenada, inicializado en 1: las dos primeras reglas multiplican por una máscara binaria sin reescalado; zoneout copia con probabilidad p y en otro caso multiplica por 0,95. No es una LSTM entrenada. El dropout invertido de entrenamiento usa otro reescalado y no tiene esta misma trayectoria.</>}</p>
  </Widget>;
}
