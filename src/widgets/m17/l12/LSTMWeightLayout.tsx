import { useState } from 'react';
import { Readout, Toggle, Widget, num } from '@/widgets/kit';

type Gate = 'i' | 'f' | 'g' | 'o';
const CANONICAL: Gate[] = ['i', 'f', 'g', 'o'];
const DATA: Record<Gate, { wx: [number, number]; wh: number; bias: number }> = {
  i: { wx: [.4, -.2], wh: .3, bias: .1 },
  f: { wx: [-.1, .5], wh: .2, bias: .4 },
  g: { wx: [.7, .2], wh: -.3, bias: -.1 },
  o: { wx: [.2, .6], wh: .1, bias: -.3 },
};
const X = [.7, -.2], H0 = .3, C0 = .4;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
function forward(order: Gate[], duplicateBias: boolean) {
  const z = order.map(gate => {
    const row = DATA[gate];
    return row.wx[0] * X[0] + row.wx[1] * X[1] + row.wh * H0 + row.bias * (duplicateBias ? 2 : 1);
  });
  const [i, f, g, o] = [sigmoid(z[0]), sigmoid(z[1]), Math.tanh(z[2]), sigmoid(z[3])];
  const c = f * C0 + i * g;
  return { c, h: o * Math.tanh(c) };
}

export default function LSTMWeightLayout({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [order, setOrder] = useState<Gate[]>(['i', 'f', 'o', 'g']);
  const [duplicateBias, setDuplicateBias] = useState(false);
  const [dragged, setDragged] = useState<number | null>(null);
  const expected = forward(CANONICAL, false), current = forward(order, duplicateBias);
  const correct = order.every((gate, i) => gate === CANONICAL[i]) && !duplicateBias;
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length) return;
    setOrder(previous => {
      const result = [...previous];
      const [gate] = result.splice(from, 1);
      result.splice(to, 0, gate);
      return result;
    });
  };
  const reset = () => { setOrder(['i', 'f', 'o', 'g']); setDuplicateBias(false); setDragged(null); };
  return <Widget layout="bottom" ariaLabel={en?"LSTM gate and bias order":"Orden de puertas y sesgos de una LSTM"} onReset={reset}
    hint={en?"Reorder blocks by dragging or with arrows, and compare the output.":"Reordena los bloques arrastrándolos o con las flechas, y compara la salida."}
    controls={<Toggle label={en?"Also copy the bias into bias_hh":"Copiar el sesgo también en bias_hh"} checked={duplicateBias} onChange={setDuplicateBias} />}
    readouts={<>
      <Readout label={en?"Reference c":"c propio"} value={num(expected.c, 5)} /><Readout label={en?"Packed c":"c con el empaquetado"} value={num(current.c, 5)} />
      <Readout label={en?"Reference h":"h propio"} value={num(expected.h, 5)} /><Readout label={en?"Packed h":"h con el empaquetado"} value={num(current.h, 5)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>An explicit cell with input dimension 2 and state dimension 1. PyTorch interprets rows in i, f, g, o slices. The blocks you place contain their input and recurrent weights and the original bias.</> : <>Una celda explícita con entrada de dimensión 2 y estado de dimensión 1. PyTorch interpreta las filas por franjas i, f, g, o. Los bloques que colocas contienen sus pesos de entrada, recurrentes y el sesgo original.</>}</p>
    <div style={{ display: 'grid', gap: 6 }}>
      {order.map((gate, index) => <div key={gate} draggable onDragStart={() => setDragged(index)} onDragEnd={() => setDragged(null)} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (dragged !== null) move(dragged, index); setDragged(null); }} style={{ border: '1px solid var(--line)', borderRadius: 5, background: 'var(--surface-2)', padding: 8, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 'var(--text-sm)' }}>
        <strong>{en ? "Slot " : "Ranura "}{CANONICAL[index]} ← {en ? "block " : "bloque "}{gate}</strong>
        <span>{en ? "Input W [" : "W entrada ["}{DATA[gate].wx.map(x => num(x, 1)).join(', ')}{en ? "], recurrent W " : "], W recurrente "}{num(DATA[gate].wh, 1)}, b {num(DATA[gate].bias, 1)}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}><button type="button" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`${en ? "Move block up" : "Subir bloque"} ${gate}`}>↑</button><button type="button" disabled={index === 3} onClick={() => move(index, index + 1)} aria-label={`${en ? "Move block down" : "Bajar bloque"} ${gate}`}>↓</button></span>
      </div>)}
    </div>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{en ? <>{correct ? "The gate order and sum of biases match the reference model." : "The packing does not reproduce both reference conventions."} Difference in h: {num(Math.abs(expected.h - current.h), 6)}.</> : <>{correct ? 'El orden y la suma de sesgos coinciden con el modelo propio.' : 'El empaquetado no reproduce ambas convenciones del modelo propio.'} Diferencia en h: {num(Math.abs(expected.h - current.h), 6)}.</>}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>Model calculated directly with x=[0.7; −0.2], h₀=0.3 and c₀=0.4. weight_ih has shape 4×2 and weight_hh 4×1; each bias has four entries. The reference copies b to bias_ih and zero to bias_hh. Copying b to both yields 2b. Matching a single example does not prove general parity: the local cell checks all outputs and gradients.</> : <>Modelo calculado directamente con x=[0,7; −0,2], h₀=0,3 y c₀=0,4. La forma de weight_ih es 4×2 y la de weight_hh es 4×1; cada sesgo tiene cuatro entradas. La referencia copia b en bias_ih y cero en bias_hh. Copiar b en ambos suma 2b. Coincidir en un solo ejemplo no demuestra paridad general: la celda local la comprueba en todas las salidas y gradientes.</>}</p>
  </Widget>;
}
