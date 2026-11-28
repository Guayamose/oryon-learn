import { useMemo, useState } from 'react';
import { Readout, Segmented, Select, Slider, Widget, pct } from '@/widgets/kit';
import visualResults from './visual-results.json';

type Run = { config: string; model: string; revision: string; head_cls_mass: number[]; head_patch_attention: number[][][] };
export type ComparisonData = { original: string; source: string; source_sha256: string; truth_patch_counts: [number,number][]; attention: Run[] };

export default function DinoAttentionComparison({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const samples = visualResults as unknown as ComparisonData[];
  const [sampleIndex, setSampleIndex] = useState('0');
  const data = samples[Number(sampleIndex)];
  const [config, setConfig] = useState(data.attention[0].config), [head, setHead] = useState(1), [target, setTarget] = useState(60);
  const run = data.attention.find(item => item.config === config)!;
  const values = run.head_patch_attention[head-1].flat();
  const result = useMemo(() => {
    const sorted = values.map((value,index) => ({value,index})).sort((a,b) => b.value-a.value || a.index-b.index);
    const total = values.reduce((a,b) => a+b,0), selected = new Set<number>();
    let mass = 0;
    for (const item of sorted) { if (mass >= total*target/100) break; selected.add(item.index); mass += item.value; }
    let intersection = 0, predicted = 0, positive = 0;
    data.truth_patch_counts.forEach(([foreground,valid],i) => {
      positive += foreground;
      if (selected.has(i)) { intersection += foreground; predicted += valid; }
    });
    const union = predicted + positive - intersection;
    return { selected, fraction: total ? mass/total : 0, iou: union ? intersection/union : null };
  }, [run,head,target,data]);
  return <Widget layout="bottom" ariaLabel={en?"DINO and supervised ViT attention":"Atención de DINO y de ViT supervisado"} hint={en?"Choose the image, model, head and attention mass to retain.":"Elige la imagen, el modelo, una cabeza y la masa de atención que quieres conservar."} onReset={() => {setSampleIndex('0');setConfig(samples[0].attention[0].config);setHead(1);setTarget(60);}}
    controls={<><Select label={en?"Validation image":"Imagen de validación"} value={sampleIndex} onChange={value => {setSampleIndex(value);setHead(1);}} options={samples.map((s,i)=>({value:String(i),label:`${en ? "Image" : "Imagen"} ${i+1}, ${en ? "row" : "fila"} ${s.source.split(':').at(-1)}`}))}/><Segmented label={en?"ViT weights":"Pesos del ViT"} value={config} onChange={value => {setConfig(value);setHead(1);}} options={[{value:'dino',label:'DINO ViT-S/16'},{value:'supervisado',label:(en?"Supervised ViT-B/16":"Supervisado ViT-B/16")}]}/><Slider label={en?"Last-block head":"Cabeza del último bloque"} min={1} max={run.head_cls_mass.length} step={1} value={head} onChange={setHead}/><Slider label={en?"Patch-directed mass to retain, percentage":"Masa dirigida a parches que se intenta conservar, porcentaje"} min={5} max={100} step={5} value={target} onChange={setTarget}/></>}
    readouts={<><Readout label={en?"CLS attention to itself":"Atención de CLS a sí mismo"} value={pct(run.head_cls_mass[head-1],2)}/><Readout label={en?"Retained patch mass":"Masa de parches retenida"} value={pct(result.fraction,2)}/><Readout label={en?"Selected patches":"Parches seleccionados"} value={`${result.selected.size} / ${values.length}`}/><Readout label={en?"Animal IoU on this image":"IoU de animal en esta imagen"} value={result.iou === null ? (en?"Undefined":"No definida") : pct(result.iou,2)}/></>}>
    <div style={{position:'relative',width:'100%',maxWidth:448,aspectRatio:'1'}}>
      <img src={data.original} alt={en?"Oxford-IIIT Pet image":"Imagen Oxford-IIIT Pet"} style={{display:'block',width:'100%',height:'100%'}}/>
      <svg viewBox="0 0 14 14" aria-label={en?"Patches selected by attention":"Parches seleccionados por atención"} role="img" style={{position:'absolute',inset:0,width:'100%',height:'100%'}}>
        {values.map((_,i) => result.selected.has(i) ? <rect key={i} x={i%14} y={Math.floor(i/14)} width="1" height="1" fill="var(--viz-1)" opacity="0.55" stroke="var(--surface)" strokeWidth="0.025"/> : null)}
      </svg>
    </div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>CLS attention to the 196 patches is sorted and the shortest prefix reaching the requested mass selected. IoU compares that patch mask against the animal trimap and excludes ambiguous pixels. Sample: {data.source}.</> : <>Se ordena la atención de CLS a los 196 parches y se elige el menor prefijo que alcanza la masa solicitada. La IoU compara esa máscara de parches con el trimap de animal y excluye los píxeles ambiguos. Muestra: {data.source}.</>}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>The head and threshold are exploratory on one image, so IoU is not a performance estimate. Models have different sizes and pretraining; the comparison does not isolate the self-supervised objective. High attention is not a causal explanation either.</> : <>La cabeza y el umbral son exploratorios en una imagen, de modo que la IoU no es una estimación de rendimiento. Los modelos tienen distinto tamaño y preentrenamiento; la comparación no aísla el objetivo autosupervisado. Una atención alta tampoco es una explicación causal.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Photograph {data.source}, original SHA-256 {data.source_sha256}: <a href="https://www.robots.ox.ac.uk/~vgg/data/pets/" target="_blank" rel="noreferrer">Oxford-IIIT Pet</a>, Parkhi, Vedaldi, Zisserman and Jawahar, CC BY-SA 4.0; rights belong to the original owners. Selected model: {run.model}, revision {run.revision}. Fixed weights: <a href="https://huggingface.co/facebook/dino-vits16" target="_blank" rel="noreferrer">DINO ViT-S/16</a> and <a href="https://huggingface.co/google/vit-base-patch16-224" target="_blank" rel="noreferrer">supervised ViT-B/16</a>.</> : <>Fotografía {data.source}, SHA-256 original {data.source_sha256}: <a href="https://www.robots.ox.ac.uk/~vgg/data/pets/" target="_blank" rel="noreferrer">Oxford-IIIT Pet</a>, Parkhi, Vedaldi, Zisserman y Jawahar, CC BY-SA 4.0; los derechos pertenecen a los propietarios originales. Modelo seleccionado: {run.model}, revisión {run.revision}. Pesos fijados: <a href="https://huggingface.co/facebook/dino-vits16" target="_blank" rel="noreferrer">DINO ViT-S/16</a> y <a href="https://huggingface.co/google/vit-base-patch16-224" target="_blank" rel="noreferrer">ViT-B/16 supervisado</a>.</>}</p>
  </Widget>;
}
