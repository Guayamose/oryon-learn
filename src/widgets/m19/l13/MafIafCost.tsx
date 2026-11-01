import { useState } from 'react';
import { Player, Segmented, Widget, useStepper } from '@/widgets/kit';

type Model = 'MAF' | 'IAF';
type Operation = 'densidad' | 'muestreo';
const D = 6;

/** Cuenta llamadas al condicionador con una implementación autorregresiva estándar. */
export default function MafIafCost() {
  const [model, setModel] = useState<Model>('MAF');
  const [operation, setOperation] = useState<Operation>('densidad');
  const sequential = (model === 'MAF') === (operation === 'muestreo');
  const passes = sequential ? D : 1;
  const player = useStepper(passes + 1, { interval: 700 });
  const completed = sequential ? player.step : player.step ? D : 0;
  const setMode = (nextModel: Model, nextOperation: Operation) => { player.reset(); setModel(nextModel); setOperation(nextOperation); };
  return <Widget layout="bottom" hint="Reproduce los pases; cambia el modelo y la operación para observar la dualidad." onReset={() => setMode('MAF', 'densidad')}
    controls={<>
      <Segmented label="Flujo" value={model} onChange={v => setMode(v, operation)} options={[{ value: 'MAF', label: 'MAF' }, { value: 'IAF', label: 'IAF' }]} />
      <Segmented label="Operación" value={operation} onChange={v => setMode(model, v)} options={[{ value: 'densidad', label: 'Evaluar densidad' }, { value: 'muestreo', label: 'Muestrear' }]} />
    </>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>Pases ejecutados</span><br /><strong>{player.step} / {passes}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Coordenadas calculadas</span><br /><strong>{completed} / {D}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.75rem' }}>{sequential ? 'Cada pase usa las coordenadas ya resueltas para obtener la siguiente.' : 'Todas las entradas del condicionador están disponibles: un pase calcula las seis coordenadas a la vez.'}</p>
      <div role="img" aria-label={`${completed} de ${D} coordenadas calculadas`} style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '0.4rem', marginBottom: '0.9rem' }}>
        {Array.from({ length: D }, (_, i) => <div key={i} style={{ padding: '0.75rem 0.15rem', textAlign: 'center', border: '1px solid var(--line)', borderRadius: '0.5rem', background: i < completed ? 'var(--viz-1)' : 'var(--surface-2)', color: i < completed ? 'var(--viz-surface)' : 'var(--ink-2)', fontSize: 'var(--text-sm)', fontWeight: 650 }}><div>{i + 1}</div><div style={{ fontSize: 'var(--text-xs)', marginTop: '0.2rem' }}>{i < completed ? 'lista' : 'espera'}</div></div>)}
      </div>
      <Player stepper={player} label={step => `Pase ${step} de ${passes}`} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.8rem 0 0' }}>Esquema de una capa y un vector: cada pase cuenta una evaluación completa de la red enmascarada, no operaciones escalares ni tiempo de pared. En MAF, los datos completos permiten densidad en paralelo, mientras la generación resuelve las coordenadas en secuencia; en IAF sucede lo contrario. La primera coordenada puede optimizarse por separado en otras implementaciones; aquí se cuentan las D llamadas del bucle estándar. Un lote procesa muchos vectores en cada pase y varias capas multiplican estos costes.</p>
    </div>
  </Widget>;
}
