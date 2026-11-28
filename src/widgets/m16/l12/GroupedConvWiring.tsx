import { useState } from 'react';
import { Legend, Readout, Segmented, Select, Slider, Widget, fmtCount, pct } from '@/widgets/kit';

type Group = '1' | '2' | '4' | '8' | '16';
type Multiplier = '1' | '2';
const inputs = 16;

export default function GroupedConvWiring({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [groups,setGroups]=useState<Group>('4'), [multiplier,setMultiplier]=useState<Multiplier>('1');
  const [kernel,setKernel]=useState(3), [side,setSide]=useState(16), [selected,setSelected]=useState(0);
  const g=Number(groups), outputs=inputs*Number(multiplier), chosen=Math.min(selected,outputs-1);
  const inputPerGroup=inputs/g, outputPerGroup=outputs/g;
  const chosenGroup=Math.floor(chosen/outputPerGroup);
  const first=chosenGroup*inputPerGroup, last=first+inputPerGroup-1;
  const connections=inputs*outputs/g, params=connections*kernel*kernel, mac=params*side*side;
  const cell=12, x0=51, y0=22, matrixWidth=cell*inputs, matrixHeight=cell*outputs;
  const reset=()=>{setGroups('4');setMultiplier('1');setKernel(3);setSide(16);setSelected(0);};
  return <Widget locale={locale} layout="bottom" hint={tr("Selecciona una salida y descubre qué entradas puede mezclar.", "Select an output and discover which inputs it can mix.")} onReset={reset}
    controls={<>
      <Select<Group> label={tr("Grupos", "Groups")} value={groups} onChange={setGroups} options={(['1','2','4','8','16'] as Group[]).map(value=>({value,label:value}))}/>
      <Segmented<Multiplier> label={tr("Canales de salida", "Output channels")} value={multiplier} onChange={v=>{setMultiplier(v);setSelected(0);}} options={[{value:'1',label:'16'}, {value:'2',label:'32'}]}/>
      <Select<'1'|'3'|'5'> label={tr("Lado del núcleo", "Kernel side length")} value={String(kernel) as '1'|'3'|'5'} onChange={v=>setKernel(Number(v))} options={[{value:'1',label:'1×1'}, {value:'3',label:'3×3'}, {value:'5',label:'5×5'}]}/>
      <Segmented<'8'|'16'|'32'> label={tr("Lado espacial de salida", "Output spatial side length")} value={String(side) as '8'|'16'|'32'} onChange={v=>setSide(Number(v))} options={[{value:'8',label:'8'},{value:'16',label:'16'},{value:'32',label:'32'}]}/>
      <Slider label={tr("Canal de salida, desde cero", "Output channel, zero-based")} min={0} max={outputs-1} step={1} value={chosen} onChange={setSelected}/>
    </>}
    readouts={<>
      <Readout label={tr("Entradas de la salida elegida", "Inputs of the selected output")} value={first===last?String(first):(locale === 'en' ? `${first} to ${last}` : `${first} a ${last}`)} emphasis/>
      <Readout label={tr("Conexiones entre canales", "Connections between channels")} value={fmtCount(connections)}/>
      <Readout label={tr("Pesos de la convolución", "Convolution weights")} value={fmtCount(params)}/>
      <Readout label={tr("MAC por imagen", "MACs per image")} value={fmtCount(mac)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Cada fila es un canal de salida y cada columna un canal de entrada. Una celda coloreada indica que existe un núcleo aprendido para esa pareja; la fila resaltada es la salida elegida. Los índices empiezan en cero.", "Each row is an output channel and each column an input channel. A colored cell indicates a learned kernel for that pair; the highlighted row is the selected output. Indices start at zero.")}</p>
    <svg viewBox={`0 0 290 ${matrixHeight+58}`} role="img" aria-label={(locale === 'en' ? `Connection matrix with ${inputs} inputs, ${outputs} outputs and ${g} groups` : `Matriz de conexiones con ${inputs} entradas, ${outputs} salidas y ${g} grupos`)} style={{display:'block',width:'100%',height:'auto',maxWidth:390}}>
      {Array.from({length:outputs},(_,out)=>Array.from({length:inputs},(_,input)=>{
        const og=Math.floor(out/outputPerGroup), ig=Math.floor(input/inputPerGroup), connected=og===ig;
        return <rect key={`${out}-${input}`} x={x0+input*cell} y={y0+out*cell} width={cell-0.8} height={cell-0.8} fill={connected?(og%2?'var(--viz-2)':'var(--viz-1)'):'var(--viz-surface)'} opacity={connected?0.82:1}/>;
      }))}
      <rect x={x0-2} y={y0+chosen*cell-1} width={matrixWidth+4} height={cell+1} fill="none" stroke="var(--ink)" strokeWidth="1.5"/>
      {Array.from({length:4},(_,j)=>j*4).map(i=><text key={i} x={x0+(i+.5)*cell} y="15" textAnchor="middle" fontSize="9" fill="var(--ink-2)">{i}</text>)}
      {Array.from({length:Math.ceil(outputs/4)},(_,j)=>j*4).map(i=><text key={i} x="45" y={y0+(i+.7)*cell} textAnchor="end" fontSize="9" fill="var(--ink-2)">{i}</text>)}
      <text x={x0+matrixWidth/2} y={y0+matrixHeight+21} textAnchor="middle" fontSize="12" fill="var(--ink-2)">{tr("Canales de entrada", "Input channels")}</text>
      <text x="12" y={y0+matrixHeight/2} textAnchor="middle" fontSize="12" fill="var(--ink-2)" transform={`rotate(-90 12 ${y0+matrixHeight/2})`}>{tr("Canales de salida", "Output channels")}</text>
    </svg>
    <Legend items={[{label:tr("Una conexión permitida", "An allowed connection"),color:'var(--viz-1)'},{label:tr("Grupo contiguo siguiente", "Next contiguous group"),color:'var(--viz-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Hay ", "There are ")}{inputPerGroup} {inputPerGroup === 1 ? tr("entrada", "input") : tr("entradas", "inputs")} {tr(" y ", " and ")}{outputPerGroup} {outputPerGroup === 1 ? tr("salida", "output") : tr("salidas", "outputs")} {tr(" por grupo. Cada salida combina solo las entradas de su grupo. Las celdas vacías representan conexiones ausentes, no pesos aprendidos iguales a cero.", " per group. Each output combines only inputs in its group. Empty cells represent absent connections, not learned weights equal to zero.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Sin sesgo, los pesos son k²·C", "Without bias, the weights are k²·C")}<sub>in</sub>·C<sub>out</sub>{tr("/g y los MAC por imagen son ese número multiplicado por el área de salida. Se cuentan multiplicaciones acumuladas para una imagen; se excluyen sesgo, activaciones y otras operaciones. Frente a la convolución densa con las mismas formas, quedan ", "/g and MACs per image are that number multiplied by output area. Multiply-accumulates are counted for one image; bias, activations and other operations are excluded. Compared with dense convolution of the same shapes, there remain ")}{pct(1/g,1)} {tr(" de los pesos y MAC.", " of the weights and MACs.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{g===inputs?(locale === 'en' ? `With g = Cᵢₙ each group receives one channel: this is depthwise convolution with multiplier ${multiplier}.` : `Con g = Cᵢₙ cada grupo recibe un canal: es una convolución en profundidad con multiplicador ${multiplier}.`):tr("Con g = Cᵢₙ se obtiene una convolución en profundidad; las salidas pueden tener un multiplicador por canal.", "With g = Cᵢₙ we obtain depthwise convolution; outputs can have a multiplier per channel.")} {tr(" Menos MAC no garantizan menor latencia: también importan el hardware, el acceso a memoria y los kernels.", " Fewer MACs do not guarantee lower latency: hardware, memory access and kernels also matter.")}</p>
  </Widget>;
}
