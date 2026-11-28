import { useState, type PointerEvent } from 'react';
import { Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';
import defaultData from './register-audit.json';

type Example = { source: string; image: string; pre_norm: number[][]; post_norm: number[][];
  cls_to_patches_mean_heads: number[][] | null; outliers: boolean[][] };
type Run = { model: 'sin_registros' | 'con_registros'; examples: Example[] };
export type AuditData = { short: boolean; runs: Run[] };
type MapChoice = 'pre_norm' | 'post_norm' | 'cls_to_patches_mean_heads';

export default function RegisterArtifacts({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const data = defaultData as AuditData;
  const [model, setModel] = useState<Run['model']>('sin_registros');
  const [kind, setKind] = useState<MapChoice>('pre_norm'), [index, setIndex] = useState(0);
  const [row, setRow] = useState(0), [column, setColumn] = useState(0);
  const run = data.runs.find(item => item.model === model) ?? data.runs[0];
  const sample = run.examples[Math.min(index, run.examples.length - 1)], matrix = sample[kind];
  const grid = sample.pre_norm.length, r = Math.min(row, grid - 1), c = Math.min(column, grid - 1);
  const maximum = matrix ? Math.max(...matrix.flat()) : 0;
  const reset = () => { setModel('sin_registros'); setKind('pre_norm'); setIndex(0); setRow(0); setColumn(0); };
  const select = (event: PointerEvent<SVGSVGElement>) => {
    const transform = event.currentTarget.getScreenCTM();
    if (!transform) return;
    const point = event.currentTarget.createSVGPoint();
    point.x = event.clientX; point.y = event.clientY;
    const local = point.matrixTransform(transform.inverse());
    setColumn(Math.max(0, Math.min(grid - 1, Math.floor(local.x))));
    setRow(Math.max(0, Math.min(grid - 1, Math.floor(local.y))));
  };
  return <Widget layout="bottom" ariaLabel={en?"Norms and attention with registers":"Normas y atención con registros"} onReset={reset}
    hint={en?"Choose checkpoint, image and map; inspect a patch value.":"Elige el checkpoint, la imagen y el mapa; consulta el valor de un parche."}
    controls={<><Segmented<Run['model']> label="DINOv2-S/14" value={model} onChange={setModel}
      options={[{ value: 'sin_registros', label: (en?"Without registers":"Sin registros") }, { value: 'con_registros', label: (en?"With registers":"Con registros") }]} />
      <Segmented<MapChoice> label={en?"Map":"Mapa"} value={kind} onChange={setKind} options={[
        { value: 'pre_norm', label: (en?"Norm before LN":"Norma antes de LN") }, { value: 'post_norm', label: (en?"Norm after LN":"Norma después de LN") },
        { value: 'cls_to_patches_mean_heads', label: (en?"CLS attention":"Atención CLS") }]} />
      <Slider label={en?"Zero-based image":"Imagen desde cero"} min={0} max={Math.max(1, run.examples.length - 1)} step={1} value={Math.min(index, run.examples.length - 1)} onChange={setIndex} disabled={run.examples.length === 1} />
      <Slider label={en?"Zero-based row":"Fila desde cero"} min={0} max={grid - 1} step={1} value={r} onChange={setRow} />
      <Slider label={en?"Zero-based column":"Columna desde cero"} min={0} max={grid - 1} step={1} value={c} onChange={setColumn} /></>}
    readouts={<><Readout label={en?"Patch":"Parche"} value={`${r}, ${c}`} />
      <Readout label={en?"Value":"Valor"} value={matrix ? num(matrix[r][c], 4) : (en?"Unavailable":"No disponible")} />
      <Readout label={en?"Outlier before LN":"Atípico antes de LN"} value={sample.outliers[r][c] ? (en?"Yes":"Sí") : 'No'} /></>}>
    <p>{en ? <>Image {sample.source}. A patch is marked as an outlier if its pre-LN norm exceeds twice the image median; this is a rule of this exercise.</> : <>Imagen {sample.source}. Un parche se marca como atípico si su norma antes de LN supera dos veces la mediana de la imagen; es una regla de esta práctica.</>}</p>
    <svg viewBox={`0 0 ${grid} ${grid}`} role="img" aria-label={en?"Image with per-patch map":"Imagen con mapa por parche"} onPointerDown={select}
      style={{ display: 'block', width: '100%', maxWidth: 420, margin: 'auto', cursor: 'crosshair' }}>
      <image href={sample.image} width={grid} height={grid} />
      {matrix && matrix.flat().map((value, i) => <rect key={i} x={i % grid} y={Math.floor(i / grid)} width="1" height="1"
        fill="var(--viz-1)" fillOpacity={maximum > 0 ? .75 * value / maximum : 0} />)}
      <rect x={c} y={r} width="1" height="1" fill="none" stroke="var(--ink)" strokeWidth=".12" />
    </svg>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>Opacity is scaled by each map’s maximum; use numerical values to compare models. CLS attention may be unavailable. These are different checkpoints, not an isolated causal intervention. {data.short ? "Short run." : "Lab run."} Oxford-IIIT Pet images, Parkhi and colleagues, CC BY-SA 4.0.</> : <>La opacidad se escala por el máximo de cada mapa; usa los valores numéricos para comparar modelos. La atención de CLS puede no estar disponible. Son checkpoints distintos, no una intervención causal aislada. {data.short ? 'Ejecución corta.' : 'Ejecución del laboratorio.'} Imágenes Oxford-IIIT Pet, Parkhi y colaboradores, CC BY-SA 4.0.</>}</p>
  </Widget>;
}
