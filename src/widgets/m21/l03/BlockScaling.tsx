import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, r2 } from '@/widgets/kit';
import activation from './activation.json';
import { grid, qdq } from './lib';

type Mode = 'tensor' | 'fila' | 'tile' | 'mx';
const fp = grid('e4m3');
const ROWS=8, COLS=256;
/** Escala global, por fila, tesela y bloque de 32 con factor potencia de dos. */
export default function BlockScaling({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode,setMode] = useState<Mode>('tensor');
  const [outlier,setOutlier] = useState(30);
  const result = useMemo(() => {
    const data = activation.slice(0,ROWS*COLS).map((x,i) => i%COLS === 5 ? x*outlier : x);
    const groups = mode === 'tensor' ? [data.map((_,i) => i)] : Array.from({length:ROWS},(_,r) => {
      const width = mode === 'fila' ? COLS : mode === 'tile' ? 128 : 32;
      return Array.from({length:COLS/width},(_,g) => Array.from({length:width},(_,j) => r*COLS+g*width+j));
    }).flat();
    const approx = Array(data.length).fill(0);
    for (const indices of groups) {
      const amax = Math.max(...indices.map(i => Math.abs(data[i])));
      let scale = amax === 0 ? 1 : amax/448;
      if (mode === 'mx') scale = 2**Math.ceil(Math.log2(scale));
      for (const i of indices) approx[i]=qdq(data[i],scale,fp);
    }
    const err = data.map((x,i) => Math.abs(x-approx[i]));
    const rms = Math.sqrt(err.reduce((s,x) => s+x*x,0)/err.length);
    const amax = Math.max(...data.map(Math.abs));
    const scalesBytes = groups.length*(mode === 'mx' ? 1 : 4);
    return {data,err,rms,amax,scalesBytes};
  },[mode,outlier]);
  const map = (data: number[], denom: number) => Array.from({length:ROWS*64},(_,i) => {
    const row = Math.floor(i/64), col = i%64;
    let avg=0;
    for (let j=0;j<4;j++) avg += Math.abs(data[row*COLS+col*4+j])/4;
    return <rect key={i} x={r2(col*8)} y={r2(row*9)} width={8} height={9}
      fill="var(--viz-1)" fillOpacity={Math.sqrt(Math.min(1,avg/denom))} />;
  });
  return <Widget layout="bottom" hint={en ? "Change the scale granularity and amplify the outlier column." : "Cambia la granularidad y aumenta la columna atípica."} onReset={() => {setMode('tensor');setOutlier(30);}}
    controls={<><Segmented label={en ? "Scale" : "Escala"} value={mode} onChange={setMode} options={[{value:'tensor',label:'Tensor'},{value:'fila',label:en ? "Row" : "Fila"},{value:'tile',label:'1 × 128'},{value:'mx',label:'MX 32'}]} /><Slider label={en ? "Column 6 multiplier" : "Multiplicador de la columna 6"} min={1} max={100} step={1} value={outlier} onChange={setOutlier} /></>}
    readouts={<><Readout label={en ? "RMS error" : "Error RMS"} value={result.rms.toExponential(3)} emphasis /><Readout label={en ? "Bytes for scales" : "Bytes de escalas"} value={String(result.scalesBytes)} /><Readout label={en ? "FP8 data" : "Datos FP8"} value="2048 bytes" /></>}>
    <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Mean magnitude across four columns. Full opacity corresponds to one quarter of the tensor maximum (" : "Magnitud media por cuatro columnas; opacidad 1 corresponde a una cuarta parte del máximo del tensor ("}{num(result.amax,2)}{en ? "). Intensity uses a square root." : "). Se aplica raíz cuadrada a la intensidad."}</div>
    <svg viewBox="0 0 512 72" role="img" aria-label={en ? "Matrix magnitude heatmap" : "Mapa de magnitud de la matriz"} style={{display:'block',width:'100%',background:'var(--surface-sunken)',margin:'0.35rem 0 0.8rem'}}>{map(result.data,result.amax/4 || 1)}</svg>
    <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "For mean absolute error, full opacity corresponds to 0.5% of the input maximum. The display uses the same square root and clips larger intensities." : "Error absoluto medio: opacidad 1 corresponde al 0.5 % del máximo de entrada; se usa la misma raíz y se recortan intensidades mayores."}</div>
    <svg viewBox="0 0 512 72" role="img" aria-label={en ? "Quantization error heatmap" : "Mapa del error de cuantización"} style={{display:'block',width:'100%',background:'var(--surface-sunken)',margin:'0.35rem 0'}}>{map(result.err,0.005*result.amax || 1)}</svg>
  </Widget>;
}
