import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';
import results from './grid_results.json';

export default function GridPolicy({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [diversity,setDiversity]=useState('0'),[seed,setSeed]=useState(1),[coin,setCoin]=useState(2);
  const row=results.find(r=>r.diversity===Number(diversity)&&r.seed===seed);
  const test=row?.test.find(r=>r.coin===coin);
  return <Widget locale={locale} layout="bottom" hint={en ? "Deterministic trajectories for PPO trained on CPU, with 30,208 steps per seed (30,000 requested, rounded up by batch size). Pickup takes a separate action. Moving the coin selects another measured trajectory." : "Trayectorias deterministas de PPO entrenado realmente en CPU: 30 208 pasos por semilla (30 000 solicitados, redondeados por lotes). La recogida requiere una acción aparte; cambiar de moneda consulta otra trayectoria ya medida."} onReset={()=>{setDiversity('0');setSeed(1);setCoin(2);}}
    controls={<><Segmented label={en ? "Probability of varying the position during training" : "Probabilidad de posición variable en entrenamiento"} value={diversity} onChange={setDiversity} options={[{value:'0',label:'0 %'},{value:'0.25',label:'25 %'},{value:'1',label:'100 %'}]}/><Slider label={en ? "Seed" : "Semilla"} min={1} max={3} step={1} value={seed} onChange={setSeed}/><Slider label={en ? "Coin position" : "Posición de la moneda"} min={1} max={5} step={1} value={coin} onChange={setCoin}/></>}
    readouts={<><Readout label={en ? "Picks up the coin" : "Recoge la moneda"} value={test?(test.success?(en ? "Yes" : 'Sí'):'No'):(en ? "Pending" : 'Pendiente')}/><Readout label={en ? "Positions solved by this policy" : "Posiciones resueltas por esta política"} value={row?`${row.test.filter(x=>x.success).length}/5`:(en ? "Pending" : 'Pendiente')}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(6,1fr)',gap:4,padding:'1rem'}}>{Array.from({length:6},(_,i)=><div key={i} style={{textAlign:'center',padding:'.6rem 0',border:'1px solid var(--axis)',borderRadius:6,color:'var(--ink)',background:i===coin?'var(--viz-3)':'var(--surface-2)'}}>{i}<br/>{i===coin?'●':'·'}</div>)}</div>
    <p style={{padding:'0 1rem',color:'var(--ink)'}}>{en ? "Path:" : "Recorrido:"} {test?test.path.join(' → '):(en ? "result not yet available" : 'resultado aún no disponible')}</p>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "A repeated final step can represent a pickup action. The result shows whether pickup succeeded. Positions stay fixed throughout each episode." : "El último paso repetido puede ser la acción de recoger; el resultado indica si la recogida fue correcta. Las posiciones no cambian durante cada episodio."}</p>
  </Widget>;
}
