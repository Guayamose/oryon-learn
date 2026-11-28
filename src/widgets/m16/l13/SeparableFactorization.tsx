import { useId, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct } from '@/widgets/kit';

type Stage = 'standard' | 'depthwise' | 'pointwise';
const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)'];

/** Coste nominal para una imagen y multiplicador depthwise uno. */
export default function SeparableFactorization({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [stage, setStage] = useState<Stage>('standard');
  const [input, setInput] = useState(32), [output, setOutput] = useState(64);
  const [kernel, setKernel] = useState(3), [side, setSide] = useState(28);
  const id = `separable-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const area = side * side;
  const standard = input * output * kernel * kernel;
  const depthwise = input * kernel * kernel;
  const pointwise = input * output;
  const separable = depthwise + pointwise;
  const ratio = separable / standard;
  const channels = [0, 1, 2, input - 1];
  const y = (index: number) => 35 + index * 46;
  const reset = () => { setStage('standard'); setInput(32); setOutput(64); setKernel(3); setSide(28); };

  return <Widget layout="bottom" hint={en?"Follow the stages and change the channels to compare costs.":"Sigue las etapas y cambia los canales para comparar sus costes."} onReset={reset}
    controls={<>
      <Segmented<Stage> label={en?"Stage":"Etapa"} value={stage} onChange={setStage} options={[
        {value:'standard',label:(en?"Standard":"Estándar")}, {value:'depthwise',label:(en?"Depthwise":"Profundidad")}, {value:'pointwise',label:(en?"1×1 mixing":"Mezcla 1×1")}]}/>
      <Slider label={en?"Input channels":"Canales de entrada"} min={4} max={64} step={4} value={input} onChange={setInput}/>
      <Slider label={en?"Output channels":"Canales de salida"} min={4} max={128} step={4} value={output} onChange={setOutput}/>
      <Segmented<'1'|'3'|'5'> label={en?"Spatial kernel":"Núcleo espacial"} value={String(kernel) as '1'|'3'|'5'} onChange={v=>setKernel(Number(v))} options={[
        {value:'1',label:'1×1'}, {value:'3',label:'3×3'}, {value:'5',label:'5×5'}]}/>
      <Segmented<'14'|'28'|'56'> label={en?"Output side":"Lado de salida"} value={String(side) as '14'|'28'|'56'} onChange={v=>setSide(Number(v))} options={[
        {value:'14',label:'14'}, {value:'28',label:'28'}, {value:'56',label:'56'}]}/>
    </>}
    readouts={<>
      <Readout label={en?"Standard weights":"Pesos estándar"} value={num(standard, 0)} emphasis/>
      <Readout label={en?"Separable weights":"Pesos separables"} value={num(separable, 0)}/>
      <Readout label={en?"Standard FLOPs":"FLOPs estándar"} value={num(2 * area * standard, 0)}/>
      <Readout label={en?"Separable FLOPs":"FLOPs separables"} value={num(2 * area * separable, 0)}/>
      <Readout label={en?"Separable / standard cost":"Coste separable / estándar"} value={pct(ratio, 1)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{stage === 'standard'
      ? (en?"A standard output sums the responses of distinct spatial filters across all input channels.":"Una salida estándar suma las respuestas de filtros espaciales distintos sobre todos los canales de entrada.")
      : stage === 'depthwise'
        ? (en?"Depthwise, each channel is filtered separately. Channels are not mixed yet.":"En profundidad, cada canal se filtra por separado. Todavía no se mezclan canales.")
        : (en?"The 1×1 projection mixes the filtered channels at each position. Each output has its own mixing weights.":"La proyección 1×1 mezcla los canales ya filtrados en cada posición. Cada salida tiene sus propios pesos de mezcla.")}</p>
    <svg viewBox="0 0 320 225" role="img" aria-label={stage === 'standard' ? (en?"Four input channels feed a standard output":"Cuatro canales de entrada llegan a una salida estándar") : stage === 'depthwise' ? (en?"Each input channel is filtered separately":"Cada canal de entrada se filtra por separado") : (en?"Four filtered channels are mixed into an output":"Cuatro canales filtrados se mezclan en una salida")} style={{display:'block',width:'100%',height:'auto',maxWidth:440,margin:'0 auto'}}>
      <defs><marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="var(--ink-2)"/></marker></defs>
      <text x="55" y="15" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{stage === 'pointwise' ? (en?"Filtered":"Filtrados") : (en?"Input":"Entrada")}</text>
      <text x="258" y="15" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{stage === 'depthwise' ? (en?"Filtered":"Filtrados") : (en?"One output":"Una salida")}</text>
      {channels.map((channel, i) => {
        const destination = stage === 'depthwise' ? y(i) : 104;
        return <g key={channel}>
          <path d={`M 84 ${y(i)} C 140 ${y(i)}, 170 ${destination}, 222 ${destination}`} fill="none" stroke={stage === 'depthwise' ? colors[i] : 'var(--ink-2)'} strokeWidth="2" markerEnd={`url(#${id})`}/>
          <rect x="25" y={y(i)-15} width="58" height="30" rx="5" fill="var(--viz-surface)" stroke={colors[i]} strokeWidth="2"/>
          <text x="54" y={y(i)+5} textAnchor="middle" fontSize="14" fill="var(--ink)">{stage === 'pointwise' ? 'd' : 'x'}{channel}</text>
          {stage === 'depthwise' && <><rect x="223" y={y(i)-15} width="70" height="30" rx="5" fill="var(--viz-surface)" stroke={colors[i]} strokeWidth="2"/><text x="258" y={y(i)+5} textAnchor="middle" fontSize="14" fill="var(--ink)">d{channel}</text></>}
        </g>;
      })}
      {stage !== 'depthwise' && <><rect x="223" y="87" width="70" height="34" rx="5" fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth="2"/><text x="258" y="109" textAnchor="middle" fontSize="14" fill="var(--ink)">{en?"output 0":"salida 0"}</text></>}
      <text x="160" y="217" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{stage === 'depthwise' ? en ? `One ${kernel}×${kernel} filter per channel` : `Un filtro ${kernel}×${kernel} por canal` : stage === 'standard' ? en ? `One ${kernel}×${kernel} filter per connection` : `Un filtro ${kernel}×${kernel} por conexión` : (en?"One 1×1 weight per connection":"Un peso 1×1 por conexión")}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The drawing shows only channels 0, 1, 2 and {input - 1}; the count includes all {input}. {stage === "depthwise" ? `The step produces ${input} filtered channels, one per input.` : `One of the ${output} outputs is illustrated.`} Colors identify channels, not measured values.</> : <>El dibujo muestra solo los canales 0, 1, 2 y {input - 1}; la cuenta incluye los {input}. {stage === 'depthwise' ? `El paso produce ${input} canales filtrados, uno por entrada.` : `Se ilustra una de las ${output} salidas.`} Los colores identifican canales, no valores medidos.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>For one image and an output of {side}×{side}, without biases, normalization or activations: standard = {num(standard, 0)} weights; depthwise = {num(depthwise, 0)}; mixing = {num(pointwise, 0)}. Each weight is used once per position: one MAC counts as two FLOPs and other operations are excluded. Both paths have the same output resolution and depthwise multiplier 1.</> : <>Para una imagen y una salida de {side}×{side}, sin sesgos, normalización ni activaciones: estándar = {num(standard, 0)} pesos; profundidad = {num(depthwise, 0)}; mezcla = {num(pointwise, 0)}. Cada peso se usa una vez por posición: contamos un MAC como dos FLOPs y excluimos otras operaciones. Ambas rutas tienen la misma resolución de salida y multiplicador depthwise 1.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The ratio is 1/C<sub>output</sub> + 1/k² = {pct(ratio, 1)}. With k = 1, factorization adds work. Without an intermediate activation, each effective spatial filter associated with one input is shared, up to scaling, across all outputs: a separable convolution generally cannot represent every standard convolution. Fewer FLOPs also do not guarantee lower latency.</> : <>La razón es 1/C<sub>salida</sub> + 1/k² = {pct(ratio, 1)}. Con k = 1 la factorización añade trabajo. Sin activación intermedia, cada filtro espacial efectivo asociado a una entrada es compartido, salvo escala, por todas las salidas: una convolución separable no representa en general cualquier convolución estándar. Menos FLOPs tampoco garantizan menor latencia.</>}</p>
  </Widget>;
}
