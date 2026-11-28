import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, ScatterPlot, num } from '@/widgets/kit';
import { TOY } from './toyData';

type Row = { scale: number; fid: number; precision: number; recall: number; grid_png: string };
type Result = { schema: string; method: string; rows: Row[] };
type Source = 'toy' | 'file';

function validate(value: unknown, en: boolean): Result {
  if (!value || typeof value !== 'object') throw new Error(en ? 'The file is not a JSON object.' : 'El archivo no es un objeto JSON.');
  const data = value as Result;
  if (data.schema !== 'p07-cfg-sweep-v1' || !['cfg', 'classifier'].includes(data.method) ||
    !Array.isArray(data.rows) || data.rows.length < 1 || data.rows.length > 30) throw new Error(en ? 'Incompatible schema: use the file written by the “Build the viewer file” cell.' : 'Esquema incompatible: usa el archivo que escribe la celda «Construir el archivo del visor».');
  const rows = data.rows.map((r) => {
    if (!r || ![r.scale, r.fid, r.precision, r.recall].every(Number.isFinite) ||
      r.scale < 0 || r.fid < 0 || r.precision < 0 || r.precision > 1 || r.recall < 0 || r.recall > 1 ||
      typeof r.grid_png !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(r.grid_png))
      throw new Error(en ? 'A point or image in the file is invalid.' : 'Un punto o una imagen del archivo no es válido.');
    return r;
  }).sort((a, b) => a.scale - b.scale);
  if (new Set(rows.map((r) => r.scale)).size !== rows.length) throw new Error(en ? 'There are duplicate scales.' : 'Hay escalas duplicadas.');
  return { ...data, rows };
}

const TOY_ROWS = TOY.scales.map((s, i) => ({ scale: s, fid: TOY.fd[i], precision: TOY.precision[i], recall: TOY.recall[i] }));
const BACKGROUND = [
  ...TOY.other.map(([x, y]) => ({ x, y, group: 2 })),
  ...TOY.real.map(([x, y]) => ({ x, y, group: 1 })),
];
const DEFAULT_TOY = TOY.scales.indexOf(1);

function Curves({ rows, selected, fidLabel, en }: { rows: { scale: number; fid: number; precision: number; recall: number }[]; selected: number; fidLabel: string; en: boolean }) {
  const x = { label: en ? 'scale w' : 'escala w', format: (v: number) => num(v, 1) };
  const series = (k: 'fid' | 'precision' | 'recall') => rows.map((r) => [r.scale, r[k]] as [number, number]);
  return <div style={{ display: 'grid', gap: '0.25rem', minWidth: 0 }}>
    <LineChart height={150} marker={selected} endDots={false} x={x} y={{ label: fidLabel, ticks: 3 }}
      series={[{ name: fidLabel, points: series('fid'), color: 'var(--viz-8)' }]} />
    <LineChart height={150} marker={selected} endDots={false} x={x} y={{ label: en ? 'metric' : 'métrica', domain: [0, 1], ticks: 3 }}
      series={[{ name: en ? 'Precision' : 'Precisión', points: series('precision'), color: 'var(--viz-1)' },
        { name: en ? 'Recall' : 'Exhaustividad', points: series('recall'), color: 'var(--viz-2)', dashed: true }]} />
  </div>;
}

