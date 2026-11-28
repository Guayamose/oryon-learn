import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import activation from './activation.json';
import { grid, qdq } from './lib';

const sample = activation.slice(0,256);
const values = grid('e4m3');
const maxMagnitude = Math.max(...sample.map(Math.abs));
/** Modelo reproducible de pico y escalado diferido sobre una activación capturada. */
export default function DelayedScaling({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [history,setHistory] = useState(4);
  const [spike,setSpike] = useState(10);
  const result = useMemo(() => {
    const magnitudes = Array.from({length:20},(_,i) => maxMagnitude*(i === 8 ? spike : 1));
    const delayedThreshold = magnitudes.map((_,i) => i === 0 ? maxMagnitude : Math.max(...magnitudes.slice(Math.max(0,i-history),i)));
    let clipped = 0;
    function sqnr(i: number, threshold: number) {
      const multiplier = i === 8 ? spike : 1;
      const scale = threshold/448;
      let signal=0, error=0;
      for (const x of sample) {
        const y=x*multiplier, q=qdq(y,scale,values);
        signal += y*y; error += (y-q)**2;
      }
      return 10*Math.log10(signal/error);
    }
    const current: [number,number][] = [], delayed: [number,number][] = [];
    for (let i=0;i<20;i++) {
      current.push([i,sqnr(i,magnitudes[i])]);
      delayed.push([i,sqnr(i,delayedThreshold[i])]);
      const multiplier = i === 8 ? spike : 1;
      clipped += sample.filter(x => Math.abs(x*multiplier)>delayedThreshold[i]).length;
    }
    return {magnitudes,delayedThreshold,current,delayed,clipped};
  },[history,spike]);
  return <Widget layout="bottom" hint={en ? "Increase the spike or the history length and compare clipping with the resolution afterward." : "Aumenta el pico o el historial y compara la saturación con la resolución posterior."} onReset={() => {setHistory(4);setSpike(10);}}
    controls={<><Slider label={en ? "History length" : "Longitud del historial"} value={history} min={1} max={10} step={1} onChange={setHistory} /><Slider label={en ? "Spike multiplier" : "Multiplicador del pico"} value={spike} min={2} max={20} step={1} onChange={setSpike} /></>}
    readouts={<><Readout label={en ? "Values clipped with delayed scaling over 20 steps" : "Saturaciones diferidas en 20 pasos"} value={String(result.clipped)} emphasis /><Readout label={en ? "Spike step" : "Paso del pico"} value="8" /><Readout label={en ? "Delayed-scale SQNR at the spike" : "SQNR diferida en el pico"} value={`${num(result.delayed[8][1],1)} dB`} /></>}>
    <LineChart series={[{name:en ? "Current amax" : "amax actual",points:result.magnitudes.map((y,i) => [i,y] as [number,number]),color:'var(--viz-1)'},{name:en ? "Delayed threshold" : "umbral diferido",points:result.delayedThreshold.map((y,i) => [i,y] as [number,number]),color:'var(--viz-2)',dashed:true}]} x={{label:en ? "Step" : "Paso",domain:[0,19]}} y={{label:en ? "Magnitude" : "Magnitud"}} height={200} />
    <LineChart series={[{name:en ? "Current scale" : "Escala actual",points:result.current,color:'var(--viz-1)'},{name:en ? "Delayed scale" : "Escala diferida",points:result.delayed,color:'var(--viz-2)',dashed:true}]} x={{label:en ? "Step" : "Paso",domain:[0,19]}} y={{label:'SQNR (dB)'}} height={200} />
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? "Each step reuses the same sample of 256 values and applies the spike multiplier only at step 8. The history takes the maximum over previous steps. The current scale uses that step's own maximum." : "Cada paso reutiliza la misma muestra de 256 valores, multiplicada por el pico solo en el paso 8. El historial toma el máximo de los pasos anteriores; la escala actual usa el máximo del propio paso."}</div>
  </Widget>;
}
