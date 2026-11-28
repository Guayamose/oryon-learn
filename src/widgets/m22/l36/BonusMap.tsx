import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,LineChart} from '@/widgets/kit';
import data from './data.json';
type Method='hoeffding'|'bernstein';
export default function BonusMap({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
  const [episode,setEpisode]=useState(50),[action,setAction]=useState('1'),[method,setMethod]=useState<Method>('hoeffding');
  const source=data.curves[method],counts=source.history[episode-1],a=Number(action);
  const bon=(n:number)=>Math.min(10,10*Math.sqrt(2*Math.log(2+9*4*120)/Math.max(1,n)));
  const series=[{name:'UCBVI '+method,color:'var(--viz-1)',points:source.regret.slice(0,episode).map((v,i)=>[i+1,v] as [number,number])},{name:en ? 'ε-greedy Q-learning' : 'Q-learning ε-voraz',color:'var(--viz-2)',points:data.curves.qlearning.regret.slice(0,episode).map((v,i)=>[i+1,v] as [number,number])}];
  return <Widget layout="bottom" hint={en ? "Each cell shows visits and the Hoeffding bonus for planning the next episode, capped by the horizon." : "Cada celda muestra visitas y el bonus de Hoeffding para planificar el siguiente episodio, limitado al horizonte."} onReset={()=>{setEpisode(50);setAction('1');setMethod('hoeffding');}}
    controls={<><Slider label={en ? "Episodes observed" : "Episodios observados"} min={1} max={120} step={1} value={episode} onChange={setEpisode}/><Segmented label={en ? "Action" : "Acción"} value={action} onChange={setAction} options={['0','1','2','3'].map(value=>({value,label:(en ? ['Up','Down','Left','Right'] : ['Arriba','Abajo','Izquierda','Derecha'])[Number(value)]}))}/><Segmented label={en ? "Trajectory" : "Trayectoria"} value={method} onChange={setMethod} options={[{value:'hoeffding',label:'Hoeffding'},{value:'bernstein',label:'Bernstein'}]}/></>}
    readouts={<><Readout label={en ? "Realized UCBVI regret" : "Regret realizado UCBVI"} value={source.regret[episode-1].toFixed(1)} emphasis/><Readout label={en ? "Realized Q-learning regret" : "Regret realizado Q-learning"} value={data.curves.qlearning.regret[episode-1].toFixed(1)}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:'0.3rem'}}>{counts.map((row,s)=>{const n=row[a],b=bon(n);return <div key={s} style={{padding:'0.5rem',textAlign:'center',border:'1px solid var(--line)',background:`color-mix(in srgb, var(--viz-1) ${Math.round(8+45*b/10)}%, var(--surface))`}}>s{s}<br/>{n} {en ? 'visits' : 'visitas'}<br/>b={b.toFixed(2)}</div>})}</div>
    <LineChart series={series} x={{label:(en ? "Episodes" : 'Episodios'),domain:[1,120]}} y={{label:(en ? "Cumulative realized regret" : 'Regret realizado acumulado')}} height={200}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Actual laboratory data: 3×3 grid, horizon 10, seed 0. The map calculates the next episode’s Hoeffding bonus from cumulative visits; it does not show the Bernstein bonus. The line subtracts observed returns from V* and may decrease by chance." : "Datos reales del laboratorio: cuadrícula 3×3, horizonte 10, semilla 0. El mapa calcula el bonus de Hoeffding para el siguiente episodio a partir de las visitas acumuladas; no muestra el bonus de Bernstein. La línea resta retornos observados a V* y puede disminuir por azar."}</p>
  </Widget>;
}
