import { useState } from 'react';
import { Legend, Player, Readout, Segmented, Slider, Widget, useStepper } from '@/widgets/kit';

type Mode = 'reset' | 'fresh' | 'safe' | 'reuse';
type Run = { step: number; beforeA: number; beforeB: number; afterB: number; afterA: number };

/** Dos usos de un nodo requieren +=; repetir backward tiene efectos distintos según qué gradientes se limpien. */
export default function AccumulationBug() {
  const player = useStepper(3, { interval: 1100 });
  const [runs, setRuns] = useState(3);
  const [mode, setMode] = useState<Mode>('fresh');
  const messages = ['Semilla: b.grad = 1; a.grad empieza en 0.', 'Primera arista: aporta 1 a a.grad.', 'Segunda arista: aporta otro 1 al mismo a.grad.'];
  const correct = player.step;
  const assigned = player.step === 0 ? 0 : 1;

  let aGrad = 0;
  let bGrad = 0;
  const history: Run[] = [];
  for (let step = 1; step <= runs; step++) {
    if (mode === 'reset') { aGrad = 0; bGrad = 0; }
    if (mode === 'fresh' || mode === 'safe') bGrad = 0;
    const beforeA = aGrad;
    const beforeB = bGrad;
    // c.grad se siembra con 1; c=2b aporta 2, y cada uso de a recibe b.grad.
    bGrad += 2;
    aGrad += bGrad;
    aGrad += bGrad;
    history.push({ step, beforeA, beforeB, afterB: bGrad, afterA: aGrad });
  }
  const maximum = Math.max(1, ...history.map(r => r.afterA));

  return <Widget layout="bottom"
    hint="Avanza las dos aristas y cambia la política entre backward consecutivos."
    onReset={() => { player.reset(); setRuns(3); setMode('fresh'); }}
    controls={<>
      <Segmented<Mode> label="Entre pasadas" value={mode} onChange={setMode} options={[
        { value: 'reset', label: 'Poner a cero' },
        { value: 'fresh', label: 'Grafo nuevo' },
        { value: 'safe', label: 'Mismo grafo, limpiar internos' },
        { value: 'reuse', label: 'Mismo grafo, sin limpiar' },
      ]} />
      <Slider label="Número de pasadas backward" min={1} max={8} step={1} value={runs} onChange={setRuns} />
    </>}
    readouts={<>
      <Readout label="Bifurcación con acumulación" value={String(correct)} color="var(--viz-1)" />
      <Readout label="Bifurcación con asignación" value={String(assigned)} color="var(--viz-5)" />
      <Readout label="Gradiente final de a en las pasadas" value={String(aGrad)} emphasis />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.5rem' }}>En <code>b = a + a</code>, el mismo nodo a ocupa dos entradas de la suma. Como cada derivada local vale 1, cada arista lleva una contribución de 1 cuando b.grad es 1.</p>
      <Player stepper={player} label={(s) => `${s} / 2 aristas`} />
      <p style={{ margin: '0.7rem 0 0.45rem', fontSize: 'var(--text-sm)' }}>{messages[player.step]}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))', gap: '0.7rem' }}>
        {[
          { title: 'Acumular: a.grad += contribución', color: 'var(--viz-1)', value: correct },
          { title: 'Asignar: a.grad = contribución', color: 'var(--viz-5)', value: assigned },
        ].map(item => <div key={item.title} style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: '0.4rem', padding: '0.65rem' }}>
          <strong style={{ color: 'var(--ink)' }}>{item.title}</strong>
          <div style={{ display: 'grid', gap: '0.35rem', marginTop: '0.45rem', fontSize: 'var(--text-sm)' }}>
            {[1, 2].map(i => <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span aria-hidden="true" style={{ width: '0.65rem', height: '0.65rem', borderRadius: '50%', background: player.step >= i ? item.color : 'var(--surface-2)', border: '1px solid var(--line)' }} />
              <span>Uso {i}: {player.step >= i ? 'contribución 1 procesada' : 'pendiente'}</span>
            </div>)}
          </div>
          <p style={{ margin: '0.5rem 0 0', color: 'var(--ink)' }}>a.grad = <strong>{item.value}</strong></p>
        </div>)}
      </div>
      <p style={{ margin: '0.65rem 0 0.9rem', fontSize: 'var(--text-sm)' }}>Al finalizar, la derivada correcta es 2. Con asignación, el segundo aporte sobrescribe el primero: queda 1.</p>
      <strong style={{ color: 'var(--ink)' }}>Pasadas sucesivas: b = a + a; c = 2b</strong>
      <p style={{ margin: '0.35rem 0' }}>En cada pasada se fija c.grad = 1, se suma 2 a b.grad y se suma b.grad dos veces a a.grad. No se actualiza a entre pasadas. Cada barra muestra el gradiente de a al terminar una pasada.</p>
      <Legend items={[
        { label: 'Gradiente de a al terminar', color: 'var(--viz-1)', kind: 'area' },
      ]} />
      <div style={{ display: 'grid', gap: '0.55rem', margin: '0.5rem 0' }}>
        {history.map(r => <div key={r.step}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.25rem', fontSize: 'var(--text-sm)' }}>
            <strong style={{ color: 'var(--ink)' }}>Pasada {r.step}</strong>
            <span>b.grad: {r.beforeB} → {r.afterB} · a.grad: {r.beforeA} → {r.afterA}</span>
          </div>
          <div role="img" aria-label={`Pasada ${r.step}, gradiente de a ${r.afterA}`} style={{ height: '0.75rem', marginTop: '0.2rem', background: 'var(--surface-2)', borderRadius: '0.2rem', overflow: 'hidden' }}>
            <div style={{ width: `${100 * r.afterA / maximum}%`, height: '100%', background: 'var(--viz-1)' }} />
          </div>
        </div>)}
      </div>
      {mode === 'reset' && <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)' }}>Antes de cada pasada se ponen a cero a.grad y b.grad: cada resultado es 4. La semilla c.grad se fija de nuevo en 1.</p>}
      {mode === 'fresh' && <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)' }}>Se construye un grafo nuevo para cada pasada, con b.grad inicialmente 0, pero se conserva el mismo parámetro a y no se limpia a.grad: el resultado aumenta en 4 por pasada.</p>}
      {mode === 'safe' && <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)' }}>Se reutiliza el grafo y se limpia b.grad antes de cada pasada, pero se conserva a.grad: el resultado aumenta en 4 por pasada. Esta es la política del motor de la lección para un nodo raíz como c: limpia los gradientes de los nodos no hoja y acumula en las hojas.</p>}
      {mode === 'reuse' && <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)' }}>Esta variante conserva el mismo grafo sin limpiar ni a.grad ni b.grad. Cada pasada siembra c.grad = 1, pero b.grad conserva su valor anterior: sus aportes se amplifican y a.grad crece más deprisa. El motor de la lección evita este efecto al limpiar los nodos intermedios.</p>}
      <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)' }}>Las políticas son modelos explícitos para comparar: un sistema que libera el grafo o que no conserva gradientes intermedios puede tratar las pasadas repetidas de otra forma.</p>
    </div>
  </Widget>;
}
