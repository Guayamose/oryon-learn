import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

/** Descompone una diferencia de logits en las escrituras de un bus residual lineal. */
export default function ResidualBus({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [head, setHead] = useState(1);
  const [mlp, setMlp] = useState(1);
  // Modelo explícito: r = (1, 0) + head(0.5, 1) + mlp(-0.25, 0.5),
  // diferencia de desembebido w = (1, -0.5), sin normalización.
  const values = [1, 0 * head, -0.5 * mlp];
  const labels = en ? ['Input', 'Head', 'MLP'] : ['Entrada', 'Cabeza', 'MLP'];
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <Widget hint={en ? "Change the amplitude of each write. The head changes the residual, but its direct contribution to this difference is zero." : "Cambia la amplitud de cada escritura. La cabeza modifica el residual, pero su contribución directa a esta diferencia es cero."} onReset={() => { setHead(1); setMlp(1); }}
      controls={<><Slider label={en ? "Head amplitude" : "Amplitud de la cabeza"} value={head} min={0} max={2} step={0.1} onChange={setHead} /><Slider label={en ? "MLP amplitude" : "Amplitud de MLP"} value={mlp} min={0} max={2} step={0.1} onChange={setMlp} /></>}
      readouts={<><Readout label={en ? "Final residual" : "Residual final"} value={`(${num(1 + 0.5 * head - 0.25 * mlp, 2)}, ${num(head + 0.5 * mlp, 2)})`} /><Readout label={en ? "Total logit difference" : "Diferencia total de logits"} value={num(total, 2)} emphasis /></>}>
      <div style={{padding: '1rem', display: 'grid', gap: '0.8rem'}}>
        {values.map((v, i) => <div key={labels[i]} style={{display: 'grid', gridTemplateColumns: '5rem minmax(0, 1fr) 3.5rem', gap: '0.5rem', alignItems: 'center'}}>
          <span>{labels[i]}</span><div style={{height: '1rem', position: 'relative', borderLeft: '1px solid var(--line-strong)', marginLeft: '50%'}}><div style={{position: 'absolute', left: v < 0 ? `${v * 50}%` : 0, width: `${Math.abs(v) * 50}%`, height: '100%', background: `var(--viz-${i + 1})`}} /></div><span>{num(v, 2)}</span>
        </div>)}
      </div>
    </Widget>
  );
}
