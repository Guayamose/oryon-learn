import {LineChart} from '@/widgets/kit';
type Point={k:number;vote:number;oracle:number;mean_seconds:number|null};
export default function MeasuredTime({models,metric,locale='es'}:{models:Record<string,{time_curve:Point[]}>;metric:'vote'|'oracle';locale?:'es'|'en'}){
 const en=locale==='en';
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
 const series=Object.entries(models).map(([name,model],i)=>({
  name,points:model.time_curve.filter(p=>p.mean_seconds!==null)
   .map(p=>[p.mean_seconds as number,p[metric]] as [number,number]).sort((a,b)=>a[0]-b[0]),
  color:colors[i%colors.length],
 })).filter(s=>s.points.length);
 if(!series.length)return <p>{en ? "No complete-batch times are available." : "No hay tiempos de lotes completos disponibles."}</p>;
 const max=Math.max(...series.flatMap(s=>s.points.map(p=>p[0])));
 return <div style={{padding:'0 1rem'}}><div style={{paddingBottom:'1.5rem'}}><LineChart series={series}
  x={{label:(en ? 'Wall seconds per problem (mean)' : 'Segundos de pared por problema (media)'),domain:[0,max*1.05]}}
  y={{label:(en ? 'Accuracy' : 'Acierto'),domain:[0,1]}} height={250}/></div>
  <p>{en ? "Each point averages per-problem time across the full set, summing only measured complete batches without separating the pilot or difficulty subgroups. Segments join measured points, not intermediate measurements. Backends, batch sizes, and additional logit-scoring work differ; position does not isolate model-size effects." : "Cada punto promedia los tiempos por problema sobre el conjunto entero; para cada problema suma únicamente lotes completos medidos, sin medir por separado el sondeo ni los subgrupos de dificultad. Los segmentos unen puntos medidos; no son mediciones intermedias. Los backends, tamaños de lote y el trabajo adicional de puntuación de logits difieren; la posición no aísla el efecto del tamaño del modelo."}</p>
  <details><summary>{en ? "Show measured points" : "Ver puntos medidos"}</summary><div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',textAlign:'right'}}><thead><tr><th scope="col">{en ? "Model" : "Modelo"}</th><th scope="col">{en ? "Samples" : "Muestras"}</th><th scope="col">{en ? "Seconds" : "Segundos"}</th><th scope="col">{en ? "Accuracy" : "Acierto"}</th></tr></thead><tbody>{Object.entries(models).flatMap(([name,model])=>model.time_curve.filter(p=>p.mean_seconds!==null).map(p=><tr key={`${name}-${p.k}`}><th scope="row">{name}</th><td>{p.k}</td><td>{p.mean_seconds!.toFixed(2)}</td><td>{(100*p[metric]).toFixed(1)} %</td></tr>))}</tbody></table></div></details>
 </div>;
}
