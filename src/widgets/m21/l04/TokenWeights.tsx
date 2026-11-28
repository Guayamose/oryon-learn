import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Plot, Segment, PointMark, Legend, num } from '@/widgets/kit';

/** Dos micro-lotes de gradientes medios fijos muestran el efecto de ponderar por tokens. */
export default function TokenWeights({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(2);
  const weighted = (n + 3*(10-n))/10;
  return (
    <Widget hint={en ? "Change the token count of the first microbatch. The local means stay fixed." : "Cambia los tokens del primer micro-lote. Las medias locales se mantienen fijas."} onReset={() => setN(2)}
      controls={<Slider label={en ? "Valid tokens in the first microbatch" : "Tokens válidos del primer micro-lote"} min={1} max={9} step={1} value={n} onChange={setN} />}
      readouts={<><Readout label={en ? "Tokens in the second microbatch" : "Tokens en el segundo"} value={String(10-n)} /><Readout label={en ? "Per-token gradient" : "Gradiente por token"} value={num(weighted,2)} emphasis /><Readout label={en ? "Mean of means" : "Media de medias"} value="2.00" /></>}>
      <Legend items={[{label:en ? "Token weighting" : "Ponderación por token",color:'var(--viz-1)',kind:'line'},{label:en ? "Mean of means" : "Media de medias",color:'var(--viz-2)',kind:'line'}]} />
      <Plot x={[0,10]} y={[0.5,3.5]} equal={false} height={220} xLabel={en ? "Tokens in the first microbatch" : "Tokens del primer micro-lote"} yLabel={en ? "Gradient" : "Gradiente"} ariaLabel={en ? "Comparison of gradient weighting schemes" : "Comparación de ponderaciones de gradiente"}>
        <Segment from={[0,3]} to={[10,1]} color="var(--viz-1)" width={2} />
        <Segment from={[0,2]} to={[10,2]} color="var(--viz-2)" width={2} dashed />
        <PointMark at={[n,weighted]} color="var(--viz-1)" r={5} />
        <PointMark at={[n,2]} color="var(--viz-2)" r={5} />
      </Plot>
    </Widget>
  );
}
