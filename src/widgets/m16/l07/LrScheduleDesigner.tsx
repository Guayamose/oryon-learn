import { useMemo, useState } from 'react';
import { LineChart, Readout, Segmented, Select, Widget, num, pct } from '@/widgets/kit';
import experiment from './cifar-short.json';

type Metric = 'lr' | 'valid_loss' | 'valid_top1';
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-7)'];

export default function LrScheduleDesigner({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"constante":"constant","escalones":"step decay","coseno":"cosine","un_ciclo":"one cycle"};
  const [metric,setMetric]=useState<Metric>('lr'),[seed,setSeed]=useState(String(experiment.seeds[0])),[schedule,setSchedule]=useState('todos');
  const curves=useMemo(()=>experiment.schedules.map((name,i)=>{
    const run=experiment.runs.find(item=>item.schedule===name&&item.seed===Number(seed));
    if (!run) throw new Error('Falta la ejecución declarada');
    let points=run.history.map(row=>[row.step,row[metric]] as [number,number]);
    if (metric==='lr'&&name==='escalones') {
      // MultiStepLR aplica gamma tras los hitos; la tasa nueva se usa en el paso siguiente.
      const initial=run.history[0].lr, first=Math.floor(experiment.steps/2), second=Math.floor(3*experiment.steps/4);
      points=[[1,initial],[first,initial],[first+1,initial*.2],[second,initial*.2],[second+1,initial*.04],[experiment.steps,initial*.04]];
    }
    return {name, color:colors[i], points};
  }),[seed,metric]);
  const chosen=experiment.runs.filter(run=>run.seed===Number(seed)&&(schedule==='todos'||run.schedule===schedule));
  return <Widget locale={locale} layout="bottom" hint={tr("Elige un schedule o compara todos; después mira validación para la misma semilla.", "Choose a schedule or compare all of them, then inspect validation for the same seed.")} onReset={()=>{setMetric('lr');setSeed(String(experiment.seeds[0]));setSchedule('todos');}}
    controls={<><Segmented<Metric> label={tr("Magnitud", "Metric")} value={metric} onChange={setMetric} options={[{value:'lr',label:tr("Tasa", "Learning rate")}, {value:'valid_loss',label:tr("Pérdida", "Loss")}, {value:'valid_top1',label:tr("Exactitud", "Accuracy")}]}/><Select label="Schedule" value={schedule} onChange={setSchedule} options={[{value:'todos',label:tr("Comparar todos", "Compare all")},...experiment.schedules.map(value=>({value,label:tr(value, globalsEn[value] ?? value)}))]}/><Select label={tr("Semilla", "Seed")} value={seed} onChange={setSeed} options={experiment.seeds.map(s=>({value:String(s),label:String(s)}))}/></>}
    readouts={<><Readout label={tr("Presupuesto", "Budget")} value={(locale === 'en' ? `${experiment.steps} steps` : `${experiment.steps} pasos`)}/><Readout label={tr("Conjunto de validación", "Validation set")} value={(locale === 'en' ? `${experiment.valid_indices.length} images` : `${experiment.valid_indices.length} imágenes`)}/><Readout label={tr("Lote", "Batch")} value={String(experiment.batch_size)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Mediciones reales de la ejecución corta: misma arquitectura, particiones y semillas por schedule. Las pérdidas y exactitudes son de validación; las tasas registradas son las usadas para cada actualización observada.", "Measured results from the short run: same architecture, splits and seeds per schedule. Losses and accuracies are validation metrics; recorded rates are those used for each observed update.")}</p>
    <LineChart height={280} series={curves.filter(curve=>schedule==='todos'||curve.name===schedule).map(curve=>({...curve,name:tr(curve.name,globalsEn[curve.name] ?? curve.name)}))} x={{label:tr("Paso de entrenamiento", "Training step")}} y={{label:metric==='lr'?tr("Tasa", "Learning rate"):metric==='valid_loss'?tr("Pérdida", "Loss"):tr("Exactitud", "Accuracy"),...(metric==='valid_top1'?{domain:[0,1] as [number,number]}:{})}} />
    <div style={{display:'flex',flexWrap:'wrap',gap:14,fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{chosen.map(run=>{
      const last=run.history[run.history.length-1];
      return <span key={run.schedule}><strong>{tr(run.schedule, globalsEn[run.schedule] ?? run.schedule)}</strong>{tr(": validación final ", ": final validation ")}{pct(last.valid_top1)}{tr(", pérdida ", ", loss ")}{num(last.valid_loss,3)}{tr("; mejor checkpoint paso ", "; best checkpoint at step ")}{run.best_step}</span>;
    })}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Se registran puntos periódicos, unidos por segmentos rectos. La tasa de escalones se reconstruye con los hitos y el factor del programa para mostrar sus cambios bruscos. Un presupuesto corto puede no mostrar la ventaja de una pauta; cambia de semilla y no atribuyas una diferencia causal a todos los modelos o presupuestos. El programa fija `cycle_momentum=False` para comparar las tasas manteniendo el momentum.", "Periodic points are recorded and joined by straight lines. The step schedule is reconstructed from the program's milestones and factor to show abrupt changes. A short budget may not reveal a schedule's advantage; change seeds and do not attribute a causal difference to all models or budgets. The program sets `cycle_momentum=False` to compare learning rates while keeping momentum fixed.")}</p>
  </Widget>;
}
