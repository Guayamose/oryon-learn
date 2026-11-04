import { useId, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct } from '@/widgets/kit';

type Stage = 'standard' | 'depthwise' | 'pointwise';
const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)'];

/** Coste nominal para una imagen y multiplicador depthwise uno. */
export default function SeparableFactorization() {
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

  return <Widget layout="bottom" hint="Sigue las etapas y cambia los canales para comparar sus costes." onReset={reset}
    controls={<>
      <Segmented<Stage> label="Etapa" value={stage} onChange={setStage} options={[
        {value:'standard',label:'Estándar'}, {value:'depthwise',label:'Profundidad'}, {value:'pointwise',label:'Mezcla 1×1'}]}/>
      <Slider label="Canales de entrada" min={4} max={64} step={4} value={input} onChange={setInput}/>
      <Slider label="Canales de salida" min={4} max={128} step={4} value={output} onChange={setOutput}/>
      <Segmented<'1'|'3'|'5'> label="Núcleo espacial" value={String(kernel) as '1'|'3'|'5'} onChange={v=>setKernel(Number(v))} options={[
        {value:'1',label:'1×1'}, {value:'3',label:'3×3'}, {value:'5',label:'5×5'}]}/>
      <Segmented<'14'|'28'|'56'> label="Lado de salida" value={String(side) as '14'|'28'|'56'} onChange={v=>setSide(Number(v))} options={[
        {value:'14',label:'14'}, {value:'28',label:'28'}, {value:'56',label:'56'}]}/>
    </>}
    readouts={<>
      <Readout label="Pesos estándar" value={num(standard, 0)} emphasis/>
      <Readout label="Pesos separables" value={num(separable, 0)}/>
      <Readout label="FLOPs estándar" value={num(2 * area * standard, 0)}/>
      <Readout label="FLOPs separables" value={num(2 * area * separable, 0)}/>
      <Readout label="Coste separable / estándar" value={pct(ratio, 1)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{stage === 'standard'
      ? 'Una salida estándar suma las respuestas de filtros espaciales distintos sobre todos los canales de entrada.'
      : stage === 'depthwise'
        ? 'En profundidad, cada canal se filtra por separado. Todavía no se mezclan canales.'
        : 'La proyección 1×1 mezcla los canales ya filtrados en cada posición. Cada salida tiene sus propios pesos de mezcla.'}</p>
    <svg viewBox="0 0 320 225" role="img" aria-label={stage === 'standard' ? 'Cuatro canales de entrada llegan a una salida estándar' : stage === 'depthwise' ? 'Cada canal de entrada se filtra por separado' : 'Cuatro canales filtrados se mezclan en una salida'} style={{display:'block',width:'100%',height:'auto',maxWidth:440,margin:'0 auto'}}>
      <defs><marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="var(--ink-2)"/></marker></defs>
      <text x="55" y="15" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{stage === 'pointwise' ? 'Filtrados' : 'Entrada'}</text>
      <text x="258" y="15" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{stage === 'depthwise' ? 'Filtrados' : 'Una salida'}</text>
      {channels.map((channel, i) => {
        const destination = stage === 'depthwise' ? y(i) : 104;
        return <g key={channel}>
          <path d={`M 84 ${y(i)} C 140 ${y(i)}, 170 ${destination}, 222 ${destination}`} fill="none" stroke={stage === 'depthwise' ? colors[i] : 'var(--ink-2)'} strokeWidth="2" markerEnd={`url(#${id})`}/>
          <rect x="25" y={y(i)-15} width="58" height="30" rx="5" fill="var(--viz-surface)" stroke={colors[i]} strokeWidth="2"/>
          <text x="54" y={y(i)+5} textAnchor="middle" fontSize="14" fill="var(--ink)">{stage === 'pointwise' ? 'd' : 'x'}{channel}</text>
          {stage === 'depthwise' && <><rect x="223" y={y(i)-15} width="70" height="30" rx="5" fill="var(--viz-surface)" stroke={colors[i]} strokeWidth="2"/><text x="258" y={y(i)+5} textAnchor="middle" fontSize="14" fill="var(--ink)">d{channel}</text></>}
        </g>;
      })}
      {stage !== 'depthwise' && <><rect x="223" y="87" width="70" height="34" rx="5" fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth="2"/><text x="258" y="109" textAnchor="middle" fontSize="14" fill="var(--ink)">salida 0</text></>}
      <text x="160" y="217" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{stage === 'depthwise' ? `Un filtro ${kernel}×${kernel} por canal` : stage === 'standard' ? `Un filtro ${kernel}×${kernel} por conexión` : 'Un peso 1×1 por conexión'}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El dibujo muestra solo los canales 0, 1, 2 y {input - 1}; la cuenta incluye los {input}. {stage === 'depthwise' ? `El paso produce ${input} canales filtrados, uno por entrada.` : `Se ilustra una de las ${output} salidas.`} Los colores identifican canales, no valores medidos.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Para una imagen y una salida de {side}×{side}, sin sesgos, normalización ni activaciones: estándar = {num(standard, 0)} pesos; profundidad = {num(depthwise, 0)}; mezcla = {num(pointwise, 0)}. Cada peso se usa una vez por posición: contamos un MAC como dos FLOPs y excluimos otras operaciones. Ambas rutas tienen la misma resolución de salida y multiplicador depthwise 1.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>La razón es 1/C<sub>salida</sub> + 1/k² = {pct(ratio, 1)}. Con k = 1 la factorización añade trabajo. Sin activación intermedia, cada filtro espacial efectivo asociado a una entrada es compartido, salvo escala, por todas las salidas: una convolución separable no representa en general cualquier convolución estándar. Menos FLOPs tampoco garantizan menor latencia.</p>
  </Widget>;
}
