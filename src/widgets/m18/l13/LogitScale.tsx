import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, BarChart, num } from '@/widgets/kit';

/** Examina la entropía de una fila con normas de consulta y controles de logits. */
export default function LogitScale() {
  const [norm,setNorm] = useState(4);
  const [qknorm,setQknorm] = useState(false);
  const [cap,setCap] = useState(false);
  // q=(norm,0), tres claves unitarias con primeras coordenadas 1, 0.5 y -0.5.
  const logits=[1,0.5,-0.5].map(c => (qknorm?1:norm)*c/Math.sqrt(2)).map(z=>cap?1.5*Math.tanh(z/1.5):z);
  const max=Math.max(...logits), exp=logits.map(z=>Math.exp(z-max)), sum=exp.reduce((a,b)=>a+b,0);
  const probabilities=exp.map(x=>x/sum);
  const entropy=-probabilities.reduce((a,p)=>a+p*Math.log(p),0);
  return <Widget hint="Aumenta la norma y activa cada control. Es una fila algebraica, no una curva de entrenamiento." onReset={() => {setNorm(4);setQknorm(false);setCap(false);}}
    controls={<><Slider label="Norma de la consulta" value={norm} min={0.2} max={10} step={0.2} onChange={setNorm} /><Toggle label="Normalizar Q y K" checked={qknorm} onChange={setQknorm} /><Toggle label="Soft-capping, c = 1.5" checked={cap} onChange={setCap} /></>}
    readouts={<><Readout label="Entropía de la fila" value={num(entropy,3)} /><Readout label="Probabilidad máxima" value={num(Math.max(...probabilities),3)} emphasis /></>}>
    <BarChart data={probabilities.map((p,i)=>({label:`Clave ${i+1}`,value:p}))} y={{label:'Probabilidad',domain:[0,1]}} height={240} />
  </Widget>;
}
