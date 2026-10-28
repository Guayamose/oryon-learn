import { useState, type ChangeEvent } from 'react';
import { Widget, Segmented, Readout, num, r2 } from '@/widgets/kit';
import { observed } from './observed';

type Row = { n:number; values:number[]; mean:number; sd:number };
const sizes = ['2000','10000','50000'] as const;
type Size = typeof sizes[number];
type View = 'global' | 'detail';

export default function SampleSize() {
  const [rows,setRows] = useState<Row[] | null>(observed);
  const [selected,setSelected] = useState<Size>('2000');
  const [view,setView] = useState<View>('global');
  const [error,setError] = useState('');
  const [fileName,setFileName] = useState('medición de la lección');
  async function load(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size>200000) throw Error('El archivo es demasiado grande.');
      const result=JSON.parse(await file.text());
      if (result.protocol!=='cifar10-train-bootstrap-clean-fid-0.1.35' || !Array.isArray(result.rows))
        throw Error('No corresponde al protocolo de esta lección.');
      const parsed=sizes.map(size=>{
        const row=result.rows.find((r:Row)=>r.n===Number(size));
        if (!row || !Array.isArray(row.values) || row.values.length!==5 ||
            row.values.some((v:unknown)=>typeof v!=='number'||!Number.isFinite(v)||v<0))
          throw Error('Faltan los cinco valores finitos de cada tamaño.');
        const values=row.values as number[];
        const mean=values.reduce((a,b)=>a+b,0)/values.length;
        const sd=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/(values.length-1));
        return {n:Number(size),values,mean,sd};
      });
      setRows(parsed);setFileName(file.name);setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Archivo inválido.');
    }
    event.target.value='';
  }
  const row=rows?.find(r=>r.n===Number(selected));
  const ymax=rows ? Math.max(...rows.flatMap(r=>r.values))*1.1 || 1 : 1;
  const x=(i:number)=>90+i*150;
  const y=(v:number)=>300-250*Math.log1p(v)/Math.log1p(ymax);
  const low=row ? Math.min(...row.values) : 0;
  const high=row ? Math.max(...row.values) : 0;
  const margin=row ? Math.max((high-low)*.2,Math.abs(row.mean)*.001,1e-6) : 1;
  const detailMin=Math.max(0,low-margin), detailMax=high+margin;
  const detailY=(v:number)=>300-250*(v-detailMin)/(detailMax-detailMin);
  return <Widget hint="Compara las cinco repeticiones y carga tu propia tabla del laboratorio si quieres repetir el estudio."
    onReset={()=>{setRows(observed);setSelected('2000');setView('global');setError('');setFileName('medición de la lección');}}
    controls={<>
      <label style={{display:'grid',gap:'var(--space-2)',fontSize:'var(--text-sm)'}}>
        Archivo fid_results.json del laboratorio
        <input type="file" accept=".json,application/json" onChange={load} />
      </label>
      <Segmented label="Tamaño por remuestra" value={selected} onChange={setSelected} options={[
        {value:'2000',label:'2.000'}, {value:'10000',label:'10.000'}, {value:'50000',label:'50.000'}]} />
      <Segmented label="Vista" value={view} onChange={setView} options={[
        {value:'global',label:'Global'}, {value:'detail',label:'Detalle'}]} />
    </>}
    readouts={<>
      <Readout label="Media FID" value={row ? num(row.mean,3) : 'Sin datos'} emphasis />
      <Readout label="Desviación muestral" value={row ? num(row.sd,3) : 'Sin datos'} />
    </>}>
    {error && <p role="alert" style={{color:'var(--viz-5)'}}>{error}</p>}
    {!rows ? <p style={{padding:'var(--space-4)',color:'var(--ink-2)'}}>Ejecuta el laboratorio local y carga su archivo JSON. La lectura ocurre en este navegador.</p> : view === 'global' ?
      <svg viewBox="0 0 480 350" role="img" aria-label="Cinco mediciones de FID para cada tamaño de muestra" style={{width:'100%',maxHeight:350}}>
        <line x1="60" x2="440" y1="300" y2="300" stroke="var(--axis)" />
        <line x1="60" x2="60" y1="38" y2="300" stroke="var(--axis)" />
        <text x="8" y="48" fill="var(--ink-2)" fontSize="12">{num(ymax,2)}</text>
        <text x="8" y="177" fill="var(--ink-2)" fontSize="12">{num(Math.expm1(Math.log1p(ymax)/2),2)}</text>
        <text x="37" y="304" fill="var(--ink-2)" fontSize="12">0</text>
        {rows.map((r,i)=><g key={r.n}>
          {r.values.map((value,j)=><circle key={j} cx={r2(x(i)+(j-2)*7)} cy={r2(y(value))} r="4"
            fill={String(r.n)===selected?'var(--viz-5)':'var(--viz-1)'} opacity=".8" />)}
          <line x1={x(i)-21} x2={x(i)+21} y1={r2(y(r.mean))} y2={r2(y(r.mean))}
            stroke="var(--ink)" strokeWidth="3" />
          <text x={x(i)} y="326" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{r.n.toLocaleString('es-ES')}</text>
        </g>)}
        <text x="250" y="346" textAnchor="middle" fill="var(--ink-2)" fontSize="12">Imágenes por remuestra</text>
      </svg> : row && <svg viewBox="0 0 480 350" role="img" aria-label="Detalle de las cinco repeticiones para el tamaño seleccionado" style={{width:'100%',maxHeight:350}}>
        <line x1="75" x2="440" y1="300" y2="300" stroke="var(--axis)" />
        <line x1="75" x2="75" y1="50" y2="300" stroke="var(--axis)" />
        <text x="8" y="54" fill="var(--ink-2)" fontSize="12">{num(detailMax,4)}</text>
        <text x="8" y="304" fill="var(--ink-2)" fontSize="12">{num(detailMin,4)}</text>
        <line x1="75" x2="440" y1={r2(detailY(row.mean))} y2={r2(detailY(row.mean))} stroke="var(--ink)" strokeWidth="2" />
        {row.values.map((value,i)=><g key={i}>
          <circle cx={115+i*70} cy={r2(detailY(value))} r="5" fill="var(--viz-5)" />
          <text x={115+i*70} y="325" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{i+1}</text>
        </g>)}
        <text x="250" y="346" textAnchor="middle" fill="var(--ink-2)" fontSize="12">Repetición</text>
      </svg>}
    {rows && <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Datos: {fileName}. Cada punto es una repetición; la línea indica la media. {view === 'global' ? 'Eje vertical: escala log(1 + FID).' : 'Detalle: eje FID lineal ampliado para el tamaño elegido; no comienza necesariamente en cero.'} Las remuestras comparten la población empírica.</p>}
  </Widget>;
}
