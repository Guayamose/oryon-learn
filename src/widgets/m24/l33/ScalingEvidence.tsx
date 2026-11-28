import {useState} from 'react';
import {Widget,Segmented,Select,Slider,Readout,Legend} from '@/widgets/kit';
type Axis='objects'|'environments'|'pairs';
type Row=(number|null)[];
// Lin et al., tablas 4–6: puntuación bruta Pour Water, de 0 a 9.
// Filas: 1,2,4,8,16,32; columnas: 3.125,6.25,12.5,25,50,100 %.
const raw:Record<Axis,Row[]>={
 objects:[[null,null,null,null,null,1.2],[null,null,null,null,3.175,4.725],[null,null,null,4.55,4.8,6.425],[null,null,4.575,6.075,6.325,7.275],[null,3.6,6.65,7.425,7.9,7.625],[2.45,6.575,8.25,7.925,8.075,8.45]],
 environments:[[null,null,null,null,null,1.3],[null,null,null,null,2.85,3.325],[null,null,null,2.55,4.3,4.475],[null,null,3.925,6.1,6.575,6.2],[null,4.15,6.2,6.525,7.85,8],[3.475,6.55,7.2,8.65,8.75,8.6]],
 pairs:[[null,null,null,null,null,.45],[null,null,null,null,1.65,1.425],[null,null,null,2.725,5.3,5.325],[null,null,4.95,6.175,5.775,5.625],[null,4.8,5.8,6.9,6.95,6.875],[3.95,5.225,6.95,7.575,8.3,7.875]],
};
const sizes=[1,2,4,8,16,32],fractions=[.03125,.0625,.125,.25,.5,1],labels=['3.125 %','6.25 %','12.5 %','25 %','50 %','100 %'];
const cost=(n:number,f:number)=>Math.ceil(n*120*f);
export default function ScalingEvidence({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [axis,setAxis]=useState<Axis>('pairs'),[fraction,setFraction]=useState('3'),[budget,setBudget]=useState(2000);
 const column=Number(fraction), rows=raw[axis];
 const candidates=rows.flatMap((row,i)=>row.flatMap((value,j)=>value!==null&&cost(sizes[i],fractions[j])<=budget?[{n:sizes[i],j,score:value/9,cost:cost(sizes[i],fractions[j])}]:[]));
 const best=[...candidates].sort((a,b)=>b.score-a.score)[0];
 return <Widget hint={english ? "Published Pour Water scores, not success rate. Cost is a nominal estimate; only tabulated combinations in this experiment are compared." : "Puntuaciones publicadas de Pour Water, no tasa de éxito. El coste es una estimación nominal; solo comparamos combinaciones tabuladas en este experimento."}
 onReset={()=>{setAxis('pairs');setFraction('3');setBudget(2000);}}
 controls={<><Segmented label={english ? "Training variation" : "Variación de entrenamiento"} value={axis} onChange={setAxis} options={[{value:'objects',label:(english ? 'Objects' : 'Objetos')},{value:'environments',label:(english ? 'Environments' : 'Entornos')},{value:'pairs',label:(english ? 'Both' : 'Ambos')}]}/>
 <Select label={english ? "Fraction of valid examples" : "Fracción de ejemplos válidos"} value={fraction} onChange={setFraction} options={labels.map((label,i)=>({value:String(i),label}))}/>
 <Slider label={english ? "Maximum estimated budget" : "Presupuesto estimado máximo"} value={budget} min={100} max={4000} step={100} onChange={setBudget}/></>}
 readouts={<><Readout label={english ? "Best across fractions" : "Mejor entre todas las fracciones"} value={best?best.score.toFixed(3):(english ? 'No data' : 'Sin datos')}/><Readout label={english ? "Measured combination" : "Combinación medida"} value={best?`${best.n} × ${labels[best.j]}`:'—'}/><Readout label={english ? "Estimated examples" : "Ejemplos estimados"} value={best?String(best.cost):'—'}/></>}>
 <Legend items={[{label:(english ? 'measured and within budget' : 'medido y bajo presupuesto'),color:'var(--viz-1)',kind:'dot'},{label:(english ? 'measured, above estimated budget' : 'medido, sobre presupuesto estimado'),color:'var(--ink-2)',kind:'dot'}]}/>
 <svg viewBox="0 0 470 250" role="img" aria-label={english ? "Normalized score versus object or environment count" : "Puntuación normalizada frente al número de objetos o entornos"} style={{width:'100%',height:'auto',display:'block'}}>
 {[0,.25,.5,.75,1].map(v=><g key={v}><line x1="52" x2="438" y1={205-v*165} y2={205-v*165} stroke="var(--viz-grid)"/><text x="46" y={209-v*165} textAnchor="end" fill="var(--ink-2)" fontSize="12">{v.toFixed(2)}</text></g>)}
 {sizes.map((n,i)=>{const value=rows[i][column],x=72+i*70;return <g key={n}><text x={x} y="229" textAnchor="middle" fill="var(--ink)" fontSize="12">{n}</text>{value!==null&&<><circle cx={x} cy={205-value/9*165} r="6" fill={cost(n,fractions[column])<=budget?'var(--viz-1)':'var(--ink-2)'}/><text x={x} y={195-value/9*165} textAnchor="middle" fill="var(--ink)" fontSize="12">{(value/9).toFixed(2)}</text></>}</g>})}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "Horizontal axis: number of objects, environments or pairs. No published results exist for gaps. Estimated cost uses 120 initial demonstrations per group and the fraction; filtering and rounding affect actual cost, so budget is not guaranteed. The maximum is selected on the same tests: it is optimistic and does not determine a universal strategy." : "Eje horizontal: número de objetos, entornos o parejas. No hay resultados publicados para los huecos. El coste estimado usa 120 demostraciones iniciales por grupo y la fracción; el filtrado y redondeo afectan al coste real, de modo que el presupuesto no está garantizado. El máximo se elige sobre las mismas pruebas: es optimista y no determina una estrategia universal."}</p>
 </Widget>;
}
