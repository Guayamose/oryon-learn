import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';

/** McNemar usa únicamente los dos tipos de desacuerdo. */
export default function Discord() {
  const [b,setB]=useState(30),[c,setC]=useState(15),[both,setBoth]=useState(200),[neither,setNeither]=useState(100);
  const m=b+c; const statistic=m ? Math.max(0,Math.abs(b-c)-1)**2/m : 0;
  let tail=0; for(let k=0;k<=Math.min(b,c);k++){let prob=Math.pow(.5,m);for(let j=1;j<=k;j++)prob*= (m-j+1)/j;tail+=prob;}
  const p=Math.min(1,2*tail);
  return <Widget layout="bottom" controls={<><Slider label="A acierta, B falla" value={b} min={0} max={100} step={1} onChange={setB}/><Slider label="B acierta, A falla" value={c} min={0} max={100} step={1} onChange={setC}/><Slider label="Ambos aciertan" value={both} min={0} max={500} step={10} onChange={setBoth}/><Slider label="Ambos fallan" value={neither} min={0} max={500} step={10} onChange={setNeither}/></>} readouts={<><Readout label="Desacuerdos" value={String(m)}/><Readout label="McNemar corregido" value={statistic.toFixed(3)}/><Readout label="p exacto bilateral" value={p.toFixed(4)}/></>} onReset={()=>{setB(30);setC(15);setBoth(200);setNeither(100)}} hint="Cambia las celdas: los acuerdos modifican las precisiones, no el contraste exacto.">
  <table style={{width:'100%',textAlign:'center',borderCollapse:'collapse'}}><thead><tr><th></th><th>B acierta</th><th>B falla</th></tr></thead><tbody><tr><th>A acierta</th><td>{both}</td><td>{b}</td></tr><tr><th>A falla</th><td>{c}</td><td>{neither}</td></tr></tbody></table>
  <p>Las celdas fuera de la diagonal deciden la prueba bajo la nula condicional de probabilidades iguales de ambos desacuerdos.</p></Widget>;
}
