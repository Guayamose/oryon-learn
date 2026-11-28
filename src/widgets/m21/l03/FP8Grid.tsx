import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Plot, Segment, Legend, Button, pct, useNarrow } from '@/widgets/kit';
import activation from './activation.json';
import { grid, qdq, type Format } from './lib';

/** Rejilla FP8 sobre una activación real de un GPT pequeño inicializado. */
export default function FP8Grid({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [format,setFormat] = useState<Format>('e4m3');
  const [logScale,setLogScale] = useState(-2.7);
  const narrow = useNarrow();
  const values = useMemo(() => grid(format),[format]);
  const scale = 10**logScale;
  const maximum = values[values.length-1];
  const stats = useMemo(() => {
    let mse=0, zero=0, clipped=0;
    for (const x of activation) {
      const q = qdq(x,scale,values);
      mse += (q-x)**2;
      if (q === 0 && x !== 0) zero++;
      if (Math.abs(x) > scale*maximum) clipped++;
    }
    return {mse:mse/activation.length,zero,clipped};
  },[scale,values,maximum]);
  // Calculado una vez sobre activation.json por la búsqueda documentada en la lección.
  const best: Record<Format,number> = {e4m3:-2.65,e5m2:-1.25};
  const bins = useMemo(() => {
    const out = Array(60).fill(0);
    for (const x of activation) {
      const t = Math.log10(Math.abs(x));
      const i = Math.floor((t+10)*4);
      if (i >= 0 && i < out.length) out[i]++;
    }
    const high = Math.max(...out);
    return out.map((count,i) => ({x:-10+(i+0.5)/4,y:high ? 0.65*count/high : 0}));
  },[]);
  return <Widget hint={en ? "Adjust the dequantization scale and compare clipping, zeros and error." : "Mueve la escala de desescalado; compara saturación, ceros y error."} onReset={() => {setFormat('e4m3');setLogScale(-2.7);}}
    controls={<><Segmented label={en ? "Format" : "Formato"} value={format} onChange={setFormat} options={[{value:'e4m3',label:'E4M3'},{value:'e5m2',label:'E5M2'}]} /><Slider label={en ? "log10 of the scale" : "log10 de la escala"} min={-5} max={-1} step={0.025} value={logScale} onChange={setLogScale} /><Button onClick={() => setLogScale(best[format])}>{en ? 'Best scale on the grid' : 'Mejor escala de la rejilla'}</Button></>}
    readouts={<><Readout label={en ? "Dequantization scale" : "Escala de desescalado"} value={scale.toExponential(3)} /><Readout label={en ? "Mean squared error" : "Error cuadrático medio"} value={stats.mse.toExponential(3)} emphasis /><Readout label={en ? "Clipped" : "Saturados"} value={pct(stats.clipped/activation.length)} /><Readout label={en ? "Nonzero values rounded to zero" : "No nulos llevados a cero"} value={pct(stats.zero/activation.length)} /></>}>
    <Legend items={[{label:en ? "Magnitude histogram" : "Histograma de magnitudes",color:'var(--viz-1)',kind:'line'},{label:en ? "Scaled representable values" : "Valores representables escalados",color:'var(--viz-2)',kind:'line'}]} />
    <Plot x={[-10,5]} y={[0,1]} equal={false} height={260} axes={false} ariaLabel={en ? "Activation histogram and scaled FP8 grid" : "Histograma de activación y rejilla FP8 escalada"}>
      {bins.map((b,i) => b.y > 0 ? <Segment key={i} from={[b.x,0]} to={[b.x,b.y]} color="var(--viz-1)" width={5} /> : null)}
      {values.slice(1).map((v,i) => {const x=Math.log10(v*scale); return <Segment key={i} from={[x,0.8]} to={[x,0.94]} color="var(--viz-2)" width={1} />;})}
    </Plot>
    <div style={{display:'flex',justifyContent:'space-between',color:'var(--ink-2)',fontSize:'var(--text-xs)',padding:'0 0.4rem'}}>{(narrow ? [-10,-5,0,5] : [-10,-7,-4,-1,2,5]).map(x => <span key={x}>{x}</span>)}</div>
    <div style={{textAlign:'center',color:'var(--ink-2)',fontSize:'var(--text-xs)',marginBottom:'0.6rem'}}>{en ? 'log10 of magnitude' : 'log10 de la magnitud'}</div>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? "Bars show relative frequencies normalized by the highest count across 60 bins. The marks above them are positive FP8 values multiplied by the scale. The logarithmic axis omits zero. The search uses a finite grid with steps of 0.025 in log10 of the scale." : "Las barras son frecuencias relativas normalizadas al máximo de los 60 intervalos; las marcas superiores son valores FP8 positivos por la escala. El cero no aparece en el eje logarítmico. Búsqueda finita en pasos de 0.025 para log10 de la escala."}</div>
  </Widget>;
}
