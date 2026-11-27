import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, fmtBytes, fmtTime } from '@/widgets/kit';

/** Contabilidad ideal de tráfico de una cadena de tres operaciones. */
export default function FusionBytes() {
  const [power,setPower]=useState(24);
  const [cut1,setCut1]=useState(true);
  const [cut2,setCut2]=useState(true);
  const n=2**power, bytesPer=13+8*(Number(cut1)+Number(cut2));
  const bytes=n*bytesPer, bandwidth=62.743894372833736e9;
  return <Widget layout="bottom" hint="Fusiona eliminando cortes. La estimación supone la misma tasa de copia para todo el tráfico." onReset={() => {setPower(24);setCut1(true);setCut2(true);}}
    controls={<><Slider label="Número de elementos, potencia de dos" value={power} min={18} max={24} step={1} onChange={setPower} format={x=>`2^${x}`} /><Toggle label="Separar tras la suma" checked={cut1} onChange={setCut1} /><Toggle label="Separar tras GELU" checked={cut2} onChange={setCut2} /></>}
    readouts={<><Readout label="Tráfico lógico" value={fmtBytes(bytes)} emphasis /><Readout label="Bytes por elemento" value={String(bytesPer)} /><Readout label="Tiempo ideal por copia" value={fmtTime(bytes/bandwidth)} /><Readout label="Triton medido para 2^24" value="4.524 ms" /></>}>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem',alignItems:'center'}}>
      {['Leer x y sesgo','Sumar','GELU','Dropout y escalar','Escribir y y máscara'].map((name,i)=><span key={name} style={{padding:'0.45rem 0.6rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:(i===1&&cut1)||(i===2&&cut2)?'var(--accent-soft)':'var(--surface)'}}>{name}</span>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Modelo FP32: dos lecturas y una escritura de 4 bytes, más un byte de máscara escrita. Cada corte añade una escritura y una lectura FP32. La referencia de copia medida es 62.74 GB/s en una ejecución WSL de RTX 3060 bajo carga compartida; es una comparación idealizada, no un techo garantizado ni una predicción de PyTorch.</p>
  </Widget>;
}
