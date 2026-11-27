import {useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import styles from './CostModel.module.css';

export default function CostModel(){
  const [p,setP]=useState(8),[logAlpha,setLogAlpha]=useState(1),[logBeta,setLogBeta]=useState(2),[size,setSize]=useState(64);
  const [measurements,setMeasurements]=useState('');
  const alpha=10**logAlpha,beta=10**logBeta;
  const ring=(n:number)=>2*(p-1)*(alpha*1e-6+n/(p*beta*1e9));
  const doubling=(n:number)=>Math.log2(p)*(alpha*1e-6+n/(beta*1e9));
  const tree=(n:number)=>2*Math.log2(p)*(alpha*1e-6+n/(beta*1e9));
  const doubleTree=(n:number)=>2*Math.log2(p)*alpha*1e-6+2*(p-1)*n/(p*beta*1e9);
  const sizes=Array.from({length:21},(_,i)=>Math.pow(2,i+8));
  const observed:[number,number][]=measurements.split('\n').map(line=>line.trim().split(/[;,\s]+/).map(Number)).filter(([n,ms])=>Number.isFinite(n)&&Number.isFinite(ms)&&n>=256&&n<=2**28&&ms>0).map(([n,ms])=>[Math.log2(n),Math.log10(ms/1000)] as [number,number]).sort((a,b)=>a[0]-b[0]);
  return <Widget layout="bottom" hint="El eje horizontal es log₂ de bytes y el vertical log₁₀ de segundos; son modelos ideales." onReset={()=>{setP(8);setLogAlpha(1);setLogBeta(2);setSize(64);setMeasurements('');}}
    controls={<><Slider label="Rangos (potencia de dos)" min={2} max={16} step={2} value={p} onChange={v=>setP(v<=2?2:v<=4?4:v<=8?8:16)}/><Slider label="log₁₀ latencia en µs" min={-1} max={4} step={0.1} value={logAlpha} onChange={setLogAlpha}/><Slider label="log₁₀ ancho en GB/s" min={-2} max={3} step={0.1} value={logBeta} onChange={setLogBeta}/><Slider label="Mensaje (MiB)" min={1} max={256} step={1} value={size} onChange={setSize}/><label className={styles.measurements}>Medidas propias: bytes y milisegundos por línea<textarea className={styles.input} aria-label="Medidas propias en bytes y milisegundos" value={measurements} onChange={e=>setMeasurements(e.target.value)} rows={3} placeholder={'1024 0.2\n4096 0.3'}/></label></>}
    readouts={<><Readout label="Latencia / ancho" value={`${alpha.toPrecision(3)} µs / ${beta.toPrecision(3)} GB/s`}/><Readout label="Anillo" value={`${(ring(size*2**20)*1e3).toFixed(3)} ms`} emphasis/><Readout label="Doble árbol ideal" value={`${(doubleTree(size*2**20)*1e3).toFixed(3)} ms`}/><Readout label="Recursive doubling" value={`${(doubling(size*2**20)*1e3).toFixed(3)} ms`}/></>}>
    <LineChart series={[{name:'Anillo',color:'var(--viz-1)',points:sizes.map(n=>[Math.log2(n),Math.log10(ring(n))])},{name:'Doble árbol ideal',color:'var(--viz-2)',points:sizes.map(n=>[Math.log2(n),Math.log10(doubleTree(n))])},{name:'Recursive doubling',color:'var(--viz-3)',points:sizes.map(n=>[Math.log2(n),Math.log10(doubling(n))])},{name:'Árbol simple',color:'var(--viz-4)',dashed:true,points:sizes.map(n=>[Math.log2(n),Math.log10(tree(n))])},...(observed.length?[{name:'Medidas propias',color:'var(--viz-5)',points:observed}]:[])]} x={{label:'log₂(bytes)',domain:[8,28]}} y={{label:'log₁₀(segundos)'}} height={230}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El doble árbol usa una aproximación optimista: latencia de dos recorridos logarítmicos más tráfico equilibrado mínimo. El árbol simple envía el vector completo por nivel. Introduce pares numéricos entre 256 y 2²⁸ bytes para superponer medidas; usa los parámetros correspondientes al ensayo. Segmentación, topología y software pueden cambiar el cruce.</p>
  </Widget>;
}
