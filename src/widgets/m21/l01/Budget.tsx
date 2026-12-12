import { useId, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

/** Calcula un presupuesto idealizado de cómputo y tiempo sin sobrecostes. */
export default function Budget({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n,setN] = useState(7);
  const [d,setD] = useState(2);
  const [g,setG] = useState(1024);
  const [mfu,setMfu] = useState(40);
  const [peakText,setPeakText] = useState('989');
  const peakId = useId();
  const peak = Number(peakText);
  const validPeak = peakText.trim() !== '' && Number.isFinite(peak) && peak >= 0.001 && peak <= 2000;
  const flops = 6*n*1e9*d*1e12;
  const days = validPeak ? flops/(g*peak*1e12*(mfu/100)*86400) : null;
  return <Widget
    hint={en ? 'Change GPU count and the percentage of the reference rate. The estimate excludes failures and extra overhead.' : 'Cambia el número de GPUs y el porcentaje de la tasa de referencia. La estimación excluye fallos y gastos adicionales.'}
    onReset={() => {setN(7);setD(2);setG(1024);setMfu(40);setPeakText('989');}}
    controls={<>
      <Slider label={en ? 'Parameters, billions' : 'Parámetros, miles de millones'} value={n} min={1} max={70} step={1} onChange={setN} />
      <Slider label={en ? 'Tokens, trillions' : 'Tokens, billones'} value={d} min={0.1} max={5} step={0.1} onChange={setD} />
      <Slider label="GPUs" value={g} min={64} max={2048} step={64} onChange={setG} />
      <Slider label={en ? 'Reference rate (%)' : 'Porcentaje de referencia (%)'} value={mfu} min={5} max={80} step={5} onChange={setMfu} />
      <label htmlFor={peakId} style={{display:'block'}}>
        {en ? 'Dense BF16/FP16 rate per GPU (TFLOP/s, 2 FLOPs per MAC)' : 'Tasa densa BF16/FP16 por GPU (TFLOP/s, 2 FLOP por MAC)'}
        <input id={peakId} type="number" min="0.001" max="2000" step="any" value={peakText}
          aria-invalid={!validPeak} onChange={e => setPeakText(e.target.value)} style={{display:'block',maxWidth:'100%'}} />
      </label>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>
        {en ? 'Enter a finite value from 0.001 to 2000. The initial 989 is a theoretical dense H100 peak, not a local measurement. If you enter a measured rate, the percentage is relative to that reference rather than formal peak-based MFU.' : 'Introduce un valor finito entre 0,001 y 2000. El 989 inicial es un pico denso teórico de H100, no una medición local. Si introduces una tasa medida, el porcentaje es relativo a esa referencia y no la MFU formal respecto al pico teórico.'}
      </p>
    </>}
    readouts={<>
      <Readout label={en ? 'Estimated FLOPs' : 'FLOPs estimados'} value={flops.toExponential(2)} />
      <Readout label={en ? 'Days' : 'Días'} value={days === null ? '—' : num(days,2)} emphasis />
      <Readout label={en ? 'GPU-days' : 'GPU-días'} value={days === null ? '—' : num(days*g,0)} />
    </>}>
    <BarChart data={[
      { label: en ? 'Weights' : 'Peso', value: 2*n },
      { label: 'Grad.', value: 2*n },
      { label: en ? 'Master' : 'Maestro', value: 4*n },
      { label: en ? 'Moments' : 'Momentos', value: 8*n },
    ]} y={{ label: en ? 'GB, decimal' : 'GB, decimales' }} height={250} />
  </Widget>;
}
