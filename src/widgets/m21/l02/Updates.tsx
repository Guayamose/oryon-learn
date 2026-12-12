import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Readout, LineChart, num, rng } from '@/widgets/kit';

const buffer = new ArrayBuffer(4);
const floats = new Float32Array(buffer);
const bits = new Uint32Array(buffer);
function bf16(x: number, random?: number) {
  floats[0] = x;
  const b = bits[0];
  const add = random === undefined ? 0x7fff + ((b >>> 16) & 1) : Math.floor(random*65536);
  bits[0] = ((b + add) & 0xffff0000) >>> 0;
  return floats[0];
}

/** Repite una actualización escalar y compara tres formas explícitas de redondear. */
export default function Updates({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [step,setStep] = useState(0.0001);
  const [view,setView] = useState('all');
  const paths = useMemo(() => {
    const random = rng(17);
    let near=1, stochastic=1, kahan=1, carry=0;
    const result: [number,number][][] = [[[0,1]],[[0,1]],[[0,1]],[[0,1]]];
    const delta = Math.fround(-step);
    for (let i=1;i<=1000;i++) {
      near=bf16(Math.fround(near+delta));
      stochastic=bf16(Math.fround(stochastic+delta),random.uniform());
      const y=Math.fround(delta-carry);
      const next=bf16(Math.fround(kahan+y));
      carry=Math.fround(Math.fround(next-kahan)-y);
      kahan=next;
      if (i%10===0) {
        result[0].push([i,1+i*delta]); result[1].push([i,near]);
        result[2].push([i,stochastic]); result[3].push([i,kahan]);
      }
    }
    return result;
  },[step]);
  const series = [
    {name:en ? "Reference without per-step rounding" : "Referencia sin redondear cada paso",points:paths[0],color:'var(--ink-2)'},
    {name:en ? "Round-to-nearest BF16" : "BF16 cercano",points:paths[1],color:'var(--viz-1)'},
    {name:en ? "Stochastic BF16" : "BF16 estocástico",points:paths[2],color:'var(--viz-2)'},
    {name:en ? "BF16 with FP32 compensation" : "BF16 y compensador FP32",points:paths[3],color:'var(--viz-5)'}
  ];
  const values = paths.flatMap(path => path.map(([,weight]) => weight));
  const domain: [number,number] = [Math.min(...values),Math.max(...values)];
  return <Widget hint={en ? "Adjust the step in this scalar update example. The compensator uses FP32 and the stochastic trajectory uses a fixed seed." : "Cambia el paso. El compensador usa FP32 y la trayectoria estocástica emplea semilla fija; no es un entrenamiento."} onReset={() => {setStep(0.0001);setView('all');}}
    controls={<><Slider label={en ? "Update magnitude" : "Magnitud de cada actualización"} value={step} min={0.00001} max={0.0005} step={0.00001} onChange={setStep} format={v=>v.toFixed(5)} /><Select label={en ? "Show trajectory" : "Mostrar trayectoria"} value={view} onChange={setView} options={[{value:'all',label:en ? 'All' : 'Todas'},...series.map((item,i)=>({value:String(i),label:item.name}))]} /></>}
    readouts={<><Readout label={en ? "Final round-to-nearest BF16" : "BF16 cercano al final"} value={num(paths[1][100][1],4)} /><Readout label={en ? "Final compensated BF16" : "BF16 compensado al final"} value={num(paths[3][100][1],4)} /></>}>
    <LineChart series={view==='all' ? series : [series[Number(view)]]} x={{label:en ? "Update" : "Actualización",domain:[0,1000]}} y={{label:en ? "Weight" : "Peso",domain}} height={260} />
  </Widget>;
}
