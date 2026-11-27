import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';

function count(size: number, capacity: number): {calls: number; depth: number} {
  if (size <= capacity) return {calls: 1, depth: 0};
  const left = count(Math.floor(size / 2), capacity);
  const right = count(Math.ceil(size / 2), capacity);
  return {calls: 1 + left.calls + right.calls, depth: 1 + Math.max(left.depth, right.depth)};
}

/** Árbol binario determinista que compara descomponer al fallar con dividir hasta unidades. */
export default function Decompose() {
  const [size, setSize] = useState(12);
  const [capacity, setCapacity] = useState(3);
  const adaptive = count(size, capacity);
  const full = count(size, 1);
  return <Widget layout="bottom" hint="Cambia el tamaño y la capacidad. El modelo determinista divide una tarea fallida en dos mitades."
    onReset={() => {setSize(12); setCapacity(3);}}
    controls={<><Slider label="Tamaño de la tarea" min={1} max={32} step={1} value={size} onChange={setSize}/>
      <Slider label="Capacidad del ejecutor" min={1} max={8} step={1} value={capacity} onChange={setCapacity}/></>}
    readouts={<><Readout label="Llamadas bajo demanda" value={String(adaptive.calls)}/><Readout label="Llamadas al dividir todo" value={String(full.calls)}/><Readout label="Profundidad bajo demanda" value={String(adaptive.depth)}/></>}>
    <div style={{padding:'1rem', color:'var(--ink)'}}>
      <p>Una llamada resuelve cualquier tarea de tamaño menor o igual a la capacidad. Si no puede, la divide en dos tareas enteras y se repite el proceso. «Dividir todo» aplica la misma regla hasta tamaño uno.</p>
      {[['Bajo demanda', adaptive.calls, 'var(--viz-1)'], ['Hasta unidades', full.calls, 'var(--viz-2)']].map(([label, value, color]) => <div key={String(label)} style={{marginBottom:'.8rem'}}>
        <div style={{display:'flex',justifyContent:'space-between'}}><span>{label}</span><span>{value}</span></div>
        <div style={{height:16,background:'var(--surface-3)',borderRadius:4}}><div style={{width:`${100 * Number(value) / full.calls}%`,height:'100%',background:String(color),borderRadius:4}}/></div>
      </div>)}
      <p>Es una simulación ilustrativa sin errores de detección ni coste de coordinación, no una medición de un modelo.</p>
    </div>
  </Widget>;
}
