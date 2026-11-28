import { useMemo, useState, type PointerEvent } from 'react';
import { Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';
import defaultData from './pet-results.json';

type Run = { model: 'sin_registros' | 'con_registros'; example_pair: {
  grid: number; items: { source: string; image: string }[]; normalized_features: number[][][][]
} };
export type PetData = { short: boolean; runs: Run[] };
const dot = (a: number[], b: number[]) => Math.max(-1, Math.min(1, a.reduce((sum, v, i) => sum + v * b[i], 0)));

export default function DenseCorrespondence({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const data = defaultData as PetData;
  const [model, setModel] = useState<Run['model']>('sin_registros');
  const [row, setRow] = useState(4), [column, setColumn] = useState(3), [direction, setDirection] = useState<'01' | '10'>('01');
  const run = data.runs.find(item => item.model === model) ?? data.runs[0];
  const pair = run.example_pair, size = pair.grid;
  const safeRow = Math.min(row, size - 1), safeColumn = Math.min(column, size - 1);
  const a = direction === '01' ? 0 : 1, b = 1 - a;
  const values = useMemo(() => {
    const query = pair.normalized_features[a][safeRow][safeColumn];
    return pair.normalized_features[b].flat().map(vector => dot(query, vector));
  }, [pair, a, b, safeRow, safeColumn]);
  const best = values.reduce((winner, value, i) => value > values[winner] ? i : winner, 0);
  const reset = () => { setModel('sin_registros'); setRow(4); setColumn(3); setDirection('01'); };
  const select = (event: PointerEvent<SVGSVGElement>) => {
    const transform = event.currentTarget.getScreenCTM();
    if (!transform) return;
    const point = event.currentTarget.createSVGPoint();
    point.x = event.clientX; point.y = event.clientY;
    const local = point.matrixTransform(transform.inverse());
    setColumn(Math.max(0, Math.min(size - 1, Math.floor(local.x))));
    setRow(Math.max(0, Math.min(size - 1, Math.floor(local.y))));
  };
  return <Widget layout="bottom" ariaLabel={en?"Patch correspondence":"Correspondencia entre parches"} onReset={reset}
    hint={en?"Choose the source patch and inspect the full similarity map and its maximum.":"Elige el parche de origen y observa el mapa completo de similitudes y su máximo."}
    controls={<><Segmented<Run['model']> label="DINOv2-S/14" value={model} onChange={setModel}
      options={[{ value: 'sin_registros', label: (en?"Without registers":"Sin registros") }, { value: 'con_registros', label: (en?"With registers":"Con registros") }]} />
      <Segmented<'01' | '10'> label={en?"Direction":"Dirección"} value={direction} onChange={setDirection}
        options={[{ value: '01', label: (en?"Image 1 to 2":"Imagen 1 a 2") }, { value: '10', label: (en?"Image 2 to 1":"Imagen 2 a 1") }]} />
      <Slider label={en?"Zero-based source row":"Fila de origen desde cero"} min={0} max={size - 1} step={1} value={safeRow} onChange={setRow} />
      <Slider label={en?"Zero-based source column":"Columna de origen desde cero"} min={0} max={size - 1} step={1} value={safeColumn} onChange={setColumn} /></>}
    readouts={<><Readout label={en?"Source":"Origen"} value={`${safeRow}, ${safeColumn}`} />
      <Readout label={en?"Maximum in target":"Máximo en destino"} value={`${Math.floor(best / size)}, ${best % size}`} />
      <Readout label={en?"Maximum cosine":"Coseno máximo"} value={num(values[best], 4)} /></>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
      {[a, b].map((index, panel) => <div key={index}>
        <p>{panel === 0 ? (en?"Source":"Origen") : (en?"Target":"Destino")}: {pair.items[index].source}</p>
        <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={panel === 0 ? (en?"Source image with selected patch":"Imagen de origen con parche elegido") : (en?"Target image similarity map":"Mapa de similitud de la imagen de destino")}
          onPointerDown={panel === 0 ? select : undefined} style={{ display: 'block', width: '100%', cursor: panel === 0 ? 'crosshair' : 'default' }}>
          <image href={pair.items[index].image} width={size} height={size} />
          {panel === 1 && values.map((value, i) => <rect key={i} x={i % size} y={Math.floor(i / size)} width="1" height="1"
            fill="var(--viz-1)" fillOpacity={(value + 1) * .35} />)}
          <rect x={panel === 0 ? safeColumn : best % size} y={panel === 0 ? safeRow : Math.floor(best / size)}
            width="1" height="1" fill="none" stroke="var(--ink)" strokeWidth="0.12" />
        </svg>
      </div>)}
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>Dot product of L2-normalized vectors; the map uses increasing opacity for cosines from −1 to 1. The maximum always selects a patch, even without a valid correspondence. {data.short ? "Data from a short run." : "Lab data."} Oxford-IIIT Pet images, Parkhi and colleagues, CC BY-SA 4.0.</> : <>Producto escalar de vectores L2 normalizados; el mapa usa opacidad creciente para cosenos de −1 a 1. El máximo siempre elige un parche, aunque no exista correspondencia válida. {data.short ? 'Datos de una ejecución corta.' : 'Datos del laboratorio.'} Imágenes Oxford-IIIT Pet, Parkhi y colaboradores, CC BY-SA 4.0.</>}</p>
  </Widget>;
}
