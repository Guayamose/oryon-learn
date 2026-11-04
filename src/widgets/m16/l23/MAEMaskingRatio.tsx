import { useState } from 'react';
import { Readout, Slider, Widget, num, pct } from '@/widgets/kit';

type Reconstruction = { ratio: number; hidden_patches: number; total_patches: number; normalized_mse: number; image: string };
export type MAEFigureData = { short: boolean; steps: number; reconstructions: Reconstruction[] };

export default function MAEMaskingRatio({ data }: { data: MAEFigureData }) {
  const initial = Math.max(0, data.reconstructions.findIndex(item => item.ratio === .75));
  const [index, setIndex] = useState(initial);
  const item = data.reconstructions[index];
  return <Widget layout="bottom" hint="Compara varias máscaras aplicadas a la misma imagen y al mismo modelo." onReset={() => setIndex(initial)}
    controls={<Slider label="Configuración de máscara" min={1} max={data.reconstructions.length} step={1} value={index+1} onChange={value => setIndex(value-1)}/>}
    readouts={<><Readout label="Proporción solicitada" value={pct(item.ratio, 0)}/><Readout label="Parches ocultos" value={`${item.hidden_patches} / ${item.total_patches}`}/><Readout label="Proporción efectiva" value={pct(item.hidden_patches/item.total_patches, 2)}/><Readout label="Error cuadrático normalizado en ocultos" value={num(item.normalized_mse, 4)}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3, 1fr)',gap:'0.5rem',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><span>Original</span><span>Entrada visible</span><span>Predicción y visibles</span></div>
    <img src={item.image} alt="Imagen original, parches visibles y reconstrucción de los parches ocultos" style={{display:'block',width:'100%',maxWidth:576,height:'auto',imageRendering:'pixelated'}}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{data.short ? 'Comprobación corta' : 'Entrenamiento completo'}: {data.steps} pasos de preentrenamiento. Las cinco máscaras parten de la misma permutación y cambian el número de parches visibles; el modelo se entrenó con el 75 % solicitado.</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>La pérdida compara únicamente parches ocultos normalizados. Para mostrar RGB se usan la media y la desviación verdaderas de cada parche oculto: esta visualización contiene información de referencia y no es una reconstrucción autónoma. La proporción efectiva puede diferir de la solicitada porque el número de parches es entero.</p>
  </Widget>;
}
