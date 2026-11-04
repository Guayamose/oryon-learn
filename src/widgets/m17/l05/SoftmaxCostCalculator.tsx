import { useState } from 'react';
import { Readout, Segmented, Slider, Toggle, Widget, fmtBytes, fmtCount, num } from '@/widgets/kit';

type Precision='fp16'|'fp32';
type Part={label:string; parameters:number; mac:number; color:string};

export default function SoftmaxCostCalculator(){
  const [vocab,setVocab]=useState(10000),[dimension,setDimension]=useState(64),[context,setContext]=useState(3),[hidden,setHidden]=useState(256);
  const [direct,setDirect]=useState(false),[precision,setPrecision]=useState<Precision>('fp32');
  const input=context*dimension;
  const parts:Part[]=[
    {label:'Tabla de entrada',parameters:vocab*dimension,mac:0,color:'var(--viz-1)'},
    {label:'Capa oculta y sesgo',parameters:hidden*input+hidden,mac:hidden*input,color:'var(--viz-2)'},
    {label:'Proyección de logits y sesgo',parameters:vocab*hidden+vocab,mac:vocab*hidden,color:'var(--viz-3)'},
    {label:'Conexión directa opcional',parameters:direct?vocab*input:0,mac:direct?vocab*input:0,color:'var(--viz-4)'},
  ];
  const parameters=parts.reduce((sum,part)=>sum+part.parameters,0),mac=parts.reduce((sum,part)=>sum+part.mac,0);
  const outputMac=parts[2].mac+parts[3].mac,hiddenMac=parts[1].mac;
  const bytes=parameters*(precision==='fp16'?2:4),read=input;
  const cutoff=direct?hidden*input/(hidden+input):input;
  const reset=()=>{setVocab(10000);setDimension(64);setContext(3);setHidden(256);setDirect(false);setPrecision('fp32');};
  const bar=(key:'parameters'|'mac')=>
    <div role="img" aria-label={`${key==='parameters'?'Parámetros':'MAC por predicción'}: ${parts.map(part=>`${part.label}: ${num(part[key],0)}`).join('; ')}`} style={{display:'flex',height:18,borderRadius:4,overflow:'hidden',background:'var(--surface-2)'}}>
      {parts.map(part=><span key={part.label} style={{flexGrow:part[key],flexBasis:0,minWidth:0,background:part.color}}/>)}
    </div>;
  return <Widget layout="bottom" ariaLabel="Contador de parámetros y cómputo de un modelo neuronal de ventana" onReset={reset}
    hint="Cambia vocabulario, dimensiones y contexto; activa la conexión directa para ver cómo modifica el coste."
    controls={<>
      <Slider label="Vocabulario de salida y entrada V" min={100} max={100000} step={100} value={vocab} onChange={setVocab} format={value=>fmtCount(value)}/>
      <Slider label="Dimensión del embedding d" min={16} max={512} step={16} value={dimension} onChange={setDimension}/>
      <Slider label="Tokens anteriores k" min={1} max={8} step={1} value={context} onChange={setContext}/>
      <Slider label="Unidades ocultas H" min={32} max={1024} step={32} value={hidden} onChange={setHidden}/>
      <Toggle label="Añadir conexión directa de entrada a logits" checked={direct} onChange={setDirect}/>
      <Segmented<Precision> label="Almacenamiento de parámetros" value={precision} onChange={setPrecision} options={[{value:'fp16',label:'16 bits'},{value:'fp32',label:'32 bits'}]}/>
    </>}
    readouts={<><Readout label="Parámetros" value={fmtCount(parameters)} emphasis/><Readout label="Parámetros almacenados" value={fmtBytes(bytes)}/><Readout label="MAC de proyecciones por predicción" value={fmtCount(mac)}/><Readout label="Valores recuperados en lookup" value={num(read,0)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Una predicción usa {context} embeddings concatenados, entrada de longitud {input}, {hidden} unidades ocultas y {vocab} logits. Hay una tabla de entrada y una salida separadas: no se atan pesos. Ambas usan V símbolos; el modelo no incluye una fila de entrada adicional para BOS.</p>
    <p style={{fontSize:'var(--text-sm)',fontWeight:600,marginBottom:4}}>Distribución de parámetros</p>{bar('parameters')}
    <p style={{fontSize:'var(--text-sm)',fontWeight:600,marginBottom:4}}>Distribución de MAC de las proyecciones por predicción</p>{bar('mac')}
    <div style={{display:'flex',flexWrap:'wrap',gap:10,margin:'10px 0',fontSize:'var(--text-xs)'}}>{parts.map(part=><span key={part.label}><span aria-hidden="true" style={{color:part.color}}>■</span> {part.label}</span>)}</div>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'right'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>Componente</th><th scope="col">Parámetros</th><th scope="col">MAC por predicción</th></tr></thead><tbody>
      {parts.map(part=><tr key={part.label} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'6px 0'}}>{part.label}</th><td>{num(part.parameters,0)}</td><td>{num(part.mac,0)}</td></tr>)}
      <tr style={{borderTop:'1px solid var(--line)',fontWeight:600}}><th scope="row" style={{textAlign:'left',padding:'6px 0'}}>Total</th><td>{num(parameters,0)}</td><td>{num(mac,0)}</td></tr>
    </tbody></table></div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>La proyección de salida{direct?' y la conexión directa sumadas':''} usa {num(outputMac,0)} MAC frente a {num(hiddenMac,0)} de la capa oculta. {outputMac>hiddenMac?'En esta configuración supera a la capa oculta.':outputMac===hiddenMac?'En esta configuración ambas igualan sus MAC.':'En esta configuración no supera a la capa oculta.'} Con las demás dimensiones fijas, la condición exacta es {direct?'V > Hkd/(H+kd)':'V > kd'}; el umbral para estas dimensiones es aproximadamente {num(cutoff,2)}.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Fórmulas: tabla Vd; oculta Hkd + H parámetros y Hkd MAC; proyección de logits VH + V parámetros y VH MAC; conexión directa opcional Vkd parámetros y Vkd MAC. El sesgo de salida se cuenta una sola vez. La búsqueda indexada recupera kd valores lógicos, incluso si se repiten índices, y no hace MAC de producto con one-hot; las lecturas físicas dependen, entre otros factores, de la caché. Una multiplicación y una suma por MAC dan {num(2*mac,0)} FLOP según esa convención.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El softmax completo todavía debe normalizar todos los logits. Una implementación estable con valores finitos puede usar V−1 comparaciones para el máximo, V restas, V exponenciales, V−1 sumas y V divisiones; no se incluyen en los MAC de la gráfica. Tampoco se cuentan activación, sumas de sesgo, backward, optimizador, lecturas de pesos ni transferencias. La memoria mostrada es solo el almacenamiento ideal de parámetros con la precisión elegida, no el pico de entrenamiento. No se infiere latencia de estas cuentas.</p>
  </Widget>;
}
