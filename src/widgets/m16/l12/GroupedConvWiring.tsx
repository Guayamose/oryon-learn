import { useState } from 'react';
import { Legend, Readout, Segmented, Select, Slider, Widget, fmtCount, pct } from '@/widgets/kit';

type Group = '1' | '2' | '4' | '8' | '16';
type Multiplier = '1' | '2';
const inputs = 16;

export default function GroupedConvWiring() {
  const [groups,setGroups]=useState<Group>('4'), [multiplier,setMultiplier]=useState<Multiplier>('1');
  const [kernel,setKernel]=useState(3), [side,setSide]=useState(16), [selected,setSelected]=useState(0);
  const g=Number(groups), outputs=inputs*Number(multiplier), chosen=Math.min(selected,outputs-1);
  const inputPerGroup=inputs/g, outputPerGroup=outputs/g;
  const chosenGroup=Math.floor(chosen/outputPerGroup);
  const first=chosenGroup*inputPerGroup, last=first+inputPerGroup-1;
  const connections=inputs*outputs/g, params=connections*kernel*kernel, mac=params*side*side;
  const cell=12, x0=51, y0=22, matrixWidth=cell*inputs, matrixHeight=cell*outputs;
  const reset=()=>{setGroups('4');setMultiplier('1');setKernel(3);setSide(16);setSelected(0);};
  return <Widget layout="bottom" hint="Selecciona una salida y descubre qué entradas puede mezclar." onReset={reset}
    controls={<>
      <Select<Group> label="Grupos" value={groups} onChange={setGroups} options={(['1','2','4','8','16'] as Group[]).map(value=>({value,label:value}))}/>
      <Segmented<Multiplier> label="Canales de salida" value={multiplier} onChange={v=>{setMultiplier(v);setSelected(0);}} options={[{value:'1',label:'16'}, {value:'2',label:'32'}]}/>
      <Select<'1'|'3'|'5'> label="Lado del núcleo" value={String(kernel) as '1'|'3'|'5'} onChange={v=>setKernel(Number(v))} options={[{value:'1',label:'1×1'}, {value:'3',label:'3×3'}, {value:'5',label:'5×5'}]}/>
      <Segmented<'8'|'16'|'32'> label="Lado espacial de salida" value={String(side) as '8'|'16'|'32'} onChange={v=>setSide(Number(v))} options={[{value:'8',label:'8'},{value:'16',label:'16'},{value:'32',label:'32'}]}/>
      <Slider label="Canal de salida, desde cero" min={0} max={outputs-1} step={1} value={chosen} onChange={setSelected}/>
    </>}
    readouts={<>
      <Readout label="Entradas de la salida elegida" value={first===last?String(first):`${first} a ${last}`} emphasis/>
      <Readout label="Conexiones entre canales" value={fmtCount(connections)}/>
      <Readout label="Pesos de la convolución" value={fmtCount(params)}/>
      <Readout label="MAC por imagen" value={fmtCount(mac)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Cada fila es un canal de salida y cada columna un canal de entrada. Una celda coloreada indica que existe un núcleo aprendido para esa pareja; la fila resaltada es la salida elegida. Los índices empiezan en cero.</p>
    <svg viewBox={`0 0 290 ${matrixHeight+58}`} role="img" aria-label={`Matriz de conexiones con ${inputs} entradas, ${outputs} salidas y ${g} grupos`} style={{display:'block',width:'100%',height:'auto',maxWidth:390}}>
      {Array.from({length:outputs},(_,out)=>Array.from({length:inputs},(_,input)=>{
        const og=Math.floor(out/outputPerGroup), ig=Math.floor(input/inputPerGroup), connected=og===ig;
        return <rect key={`${out}-${input}`} x={x0+input*cell} y={y0+out*cell} width={cell-0.8} height={cell-0.8} fill={connected?(og%2?'var(--viz-2)':'var(--viz-1)'):'var(--viz-surface)'} opacity={connected?0.82:1}/>;
      }))}
      <rect x={x0-2} y={y0+chosen*cell-1} width={matrixWidth+4} height={cell+1} fill="none" stroke="var(--ink)" strokeWidth="1.5"/>
      {Array.from({length:4},(_,j)=>j*4).map(i=><text key={i} x={x0+(i+.5)*cell} y="15" textAnchor="middle" fontSize="9" fill="var(--ink-2)">{i}</text>)}
      {Array.from({length:Math.ceil(outputs/4)},(_,j)=>j*4).map(i=><text key={i} x="45" y={y0+(i+.7)*cell} textAnchor="end" fontSize="9" fill="var(--ink-2)">{i}</text>)}
      <text x={x0+matrixWidth/2} y={y0+matrixHeight+21} textAnchor="middle" fontSize="12" fill="var(--ink-2)">Canales de entrada</text>
      <text x="12" y={y0+matrixHeight/2} textAnchor="middle" fontSize="12" fill="var(--ink-2)" transform={`rotate(-90 12 ${y0+matrixHeight/2})`}>Canales de salida</text>
    </svg>
    <Legend items={[{label:'Una conexión permitida',color:'var(--viz-1)'},{label:'Grupo contiguo siguiente',color:'var(--viz-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Hay {inputPerGroup} {inputPerGroup === 1 ? 'entrada' : 'entradas'} y {outputPerGroup} {outputPerGroup === 1 ? 'salida' : 'salidas'} por grupo. Cada salida combina solo las entradas de su grupo. Las celdas vacías representan conexiones ausentes, no pesos aprendidos iguales a cero.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Sin sesgo, los pesos son k²·C<sub>in</sub>·C<sub>out</sub>/g y los MAC por imagen son ese número multiplicado por el área de salida. Se cuentan multiplicaciones acumuladas para una imagen; se excluyen sesgo, activaciones y otras operaciones. Frente a la convolución densa con las mismas formas, quedan {pct(1/g,1)} de los pesos y MAC.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{g===inputs?`Con g = Cᵢₙ cada grupo recibe un canal: es una convolución en profundidad con multiplicador ${multiplier}.`:'Con g = Cᵢₙ se obtiene una convolución en profundidad; las salidas pueden tener un multiplicador por canal.'} Menos MAC no garantizan menor latencia: también importan el hardware, el acceso a memoria y los kernels.</p>
  </Widget>;
}
