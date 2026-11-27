import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,LineChart} from '@/widgets/kit';
import data from './data.json';
type Method='hoeffding'|'bernstein';
export default function BonusMap(){
  const [episode,setEpisode]=useState(50),[action,setAction]=useState('1'),[method,setMethod]=useState<Method>('hoeffding');
  const source=data.curves[method],counts=source.history[episode-1],a=Number(action);
  const bon=(n:number)=>Math.min(10,10*Math.sqrt(2*Math.log(2+9*4*120)/Math.max(1,n)));
  const series=[{name:'UCBVI '+method,color:'var(--viz-1)',points:source.regret.slice(0,episode).map((v,i)=>[i+1,v] as [number,number])},{name:'Q-learning ε-voraz',color:'var(--viz-2)',points:data.curves.qlearning.regret.slice(0,episode).map((v,i)=>[i+1,v] as [number,number])}];
  return <Widget layout="bottom" hint="Cada celda muestra visitas y el bonus de Hoeffding para planificar el siguiente episodio, limitado al horizonte." onReset={()=>{setEpisode(50);setAction('1');setMethod('hoeffding');}}
    controls={<><Slider label="Episodios observados" min={1} max={120} step={1} value={episode} onChange={setEpisode}/><Segmented label="Acción" value={action} onChange={setAction} options={['0','1','2','3'].map(value=>({value,label:['Arriba','Abajo','Izquierda','Derecha'][Number(value)]}))}/><Segmented label="Trayectoria" value={method} onChange={setMethod} options={[{value:'hoeffding',label:'Hoeffding'},{value:'bernstein',label:'Bernstein'}]}/></>}
    readouts={<><Readout label="Regret realizado UCBVI" value={source.regret[episode-1].toFixed(1)} emphasis/><Readout label="Regret realizado Q-learning" value={data.curves.qlearning.regret[episode-1].toFixed(1)}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:'0.3rem'}}>{counts.map((row,s)=>{const n=row[a],b=bon(n);return <div key={s} style={{padding:'0.5rem',textAlign:'center',border:'1px solid var(--line)',background:`color-mix(in srgb, var(--viz-1) ${Math.round(8+45*b/10)}%, var(--surface))`}}>s{s}<br/>{n} visitas<br/>b={b.toFixed(2)}</div>})}</div>
    <LineChart series={series} x={{label:'Episodios',domain:[1,120]}} y={{label:'Regret realizado acumulado'}} height={200}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Datos reales del laboratorio: cuadrícula 3×3, horizonte 10, semilla 0. El mapa calcula el bonus de Hoeffding para el siguiente episodio a partir de las visitas acumuladas; no muestra el bonus de Bernstein. La línea resta retornos observados a V* y puede disminuir por azar.</p>
  </Widget>;
}
