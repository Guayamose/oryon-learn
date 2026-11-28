import { useState } from 'react';
import { Segmented, Widget } from '@/widgets/kit';
import defaultData from './pet-results.json';

type Example = { source: string; image: string };
type Run = { model: 'sin_registros' | 'con_registros'; example_pair: { items: Example[]; grid: number; pca_png: string[] } };
export type PetData = { short: boolean; resolution: number; dataset: string; revision: string; runs: Run[] };

function validData(value: unknown): value is PetData {
  if (!value || typeof value !== 'object') return false;
  const data = value as PetData;
  return Array.isArray(data.runs) && ['sin_registros', 'con_registros'].every(model => {
    const pair = data.runs.find(run => run.model === model)?.example_pair;
    return !!pair && Number.isInteger(pair.grid) && pair.grid > 0 && pair.grid <= 100 &&
      Array.isArray(pair.items) && pair.items.length === 2 && pair.items.every(item =>
        typeof item.source === 'string' && typeof item.image === 'string' && item.image.startsWith('data:image/png;base64,')) &&
      Array.isArray(pair.pca_png) && pair.pca_png.length === 2 && pair.pca_png.every(image =>
        typeof image === 'string' && image.startsWith('data:image/png;base64,'));
  });
}

export default function PatchPca({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [data, setData] = useState<PetData>(defaultData as PetData);
  const [custom, setCustom] = useState(false), [message, setMessage] = useState('');
  const [model, setModel] = useState<Run['model']>('sin_registros');
  const run = data.runs.find(item => item.model === model) ?? data.runs[0];
  const pair = run.example_pair;
  async function loadFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 64 * 1024 * 1024) throw new Error((en?"File exceeds 64 MiB.":"El archivo supera 64 MiB."));
      const parsed: unknown = JSON.parse(await file.text());
      if (!validData(parsed)) throw new Error((en?"File does not contain both expected PCA exports.":"El archivo no contiene las dos exportaciones PCA esperadas."));
      setData(parsed); setCustom(true); setMessage((en?"Export loaded in this browser.":"Exportación cargada en este navegador."));
    } catch (error) { setMessage(error instanceof Error ? error.message : (en?"Could not read the file.":"No se pudo leer el archivo.")); }
  }
  return <Widget layout="bottom" ariaLabel={en?"Joint PCA of visual patches":"PCA conjunta de parches visuales"} onReset={() => { setModel('sin_registros'); setData(defaultData as PetData); setCustom(false); setMessage(''); }}
    hint={en?"Compare both images using one PCA basis and change the checkpoint.":"Compara las dos imágenes con una única base PCA y cambia el checkpoint."}
    controls={<Segmented<Run['model']> label="DINOv2-S/14" value={model} onChange={setModel}
      options={[{ value: 'sin_registros', label: (en?"Without registers":"Sin registros") }, { value: 'con_registros', label: (en?"With registers":"Con registros") }]} />}>
    <p>{en?"Both images share a PCA and color scale within this model. Component signs and colors are arbitrary; they are not segmentation labels.":"Las dos imágenes comparten una PCA y una escala de color dentro de este modelo. Los signos de los componentes y los colores son arbitrarios; no son etiquetas de segmentación."}</p>
    <label>{en ? "Explore your images: load the results.json file from the local cell " : "Explora tus imágenes: carga el archivo results.json de la celda local "}<input type="file" accept=".json,application/json" onChange={event => void loadFile(event.currentTarget.files?.[0])} /></label>
    {message && <p role="status">{message}</p>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
      {pair.items.map((item, index) => <div key={item.source}>
        <p>{en ? "Image " : "Imagen "}{index + 1}: {item.source}</p>
        <img src={item.image} alt={en ? `Image ${index + 1} from the export` : `Imagen ${index + 1} de la exportación`} style={{ display: 'block', width: '100%' }} />
        <img src={pair.pca_png[index]} alt={en ? `Three principal components of image ${index + 1} patches` : `Tres componentes principales de los parches de la imagen ${index + 1}`}
          style={{ display: 'block', width: '100%', marginTop: 8, imageRendering: 'pixelated' }} />
      </div>)}
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>PCA calculated jointly over the {pair.grid} × {pair.grid} patches of the two images with the selected checkpoint. Each model computes its own basis, so colors are not comparable across models. {data.short ? "Short test export." : "Lab export."} {!custom && "Oxford-IIIT Pet images, Parkhi and colleagues, CC BY-SA 4.0."}</> : <>PCA calculada conjuntamente sobre los parches {pair.grid} × {pair.grid} de las dos imágenes, con el checkpoint seleccionado. Cada modelo calcula su propia base, así que los colores no se comparan entre modelos. {data.short ? 'Exportación de prueba corta.' : 'Exportación del laboratorio.'} {!custom && 'Imágenes Oxford-IIIT Pet, Parkhi y colaboradores, CC BY-SA 4.0.'}</>}</p>
  </Widget>;
}
