import { useEffect, useMemo, useState } from 'react';
import { LineChart, Readout, Segmented, Select, Slider, Widget, num, type Series } from '@/widgets/kit';
import digits from './digit-propagation.json';
import { correlation, orbit, type Activation } from './field';

const layers=[1,5,10,20,30,40,50];
const raw=digits.pixels.map(image=>image.flat());
const initialCosine=raw[0].reduce((sum,v,i)=>sum+v*raw[1][i],0)/(Math.hypot(...raw[0])*Math.hypot(...raw[1]));
function heat(values:number[],signed:boolean){
  return <svg viewBox="0 0 80 80" role="img" aria-label={signed?'Activaciones de 64 características reordenadas en cuadrícula':'Imagen original del dígito'} style={{width:'100%',maxWidth:120,height:'auto'}}>{values.map((v,i)=><rect key={i} x={(i%8)*10} y={Math.floor(i/8)*10} width="10" height="10" fill={signed&&v<0?'var(--viz-2)':'var(--viz-1)'} opacity={.12+.88*Math.min(1,Math.abs(v))}/>)}</svg>;
}

export default function CorrelationMapCobweb(){
  const [activation,setActivation]=useState<Activation>('tanh');
  const [sw,setSw]=useState('1.76');
  const [index,setIndex]=useState(3);
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const actual=digits.cases.find(c=>c.activation===activation&&c.sw2===Number(sw))!;
  const measured=actual.records.find(r=>r.layer===layers[index])!;
  const qstar=actual.q_star,sb=actual.sb2;
  const result=useMemo(()=>{
    const values=orbit(qstar,Number(sw),sb,initialCosine,50,activation);
    const curve=Array.from({length:101},(_,i)=>{const c=-1+2*i/100;return [c,correlation(c,qstar,Number(sw),sb,activation).value] as const;});
    return {values,curve};
  },[sw,activation]);
  const X=(v:number)=>45+160*(v+1),Y=(v:number)=>185-80*(v+1);
  const paths:string[]=[];
  for(let i=0;i<Math.min(15,layers[index]);i++) paths.push(`${X(result.values[i])},${Y(result.values[i])} ${X(result.values[i])},${Y(result.values[i+1])} ${X(result.values[i+1])},${Y(result.values[i+1])}`);
  const series:Series[]=[{name:'Teoría con q=q*',color:'var(--viz-1)',points:result.values.map((v,i)=>[i,v])},
    {name:'Red finita: preactivaciones',color:'var(--viz-2)',points:[[0,initialCosine],...actual.records.map(r=>[r.layer,r.preactivation_cosine??NaN] as [number,number])]}];
  const choices=activation==='tanh'?['1','1.76','3']:activation==='relu'?['2']:['1.76'];
  return <Widget layout="bottom" hint="Mueve la capa y cambia la activación; compara la telaraña con dos entradas y pesos compartidos." onReset={()=>{setActivation('tanh');setSw('1.76');setIndex(3);}}
    controls={<><Segmented<Activation> label="Activación" value={activation} onChange={v=>{setActivation(v);setSw(v==='relu'?'2':'1.76');}} options={[{value:'tanh',label:'tanh'},{value:'relu',label:'ReLU'},{value:'gelu',label:'GELU'}]}/><Select label="Varianza de pesos σw²" value={sw} onChange={setSw} options={choices.map(v=>({value:v,label:v}))}/><Slider label="Capa observada" min={0} max={layers.length-1} step={1} value={index} onChange={setIndex} format={v=>String(layers[v])}/></>}
    readouts={<><Readout label="Correlación medida de preactivaciones" value={measured.preactivation_cosine===null?'No definida':num(measured.preactivation_cosine,3)} emphasis/><Readout label="Predicción con q=q*" value={num(result.values[layers[index]],3)}/><Readout label="q de las dos preactivaciones" value={`${num(measured.q[0],3)}; ${num(measured.q[1],3)}`}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Dos imágenes distintas del dígito {digits.class}, extraídas de load_digits, recorren la misma red de anchura 64 con pesos y bias compartidos. El mapa teórico usa q=q*; en la red finita las dos normas fluctúan y se muestran por separado.</p>
    {ready?<svg viewBox="0 0 400 210" role="img" aria-label="Telaraña del mapa de correlación con diagonal y primeras iteraciones" style={{width:'100%',maxHeight:280}}>
      <line x1="45" y1="185" x2="365" y2="25" stroke="var(--ink-3)" strokeDasharray="5 4"/>
      <polyline points={result.curve.map(([x,y])=>`${X(x)},${Y(y)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
      {paths.map((p,i)=><polyline key={i} points={p} fill="none" stroke="var(--viz-2)" strokeWidth="1.5"/>)}
      <text x="200" y="207" textAnchor="middle" fill="var(--ink-2)" fontSize="12">c</text><text x="10" y="18" fill="var(--ink-2)" fontSize="12">C(c)</text>
      <text x="45" y="200" textAnchor="middle" fill="var(--ink-2)" fontSize="11">−1</text><text x="365" y="200" textAnchor="middle" fill="var(--ink-2)" fontSize="11">1</text>
    </svg>:<div role="status" style={{height:210}}>Preparando la telaraña…</div>}
    {ready?<LineChart series={series} x={{label:'Capa',domain:[0,50]}} y={{label:'Correlación',domain:[-1,1]}} marker={layers[index]} endDots={false} height={220}/>:<div role="status" style={{height:220}}>Preparando la gráfica…</div>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'1rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{raw.map((pixels,i)=><div key={i}><div>Imagen original {i+1}</div>{heat(pixels,false)}<div>Activaciones de la capa {layers[index]}</div>{measured.activations&&heat(measured.activations[i],true)}</div>)}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Los mapas inferiores reordenan 64 activaciones en una cuadrícula de 8×8: son características ocultas, no imágenes reconstruidas. Azul indica positivo y naranja negativo; la intensidad se satura a magnitud 1. La red usa semilla 21210 y σb²={num(sb,2)}; las dos entradas se escalan a norma 8. ReLU usa su punto crítico con q*=1; GELU usa σw²=1,76 y sesgo positivo. Su CDF se aproxima numéricamente. La teoría parte del mismo coseno, pero de q fijo, y no coincide necesariamente con cada trayectoria finita.</p>
  </Widget>;
}
