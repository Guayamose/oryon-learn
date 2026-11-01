import { useState } from 'react';
import { Legend, Player, Segmented, Widget, num, useStepper } from '@/widgets/kit';
import model from './rbm-trained.json';

type Start = 'test' | 'persistente' | 'ruido binario';
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const hiddenProbabilities = (visible: number[]) => model.hidden_bias.map((bias, j) => sigmoid(bias + visible.reduce((sum, v, i) => sum + v * model.W[i][j], 0)));
const visibleProbabilities = (hidden: number[]) => model.visible_bias.map((bias, i) => sigmoid(bias + hidden.reduce((sum, h, j) => sum + h * model.W[i][j], 0)));
const jointEnergy = (visible: number[], hidden: number[]) => -visible.reduce((sum, v, i) => sum + v * model.visible_bias[i], 0) - hidden.reduce((sum, h, j) => sum + h * model.hidden_bias[j], 0) - visible.reduce((sum, v, i) => sum + v * hidden.reduce((a, h, j) => a + h * model.W[i][j], 0), 0);

function BitGrid({ bits, columns, color, label }: { bits: number[] | null; columns: number; color: string; label: string }) {
  return <div role="img" aria-label={label} style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 2, width: '100%', maxWidth: 220, aspectRatio: `${columns} / ${bits ? bits.length / columns : 4}`, padding: 4, border: '1px solid var(--line)', borderRadius: 5 }}>
    {Array.from({ length: bits?.length ?? 32 }, (_, i) => <span key={i} style={{ background: bits?.[i] ? color : 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 2 }} />)}
  </div>;
}

/** Animación de estados guardados de una RBM PCD entrenada en dígitos binarios. */
export default function RbmGibbs() {
  const [start, setStart] = useState<Start>('test');
  const player = useStepper(161, { interval: 450 });
  const chain = model.chains.find(c => c.name === start)!;
  const frame = player.step;
  const hiddenStep = frame === 0 ? -1 : Math.floor((frame - 1) / 2);
  const visibleStep = Math.floor(frame / 2);
  const visible = chain.visible[visibleStep];
  const hidden = hiddenStep >= 0 ? chain.hidden[hiddenStep] : null;
  const stage = frame === 0 ? 'Inicio visible' : frame % 2 ? 'Muestra ocultas dado el visible' : 'Muestra visibles dadas las ocultas';
  const probabilities = frame === 0 || frame % 2 ? hiddenProbabilities(visible) : visibleProbabilities(hidden!);
  const meanProbability = probabilities.reduce((a, b) => a + b, 0) / probabilities.length;
  const activeHidden = hidden ? hidden.reduce((a, b) => a + b, 0) : 0;
  const reset = (next: Start) => { player.reset(); setStart(next); };
  return <Widget layout="bottom" hint="Reproduce las medias etapas: primero se muestrean las ocultas y después todos los píxeles visibles." onReset={() => reset('test')}
    controls={<Segmented label="Origen de la cadena" value={start} onChange={reset} options={[{ value: 'test', label: 'Dígito de test' }, { value: 'persistente', label: 'Búfer persistente' }, { value: 'ruido binario', label: 'Ruido binario' }]} />}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>Etapa actual</span><br /><strong>{stage}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>Media de probabilidades condicionales</span><br /><strong>{num(meanProbability, 3)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>Energía conjunta E(v,h)</span><br /><strong>{hidden ? num(jointEnergy(visible, hidden), 3) : 'Espera a las ocultas'}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>Ocultas activas</span><br /><strong>{hidden ? `${activeHidden} / ${model.hidden_count}` : 'Aún no muestreadas'}</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.7rem' }}>{stage}. {start === 'test' ? `El estado inicial es el ejemplo ${chain.test_index} de test, etiquetado ${chain.label}; la etiqueta solo identifica el inicio.` : 'Se parte de un estado guardado, sin etiqueta de clase.'}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem', maxWidth: 500, margin: '0 auto 0.8rem' }}>
        <div><strong style={{ fontSize: 'var(--text-sm)' }}>Visibles: 8 × 8</strong><BitGrid bits={visible} columns={8} color="var(--viz-1)" label={`Visible, ${visible.reduce((a, b) => a + b, 0)} píxeles activos`} /></div>
        <div><strong style={{ fontSize: 'var(--text-sm)' }}>Ocultas: 4 × 8</strong><BitGrid bits={hidden} columns={8} color="var(--viz-2)" label={hidden ? `${activeHidden} unidades ocultas activas` : 'Unidades ocultas aún no muestreadas'} /></div>
      </div>
      <div style={{ marginBottom: '0.7rem' }}><Player stepper={player} label={s => `${Math.floor(s / 2)} / 80 ciclos`} /></div>
      <Legend items={[{ label: 'Visible activa', color: 'var(--viz-1)' }, { label: 'Oculta activa', color: 'var(--viz-2)' }]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>RBM binaria con {model.visible_count} visibles y {model.hidden_count} ocultas, entrenada por PCD durante {model.epochs} épocas, lote {model.batch_size} y tasa {num(model.learning_rate, 2)}. El conjunto de dígitos 8 × 8 se binarizó con umbral ≥ 8 y se dividió en {model.train_count} ejemplos de entrenamiento y {model.test_count} de test, semilla {model.split_seed}. Las semillas de inicialización, orden de lotes y cadena persistente son {model.init_seed}, {model.order_seed} y {model.chain_seed}; la trayectoria seleccionada usa semilla {chain.seed}. Los pesos y 80 ciclos por origen provienen de la ejecución real del laboratorio en Pyodide.</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>Las condicionales se factorizan al fijar el otro bloque: p(hⱼ = 1 | v) = σ(bⱼ + ΣᵢvᵢWᵢⱼ) y p(vᵢ = 1 | h) = σ(aᵢ + ΣⱼWᵢⱼhⱼ). La lectura muestra la media de las probabilidades del bloque recién muestreado; al inicio anticipa las de las ocultas. No es la probabilidad del estado completo. La energía conjunta puede subir o bajar durante Gibbs; unas pocas trayectorias no prueban mezcla ni convergencia al equilibrio.</p>
    </div>
  </Widget>;
}
