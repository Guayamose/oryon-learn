import {LineChart} from '@/widgets/kit';
type Point={k:number;vote:number;oracle:number;mean_seconds:number|null};
export default function MeasuredTime({models,metric}:{models:Record<string,{time_curve:Point[]}>;metric:'vote'|'oracle'}){
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
 const series=Object.entries(models).map(([name,model],i)=>({
  name,points:model.time_curve.filter(p=>p.mean_seconds!==null)
   .map(p=>[p.mean_seconds as number,p[metric]] as [number,number]).sort((a,b)=>a[0]-b[0]),
  color:colors[i%colors.length],
 })).filter(s=>s.points.length);
 if(!series.length)return <p>No hay tiempos de lotes completos disponibles.</p>;
 const max=Math.max(...series.flatMap(s=>s.points.map(p=>p[0])));
 return <div style={{padding:'0 1rem'}}><div style={{paddingBottom:'1.5rem'}}><LineChart series={series}
  x={{label:'Segundos de pared por problema (media)',domain:[0,max*1.05]}}
  y={{label:'Acierto',domain:[0,1]}} height={250}/></div>
  <p>Cada punto promedia los tiempos por problema sobre el conjunto entero; para cada problema suma únicamente lotes completos medidos, sin medir por separado el sondeo ni los subgrupos de dificultad. Los segmentos unen puntos medidos; no son mediciones intermedias. Los backends, tamaños de lote y el trabajo adicional de puntuación de logits difieren; la posición no aísla el efecto del tamaño del modelo.</p>
  <details><summary>Ver puntos medidos</summary><div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',textAlign:'right'}}><thead><tr><th scope="col">Modelo</th><th scope="col">Muestras</th><th scope="col">Segundos</th><th scope="col">Acierto</th></tr></thead><tbody>{Object.entries(models).flatMap(([name,model])=>model.time_curve.filter(p=>p.mean_seconds!==null).map(p=><tr key={`${name}-${p.k}`}><th scope="row">{name}</th><td>{p.k}</td><td>{p.mean_seconds!.toFixed(2)}</td><td>{(100*p[metric]).toFixed(1)} %</td></tr>))}</tbody></table></div></details>
 </div>;
}
