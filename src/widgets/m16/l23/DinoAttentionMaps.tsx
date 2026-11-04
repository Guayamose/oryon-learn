import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, pct } from '@/widgets/kit';

type AttentionRun = { config: string; attention: { head_cls_mass: number[]; head_patch_attention: number[][][] } };
export type DinoFigureData = { short: boolean; steps: number; image: string; runs: AttentionRun[] };

export default function DinoAttentionMaps({ data }: { data: DinoFigureData }) {
  const [configuration, setConfiguration] = useState(data.runs[0].config);
  const [head, setHead] = useState(1), [target, setTarget] = useState(60);
  const run = data.runs.find(item => item.config === configuration)!;
  const values = run.attention.head_patch_attention[head-1].flat();
  const chosen = useMemo(() => {
    const sorted = values.map((value,index) => ({value,index})).sort((a,b) => b.value-a.value || a.index-b.index);
    const total = values.reduce((a,b) => a+b,0), selected = new Set<number>();
    let sum = 0;
    for (const item of sorted) { if (sum >= total*target/100) break; selected.add(item.index); sum += item.value; }
    return { selected, sum, total };
  }, [run,head,target]);
  const options = data.runs.map(item => ({value:item.config,label:({base:'Base',sin_centro:'Sin centro',temperatura_alta:'Temperatura alta'} as Record<string,string>)[item.config] ?? item.config}));
  return <Widget layout="bottom" hint="Compara cabezas y conserva una proporción de la atención dirigida a parches." onReset={() => {setConfiguration(data.runs[0].config);setHead(1);setTarget(60);}}
    controls={<><Segmented label="Entrenamiento" value={configuration} onChange={value => {setConfiguration(value);setHead(1);}} options={options}/><Slider label="Cabeza del último bloque" min={1} max={run.attention.head_cls_mass.length} step={1} value={head} onChange={setHead}/><Slider label="Masa de parches que se intenta conservar, porcentaje" min={5} max={100} step={5} value={target} onChange={setTarget}/></>}
    readouts={<><Readout label="Masa dirigida al token CLS" value={pct(run.attention.head_cls_mass[head-1],2)}/><Readout label="Masa de parches retenida" value={pct(chosen.total ? chosen.sum/chosen.total : 0,2)}/><Readout label="Parches seleccionados" value={`${chosen.selected.size} / ${values.length}`}/></>}>
    <div style={{position:'relative',width:'100%',maxWidth:384,aspectRatio:'1'}}>
      <img src={data.image} alt="Imagen de test de STL-10" style={{display:'block',width:'100%',height:'100%'}}/>
      <svg viewBox="0 0 8 8" aria-label="Parches seleccionados por atención" role="img" style={{position:'absolute',inset:0,width:'100%',height:'100%'}}>
        {values.map((_,i) => chosen.selected.has(i) ? <rect key={i} x={i%8} y={Math.floor(i/8)} width="1" height="1" fill="var(--viz-1)" opacity="0.55" stroke="var(--surface)" strokeWidth="0.025"/> : null)}
      </svg>
    </div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Se ordenan las 64 atenciones de CLS a parches y se selecciona el menor prefijo que alcanza la masa solicitada. La masa de CLS hacia sí mismo se muestra aparte. {data.short ? 'La corrida corta solo verifica el circuito' : 'La corrida corresponde al protocolo del laboratorio'}: {data.steps} pasos por configuración.</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>STL-10 no proporciona una máscara de objeto en este ejemplo, por lo que aquí no se calcula IoU. El mapa es una salida descriptiva de la cabeza, no una explicación causal ni evidencia por sí sola de segmentación emergente.</p>
  </Widget>;
}
