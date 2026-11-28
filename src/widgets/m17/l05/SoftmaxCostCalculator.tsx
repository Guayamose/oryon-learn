import { useState } from 'react';
import { Readout, Segmented, Slider, Toggle, Widget, fmtBytes, fmtCount, num } from '@/widgets/kit';

type Precision='fp16'|'fp32';
type Part={label:string; parameters:number; mac:number; color:string};

export default function SoftmaxCostCalculator({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [vocab,setVocab]=useState(10000),[dimension,setDimension]=useState(64),[context,setContext]=useState(3),[hidden,setHidden]=useState(256);
  const [direct,setDirect]=useState(false),[precision,setPrecision]=useState<Precision>('fp32');
  const input=context*dimension;
  const parts:Part[]=[
    {label:tr("Tabla de entrada", "Input table"),parameters:vocab*dimension,mac:0,color:'var(--viz-1)'},
    {label:tr("Capa oculta y sesgo", "Hidden layer and bias"),parameters:hidden*input+hidden,mac:hidden*input,color:'var(--viz-2)'},
    {label:tr("Proyección de logits y sesgo", "Logit projection and bias"),parameters:vocab*hidden+vocab,mac:vocab*hidden,color:'var(--viz-3)'},
    {label:tr("Conexión directa opcional", "Optional direct connection"),parameters:direct?vocab*input:0,mac:direct?vocab*input:0,color:'var(--viz-4)'},
  ];
  const parameters=parts.reduce((sum,part)=>sum+part.parameters,0),mac=parts.reduce((sum,part)=>sum+part.mac,0);
  const outputMac=parts[2].mac+parts[3].mac,hiddenMac=parts[1].mac;
  const bytes=parameters*(precision==='fp16'?2:4),read=input;
  const cutoff=direct?hidden*input/(hidden+input):input;
  const reset=()=>{setVocab(10000);setDimension(64);setContext(3);setHidden(256);setDirect(false);setPrecision('fp32');};
  const bar=(key:'parameters'|'mac')=>
    <div role="img" aria-label={(locale === 'en' ? `${key==='parameters'?'Parameters':'MACs per prediction'}: ${parts.map(part=>`${part.label}: ${num(part[key],0)}`).join('; ')}` : `${key==='parameters'?'Parámetros':'MAC por predicción'}: ${parts.map(part=>`${part.label}: ${num(part[key],0)}`).join('; ')}`)} style={{display:'flex',height:18,borderRadius:4,overflow:'hidden',background:'var(--surface-2)'}}>
      {parts.map(part=><span key={part.label} style={{flexGrow:part[key],flexBasis:0,minWidth:0,background:part.color}}/>)}
    </div>;
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Contador de parámetros y cómputo de un modelo neuronal de ventana", "Parameter and compute counter for a neural window model")} onReset={reset}
    hint={tr("Cambia vocabulario, dimensiones y contexto; activa la conexión directa para ver cómo modifica el coste.", "Change vocabulary, dimensions and context; enable the direct connection to see how it changes cost.")}
    controls={<>
      <Slider label={tr("Vocabulario de salida y entrada V", "Input and output vocabulary V")} min={100} max={100000} step={100} value={vocab} onChange={setVocab} format={value=>fmtCount(value)}/>
      <Slider label={tr("Dimensión del embedding d", "Embedding dimension d")} min={16} max={512} step={16} value={dimension} onChange={setDimension}/>
      <Slider label={tr("Tokens anteriores k", "Previous tokens k")} min={1} max={8} step={1} value={context} onChange={setContext}/>
      <Slider label={tr("Unidades ocultas H", "Hidden units H")} min={32} max={1024} step={32} value={hidden} onChange={setHidden}/>
      <Toggle label={tr("Añadir conexión directa de entrada a logits", "Add direct connection from input to logits")} checked={direct} onChange={setDirect}/>
      <Segmented<Precision> label={tr("Almacenamiento de parámetros", "Parameter storage")} value={precision} onChange={setPrecision} options={[{value:'fp16',label:'16 bits'},{value:'fp32',label:'32 bits'}]}/>
    </>}
    readouts={<><Readout label={tr("Parámetros", "Parameters")} value={fmtCount(parameters)} emphasis/><Readout label={tr("Parámetros almacenados", "Stored parameters")} value={fmtBytes(bytes)}/><Readout label={tr("MAC de proyecciones por predicción", "Projection MACs per prediction")} value={fmtCount(mac)}/><Readout label={tr("Valores recuperados en lookup", "Values retrieved by lookup")} value={num(read,0)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Una predicción usa ", "One prediction uses ")}{context} {tr(" embeddings concatenados, entrada de longitud ", " concatenated embeddings, input of length ")}{input}, {hidden} {tr(" unidades ocultas y ", " hidden units and ")}{vocab} {tr(" logits. Hay una tabla de entrada y una salida separadas: no se atan pesos. Ambas usan V símbolos; el modelo no incluye una fila de entrada adicional para BOS.", " logits. Input and output tables are separate: weights are not tied. Both use V symbols; the model does not include an extra input row for BOS.")}</p>
    <p style={{fontSize:'var(--text-sm)',fontWeight:600,marginBottom:4}}>{tr("Distribución de parámetros", "Parameter distribution")}</p>{bar('parameters')}
    <p style={{fontSize:'var(--text-sm)',fontWeight:600,marginBottom:4}}>{tr("Distribución de MAC de las proyecciones por predicción", "Distribution of projection MACs per prediction")}</p>{bar('mac')}
    <div style={{display:'flex',flexWrap:'wrap',gap:10,margin:'10px 0',fontSize:'var(--text-xs)'}}>{parts.map(part=><span key={part.label}><span aria-hidden="true" style={{color:part.color}}>■</span> {part.label}</span>)}</div>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'right'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>{tr("Componente", "Component")}</th><th scope="col">{tr("Parámetros", "Parameters")}</th><th scope="col">{tr("MAC por predicción", "MACs per prediction")}</th></tr></thead><tbody>
      {parts.map(part=><tr key={part.label} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'6px 0'}}>{part.label}</th><td>{num(part.parameters,0)}</td><td>{num(part.mac,0)}</td></tr>)}
      <tr style={{borderTop:'1px solid var(--line)',fontWeight:600}}><th scope="row" style={{textAlign:'left',padding:'6px 0'}}>Total</th><td>{num(parameters,0)}</td><td>{num(mac,0)}</td></tr>
    </tbody></table></div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("La proyección de salida", "The output projection")}{direct?tr(" y la conexión directa sumadas", " and direct connection combined"):''} {tr(" usa ", " uses ")}{num(outputMac,0)} {tr(" MAC frente a ", " MACs versus ")}{num(hiddenMac,0)} {tr(" de la capa oculta. ", " from the hidden layer. ")}{outputMac>hiddenMac?tr("En esta configuración supera a la capa oculta.", "In this configuration it exceeds the hidden layer."):outputMac===hiddenMac?tr("En esta configuración ambas igualan sus MAC.", "In this configuration their MAC counts are equal."):tr("En esta configuración no supera a la capa oculta.", "In this configuration it does not exceed the hidden layer.")} {tr(" Con las demás dimensiones fijas, la condición exacta es ", " With the other dimensions fixed, the exact condition is ")}{direct?'V > Hkd/(H+kd)':'V > kd'}{tr("; el umbral para estas dimensiones es aproximadamente ", "; the threshold for these dimensions is approximately ")}{num(cutoff,2)}.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Fórmulas: tabla Vd; oculta Hkd + H parámetros y Hkd MAC; proyección de logits VH + V parámetros y VH MAC; conexión directa opcional Vkd parámetros y Vkd MAC. El sesgo de salida se cuenta una sola vez. La búsqueda indexada recupera kd valores lógicos, incluso si se repiten índices, y no hace MAC de producto con one-hot; las lecturas físicas dependen, entre otros factores, de la caché. Una multiplicación y una suma por MAC dan ", "Formulas: table Vd; hidden Hkd + H parameters and Hkd MACs; logit projection VH + V parameters and VH MACs; optional direct connection Vkd parameters and Vkd MACs. Output bias is counted once. Indexed lookup retrieves kd logical values even with repeated indices and performs no one-hot product MACs; physical reads depend partly on cache. One multiplication and one addition per MAC yield ")}{num(2*mac,0)} {tr(" FLOP según esa convención.", " FLOPs under that convention.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("El softmax completo todavía debe normalizar todos los logits. Una implementación estable con valores finitos puede usar V−1 comparaciones para el máximo, V restas, V exponenciales, V−1 sumas y V divisiones; no se incluyen en los MAC de la gráfica. Tampoco se cuentan activación, sumas de sesgo, backward, optimizador, lecturas de pesos ni transferencias. La memoria mostrada es solo el almacenamiento ideal de parámetros con la precisión elegida, no el pico de entrenamiento. No se infiere latencia de estas cuentas.", "Full softmax must still normalize all logits. A stable implementation with finite values can use V−1 comparisons for the maximum, V subtractions, V exponentials, V−1 additions and V divisions; these are not included in chart MACs. Activation, bias additions, backward pass, optimizer, weight reads and transfers are also excluded. Shown memory is only ideal parameter storage at the chosen precision, not peak training memory. Latency cannot be inferred from these counts.")}</p>
  </Widget>;
}
