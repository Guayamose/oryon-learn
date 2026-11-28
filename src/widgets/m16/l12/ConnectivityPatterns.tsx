import { useId, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, fmtBytes, fmtCount, useNarrow } from '@/widgets/kit';

type Mode = 'plana' | 'residual' | 'densa';
const initialChannels = 16, totalLayers = 4, kernelArea = 9;

/** Cuatro convoluciones ideales, sin BN ni capas de transición. */
export default function ConnectivityPatterns({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [mode, setMode] = useState<Mode>('densa');
  const localizedMode = locale === 'en' ? ({plana: 'plain', residual: 'residual', densa: 'dense'} as const)[mode] : mode;
  const narrow = useNarrow();
  const [growth, setGrowth] = useState(8), [step, setStep] = useState(4), [side, setSide] = useState(16);
  const id = `connect-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const inputChannels = (i: number) => mode === 'densa' ? initialChannels + (i - 1) * growth : initialChannels;
  const newChannels = mode === 'densa' ? growth : initialChannels;
  const parameters = Array.from({length: step}, (_, i) => kernelArea * inputChannels(i + 1) * newChannels).reduce((a,b)=>a+b,0);
  const retainedChannels = initialChannels + step * newChannels;
  const concatChannels = mode === 'densa' ? Array.from({length:step}, (_,i)=>inputChannels(i+1)).reduce((a,b)=>a+b,0) : 0;
  const bytesPerChannel = side * side * 4;
  const accumulatedChannels = mode === 'densa' ? initialChannels + step * growth : initialChannels;
  const reset = () => {setMode('densa');setGrowth(8);setStep(4);setSide(16);};
  const nodeX = (i:number) => 48 + i * 115, functionX = (i:number) => nodeX(i-1) + 58;

  return <Widget locale={locale} layout="bottom" hint={tr("Avanza capa a capa y compara suma, concatenación y supuestos de memoria.", "Step through layers and compare addition, concatenation and memory assumptions.")} onReset={reset}
    controls={<>
      <Segmented<Mode> label={tr("Conectividad", "Connectivity")} value={mode} onChange={setMode} options={[
        {value:'plana',label:tr("Plana", "Plain")}, {value:'residual',label:'Residual'}, {value:'densa',label:tr("Densa", "Dense")}]}/>
      <Slider label={tr("Capas ejecutadas", "Layers executed")} min={1} max={totalLayers} step={1} value={step} onChange={setStep}/>
      <Slider label={tr("Crecimiento denso por capa", "Dense growth per layer")} min={4} max={16} step={4} value={growth} onChange={setGrowth} disabled={mode !== 'densa'}/>
      <Segmented<'16'|'32'> label={tr("Lado espacial", "Spatial side length")} value={String(side) as '16'|'32'} onChange={v=>setSide(Number(v))} options={[{value:'16',label:'16'}, {value:'32',label:'32'}]}/>
    </>}
    readouts={<>
      <Readout label={tr("Canales de entrada a la última capa", "Input channels to the last layer")} value={String(inputChannels(step))} emphasis/>
      <Readout label={tr("Canales en el estado de salida", "Output state channels")} value={String(accumulatedChannels)}/>
      <Readout label={tr("Pesos convolucionales acumulados", "Accumulated convolution weights")} value={fmtCount(parameters)}/>
      <Readout label={tr("Salidas conservadas, modelo ilustrativo", "Retained outputs, illustrative model")} value={fmtBytes(retainedChannels * bytesPerChannel)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Las tres variantes empiezan con ", "All three variants start with ")}{initialChannels} {tr(" canales y aplican una convolución 3×3 por capa. En la red densa, cada función recibe la concatenación de todas las características anteriores y añade ", " channels and apply one 3×3 convolution per layer. In the dense network, each function receives the concatenation of all previous features and adds ")}{growth} {tr(" canales nuevos.", " new channels.")}</p>
    {narrow ? <svg viewBox={`0 0 300 ${step * 76 + 72}`} role="img" aria-label={(locale === 'en' ? `Diagram of ${step} layers with connectivity ${localizedMode}` : `Diagrama de ${step} capas con conectividad ${localizedMode}`)} style={{display:'block',width:'100%',height:'auto'}}>
      <defs><marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="var(--ink-2)"/></marker></defs>
      {Array.from({length:step}, (_, j) => j + 1).flatMap(i => {
        const targetY = 36 + (i - 1) * 76 + 38;
        const predecessors = mode === 'densa' ? Array.from({length:i}, (_, j) => j) : [i - 1];
        return predecessors.map(j => {
          const sourceY = 36 + j * 76;
          const lane = 38 + j * 20;
          const d = j === i - 1
            ? `M 156 ${sourceY + 16} L 156 ${targetY - 15}`
            : `M 140 ${sourceY} C ${lane} ${sourceY}, ${lane} ${targetY}, 134 ${targetY}`;
          return <path key={`${i}-${j}`} d={d} fill="none" stroke="var(--ink-2)" strokeWidth="2" markerEnd={`url(#${id})`}/>;
        });
      })}
      {mode === 'residual' && Array.from({length:step}, (_, j) => j + 1).map(i => {
        const sourceY = 36 + (i - 1) * 76, targetY = 36 + i * 76;
        return <path key={`skip${i}`} d={`M 172 ${sourceY} C 230 ${sourceY}, 230 ${targetY}, 172 ${targetY}`} fill="none" stroke="var(--viz-2)" strokeWidth="3" markerEnd={`url(#${id})`}/>;
      })}
      {Array.from({length:step}, (_, j) => j + 1).map(i => {
        const y = 36 + (i - 1) * 76 + 38;
        return <g key={`f${i}`}><rect x="134" y={y - 15} width="44" height="30" rx="4" fill="var(--viz-surface)" stroke="var(--ink-2)"/><text x="156" y={y + 6} textAnchor="middle" fontSize="18" fill="var(--ink)">F{i}</text><line x1="156" x2="156" y1={y + 15} y2={y + 22} stroke="var(--ink-2)" strokeWidth="2" markerEnd={`url(#${id})`}/></g>;
      })}
      {Array.from({length:step + 1}, (_, i) => {
        const y = 36 + i * 76;
        return <g key={i}><circle cx="156" cy={y} r="16" fill={i === 0 ? 'var(--viz-1)' : 'var(--viz-3)'} stroke="var(--surface)" strokeWidth="2"/><text x="156" y={y + 6} textAnchor="middle" fontSize="18" fill="var(--surface)">{i}</text><text x={mode === 'densa' ? 190 : 122} y={y + 6} textAnchor={mode === 'densa' ? 'start' : 'end'} fontSize="18" fill="var(--ink-2)">{mode === 'densa' && i > 0 ? 'h' : 'x'}{i}</text></g>;
      })}
    </svg> : <svg viewBox="0 40 560 135" role="img" aria-label={(locale === 'en' ? `Diagram of ${step} layers with connectivity ${localizedMode}` : `Diagrama de ${step} capas con conectividad ${localizedMode}`)} style={{display:'block',width:'100%',height:'auto',maxHeight:230}}>
      <defs><marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="var(--ink-2)"/></marker></defs>
      {Array.from({length:step},(_,j)=>j+1).flatMap(i => {
        const predecessors=mode==='densa'?Array.from({length:i},(_,j)=>j):[i-1];
        return predecessors.map(j=><path key={`${i}-${j}`} d={`M ${nodeX(j)+15} 112 Q ${(nodeX(j)+functionX(i))/2} ${80-8*(i-j)} ${functionX(i)-13} 112`} fill="none" stroke="var(--ink-2)" strokeWidth="2" markerEnd={`url(#${id})`}/>);
      })}
      {mode==='residual' && Array.from({length:step},(_,j)=>j+1).map(i=><path key={`skip${i}`} d={`M ${nodeX(i-1)+12} 133 Q ${functionX(i)} 175 ${nodeX(i)-13} 133`} fill="none" stroke="var(--viz-2)" strokeWidth="3" markerEnd={`url(#${id})`}/>)}
      {Array.from({length:step},(_,j)=>j+1).map(i=><g key={`f${i}`}><rect x={functionX(i)-13} y="101" width="26" height="26" rx="4" fill="var(--viz-surface)" stroke="var(--ink-2)"/><text x={functionX(i)} y="120" textAnchor="middle" fontSize="18" fill="var(--ink)">F{i}</text><line x1={functionX(i)+13} x2={nodeX(i)-16} y1="114" y2="114" stroke="var(--ink-2)" strokeWidth="2" markerEnd={`url(#${id})`}/></g>)}
      {Array.from({length:step+1},(_,i)=><g key={i}><circle cx={nodeX(i)} cy="114" r="15" fill={i===0?'var(--viz-1)':'var(--viz-3)'} stroke="var(--surface)" strokeWidth="2"/><text x={nodeX(i)} y="120" textAnchor="middle" fontSize="18" fill="var(--surface)">{i}</text><text x={nodeX(i)} y="157" textAnchor="middle" fontSize="18" fill="var(--ink-2)">{mode==='densa'&&i>0?'h':'x'}{i}</text></g>)}
    </svg>}
    <Legend items={[{label:mode==='densa'?tr("Característica nueva", "New feature"):tr("Estado", "State"),'color':'var(--viz-3)'},...(mode==='residual'?[{label:tr("Atajo de suma", "Addition shortcut"),color:'var(--viz-2)'}]:[])]}/>
    <div role="table" aria-label={tr("Canales y pesos por capa", "Channels and weights per layer")} style={{display:'grid',gridTemplateColumns:'minmax(60px,auto) repeat(3,minmax(0,1fr))',gap:'5px 8px',fontSize:'var(--text-xs)',marginTop:10}}>
      <strong>{tr("Capa", "Layer")}</strong><strong>{tr("Entrada", "Input")}</strong><strong>{tr("Salida de F", "F output")}</strong><strong>{tr("Pesos", "Weights")}</strong>
      {Array.from({length:step},(_,j)=>j+1).map(i=><div key={i} role="row" style={{display:'contents'}}><span>{i}</span><span>{inputChannels(i)}</span><span>{newChannels}</span><span>{fmtCount(kernelArea*inputChannels(i)*newChannels)}</span></div>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("F es una sola convolución sin sesgo, con stride 1 y padding que conserva la resolución. No contamos BN, activación, proyección ni clasificador. Plano y residual usan salida de ", "F is one convolution without bias, with stride 1 and padding that preserves resolution. We do not count BN, activation, projection or classifier. Plain and residual use an output of ")}{initialChannels} {tr(" canales; el residual la suma al estado. En el denso, x0 es la entrada y h1 a h", " channels; the residual adds it to the state. In the dense case, x0 is the input and h1 through h")}{step} {tr(" son únicamente las características nuevas: se concatenan, no se suman.", " are only the new features: they are concatenated, not added.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("La memoria es un modelo, no el pico medido: lote 1, float32, guardamos una vez la entrada y cada salida dibujada, sin gradientes ni temporales. ", "Memory is a model, not a measured peak: batch 1, float32, storing the input and each displayed output once, without gradients or temporaries. ")}{mode === 'densa' && <>{tr("Si además se materializan y conservan por separado todas las entradas concatenadas, sumarían ", "If all concatenated inputs are also materialized and retained separately, they would add ")}{fmtBytes(concatChannels*bytesPerChannel)} {tr(" adicionales. ", " extra. ")}</>}{tr("Una implementación puede compartir memoria o recomputar y cambiar ese coste.", "An implementation can share memory or recompute and change that cost.")}</p>
  </Widget>;
}
