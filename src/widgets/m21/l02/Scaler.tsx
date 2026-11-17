import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Simula un escalador con gradientes especificados, no una ejecución de entrenamiento. */
export default function Scaler() {
  const [spike,setSpike] = useState(16);
  const [interval,setInterval] = useState(4);
  const [growth,setGrowth] = useState(2);
  const result = useMemo(() => {
    let scale=128, good=0, skipped=0;
    const points: [number,number][] = [[0,scale]];
    for (let step=1; step<=32; step++) {
      const gradient=step===spike ? 100 : 1;
      if (gradient*scale>65504) { scale/=2; good=0; skipped++; }
      else { good++; if (good===interval) {scale*=growth;good=0;} }
      points.push([step,scale]);
    }
    return {points,skipped,scale};
  },[spike,interval,growth]);
  return <Widget hint="Mueve el pico, el intervalo o el factor de crecimiento. El pico es hipotético, no una medición de un modelo; el retroceso divide la escala por dos." onReset={() => {setSpike(16);setInterval(4);setGrowth(2);}}
    controls={<><Slider label="Paso del pico" value={spike} min={1} max={32} step={1} onChange={setSpike} /><Slider label="Pasos finitos para crecer" value={interval} min={2} max={8} step={1} onChange={setInterval} /><Slider label="Factor de crecimiento" value={growth} min={2} max={4} step={1} onChange={setGrowth} /></>}
    readouts={<><Readout label="Pasos omitidos" value={String(result.skipped)} /><Readout label="Escala final" value={num(result.scale,0)} /></>}>
    <LineChart series={[{name:'Escala después del paso',points:result.points,color:'var(--viz-1)'}]} x={{label:'Paso',domain:[0,32]}} y={{label:'Escala',log:true}} height={260} />
  </Widget>;
}