export default function GuidanceSweep({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [source, setSource] = useState<Source>('toy');
  const [toyIndex, setToyIndex] = useState(DEFAULT_TOY);
  const [data, setData] = useState<Result | null>(null);
  const [fileIndex, setFileIndex] = useState(0);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');

  const points = useMemo(() => [
    ...BACKGROUND,
    ...TOY.samples[toyIndex].map(([x, y]) => ({ x, y, group: 0 })),
  ], [toyIndex]);

  async function load(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 3_000_000) throw new Error(en ? 'The file exceeds the viewer’s 3 MB limit.' : 'El archivo supera los 3 MB que admite el visor.');
      setData(validate(JSON.parse(await file.text()), en)); setFileIndex(0); setFileName(file.name); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : (en ? 'Could not read the file.' : 'No se pudo leer el archivo.')); }
  }

  const toy = TOY_ROWS[toyIndex];
  const own = data?.rows[fileIndex];
  const reset = () => { setSource('toy'); setToyIndex(DEFAULT_TOY); setData(null); setFileIndex(0); setFileName(''); setError(''); };

  return <Widget onReset={reset}
    hint={en ? (source === 'toy' ? 'The 300 blue samples use the same initial noise at every scale. Increase w from 1: other classes empty first, then the class-0 group closest to them disappears.' : 'Load the JSON written by the “Build the viewer file” cell; the file is read in your browser and is not sent anywhere.') : source === 'toy'
      ? 'Las 300 muestras azules salen del mismo ruido inicial en todas las escalas. Sube w desde 1: primero se vacían las otras clases y luego se pierde el grupo de la clase 0 más cercano a ellas.'
      : 'Carga el JSON que escribe la celda «Construir el archivo del visor»; el archivo se lee en tu navegador y no se envía a ningún sitio.'}
    controls={<>
      <Segmented label={en ? "Data" : "Datos"} value={source} onChange={setSource}
        options={[{ value: 'toy', label: en ? '2D mixture' : 'Mezcla 2D' }, { value: 'file', label: en ? 'Your sweep' : 'Tu barrido' }]} />
      {source === 'toy' && <Slider label={en ? "Scale w" : "Escala w"} value={toyIndex} min={0} max={TOY.scales.length - 1} step={1}
        onChange={setToyIndex} format={(v) => num(TOY.scales[v], 1)} />}
      {source === 'file' && <label style={{ display: 'block', color: 'var(--ink)', minWidth: 0 }}>{en ? 'Sweep file' : 'Archivo del barrido'}
        <input type="file" accept=".json,application/json" style={{ display: 'block', width: '100%', marginTop: '0.4rem', color: 'var(--ink)' }}
          onChange={(e) => { void load(e.target.files?.[0]); e.currentTarget.value = ''; }} /></label>}
      {source === 'file' && data && data.rows.length > 1 && <Slider label={en ? "Measured scale" : "Escala medida"} value={fileIndex} min={0} max={data.rows.length - 1}
        step={1} onChange={setFileIndex} format={(v) => num(data.rows[v].scale, 2)} />}
    </>}
    readouts={source === 'toy'
      ? <><Readout label="w" value={num(toy.scale, 1)} emphasis /><Readout label={en ? "Fréchet distance" : "Distancia de Fréchet"} value={num(toy.fid, 3)} />
        <Readout label={en ? "Precision" : "Precisión"} value={num(toy.precision, 3)} /><Readout label={en ? "Recall" : "Exhaustividad"} value={num(toy.recall, 3)} /></>
      : own ? <><Readout label="w" value={num(own.scale, 2)} emphasis /><Readout label="FID" value={num(own.fid, 2)} />
        <Readout label={en ? "Precision" : "Precisión"} value={num(own.precision, 3)} /><Readout label={en ? "Recall" : "Exhaustividad"} value={num(own.recall, 3)} /></> : undefined}>
    {source === 'toy' ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '1rem', minWidth: 0 }}>
      <div style={{ minWidth: 0 }}>
        <ScatterPlot points={points} r={2.2} height={300} groups={en ? ['Generated (class 0)', 'Class 0 data', 'Other class data'] : ['Generadas (clase 0)', 'Datos de la clase 0', 'Datos de otras clases']}
          x={{ domain: [-4.6, 4.6], label: 'x₁' }} y={{ domain: [-2.2, 4.4], label: 'x₂' }} />
      </div>
      <Curves rows={TOY_ROWS} selected={toy.scale} fidLabel="Fréchet" en={en} />
    </div> : <div style={{ minWidth: 0 }}>
      {error && <p role="alert" style={{ color: 'var(--viz-8)' }}>{error}</p>}
      {!data || !own ? <p style={{ color: 'var(--ink-2)' }}>{en ? 'After running the lab’s CIFAR-10 sweep, load its file here to see the grid of 16 class-0 (airplane) images with the same initial noise at every scale, alongside FID, precision and recall curves.' : 'Cuando ejecutes el barrido de CIFAR-10 del laboratorio, carga aquí su archivo para ver la cuadrícula de 16 imágenes de la clase 0 (avión) con el mismo ruido inicial en cada escala, junto a sus curvas de FID, precisión y exhaustividad.'}</p> :
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '1rem', minWidth: 0 }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>{fileName}: {en ? (data.method === 'cfg' ? 'classifier-free guidance' : 'classifier guidance') : (data.method === 'cfg' ? 'guía sin clasificador' : 'guía por clasificador')}, w = {num(own.scale, 2)}</p>
            <img src={own.grid_png} alt={(en ? 'Grid of 16 generated class-0 images at scale ' : 'Cuadrícula de 16 imágenes generadas de la clase 0 con escala ') + num(own.scale, 2)}
              style={{ width: '100%', maxWidth: 256, imageRendering: 'pixelated' }} />
          </div>
          <Curves rows={data.rows} selected={own.scale} fidLabel="FID" en={en} />
        </div>}
    </div>}
  </Widget>;
}
