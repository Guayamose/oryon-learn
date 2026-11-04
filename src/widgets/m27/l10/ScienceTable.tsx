import { useMemo, useState } from 'react';
import { Button, Legend, Readout, Toggle, Widget, num, r2, rng, useWidth } from '@/widgets/kit';
import { enumerateAssignments, initialScience, type Unit } from './science-model';

export default function ScienceTable() {
  const [units,setUnits]=useState<Unit[]>(initialScience);
  const [assigned,setAssigned]=useState<boolean[]>(()=>Array.from({length:12},(_,i)=>i%2===0));
  const [reveal,setReveal]=useState(false),[draw,setDraw]=useState(0);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const n1=assigned.filter(Boolean).length,n0=12-n1;
  const ate=units.reduce((s,u)=>s+u.y1-u.y0,0)/units.length;
  const observed=n1&&n0?units.reduce((s,u,i)=>s+(assigned[i]?u.y1/n1:-u.y0/n0),0):null;
  const allocation=useMemo(()=>enumerateAssignments(units,n1),[units,n1]);
  const allocationMean=allocation.length?allocation.reduce((a,b)=>a+b,0)/allocation.length:null;
  const sortear=()=>{
    if(n1===0||n0===0)return;
    const next=draw+1,random=rng(271000+next),indices=Array.from({length:12},(_,i)=>i);
    for(let i=indices.length-1;i>0;i--) {const j=Math.floor(random.uniform()*(i+1));[indices[i],indices[j]]=[indices[j],indices[i]];}
    const selected=new Set(indices.slice(0,n1));setAssigned(indices.map((_,i)=>selected.has(i)));setDraw(next);
  };
  const update=(i:number,key:'y0'|'y1',value:string)=>{
    if(value.trim()==='')return;const v=Number(value);
    if(!Number.isFinite(v)||v < -50||v > 50)return;
    setUnits(old=>old.map((unit,j)=>j===i?{...unit,[key]:v}:unit));
  };
  const bins=22,min=Math.min(...allocation),max=Math.max(...allocation),pad=Math.max(.1,(max-min)*.08);
  const low=allocation.length?min-pad:0,high=allocation.length?max+pad:1;
  const counts=Array(bins).fill(0);
  for(const value of allocation)counts[Math.min(bins-1,Math.max(0,Math.floor((value-low)/(high-low)*bins)))]++;
  const height=200,left=42,right=width-15,top=12,bottom=height-31;
  const sx=(v:number)=>left+(v-low)/(high-low)*(right-left),maxCount=Math.max(1,...counts);
  return <Widget layout="bottom" hint="Edita los dos resultados potenciales, cambia la asignación y compara el sorteo completo con el ATE."
    onReset={()=>{setUnits(initialScience());setAssigned(Array.from({length:12},(_,i)=>i%2===0));setReveal(false);setDraw(0);}}
    controls={<>
      <Toggle label="Mostrar contrafactuales" checked={reveal} onChange={setReveal} />
      <Button onClick={sortear} disabled={!n1||!n0}>Sortear asignación</Button>
    </>}
    readouts={<>
      <Readout label="Tratados" value={String(n1)} />
      <Readout label="ATE de estas unidades" value={num(ate,3)} />
      <Readout label="Diferencia observada" value={observed===null?'No definida':num(observed,3)} emphasis />
      <Readout label="Media de aleatorización" value={allocationMean===null?'No definida':num(allocationMean,3)} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Cambia la asignación de cada unidad. Solo se observa Y(1) para tratadas y Y(0) para controles; activa la vista completa para editar también las celdas contrafactuales. En esta población simulada conocemos ambos resultados y podemos calcular su ATE.</p>
    <div style={{overflowX:'auto'}}>
      <table style={{width:'100%',minWidth:'17rem',borderCollapse:'collapse',fontSize:'var(--text-sm)',color:'var(--ink)'}}>
        <thead><tr><th scope="col">Unidad</th><th scope="col">Tratar</th><th scope="col">Y(0)</th><th scope="col">Y(1)</th></tr></thead>
        <tbody>{units.map((unit,i)=><tr key={i}>
          <th scope="row" style={{padding:'.18rem',textAlign:'center'}}>{i+1}</th>
          <td style={{textAlign:'center'}}><input type="checkbox" aria-label={`Tratar unidad ${i+1}`} checked={assigned[i]} onChange={()=>setAssigned(old=>old.map((v,j)=>j===i?!v:v))} /></td>
          {(['y0','y1'] as const).map((key,j)=>{
            const visible=reveal||(assigned[i]===Boolean(j));
            return <td key={key} style={{padding:'.18rem',textAlign:'center'}}>{visible?
              <input type="number" aria-label={`Y(${j}) de unidad ${i+1}`} value={unit[key]} min={-50} max={50} step="0.01" onChange={e=>update(i,key,e.target.value)} style={{width:'100%',maxWidth:'6rem',padding:'.25rem',background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:'.3rem'}} />:
              <span style={{color:'var(--ink-3)',fontSize:'var(--text-xs)'}}>oculto</span>}</td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{allocation.length>0
      ? `Se enumeran todas las asignaciones con ${n1} tratadas y ${n0} controles: ${allocation.length} posibilidades equiprobables. El sorteo usa la misma cantidad tratada y una semilla reproducible distinta en cada pulsación. La media de esta distribución coincide con el ATE de la tabla.`
      : 'Con todas las unidades en un mismo brazo hay una única asignación posible, pero falta un grupo y la diferencia de medias no está definida.'}</p>
    {allocation.length>0?<>
      <Legend items={[{label:'Asignaciones posibles',color:'var(--viz-1)',kind:'area'},{label:'ATE de la tabla',color:'var(--viz-2)',kind:'line'},{label:'Asignación actual',color:'var(--viz-3)',kind:'dash'}]} />
      <div ref={ref} style={{width:'100%',minWidth:0}}>
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Distribución exacta de diferencias de medias entre asignaciones">
          {counts.map((count,i)=>{
            const barWidth=(right-left)/bins,x=left+i*barWidth,y=bottom-count/maxCount*(bottom-top);
            return <rect key={i} x={r2(x)} y={r2(y)} width={r2(Math.max(0,barWidth-1))} height={r2(bottom-y)} fill="var(--viz-1)" opacity=".75" />;
          })}
          <line x1={r2(sx(ate))} x2={r2(sx(ate))} y1={top} y2={bottom} stroke="var(--viz-2)" strokeWidth="2" />
          {observed!==null&&<line x1={r2(sx(observed))} x2={r2(sx(observed))} y1={top} y2={bottom} stroke="var(--viz-3)" strokeWidth="2" strokeDasharray="5 3" />}
          <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)" />
          <text x={left} y={bottom+16} fontSize="10" fill="var(--ink-2)">{num(low,2)}</text>
          <text x={right} y={bottom+16} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(high,2)}</text>
        </svg>
      </div>
    </>:<p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>Deja al menos una unidad en cada grupo para definir la diferencia de medias y sortear.</p>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Datos iniciales sintéticos: para i=0,…,11, zᵢ=(i−5,5)/3, Yᵢ(0)=5+0,9zᵢ y Yᵢ(1)=Yᵢ(0)+1+0,25zᵢ, redondeados a cuatro decimales; puedes reemplazarlos. La distribución de aleatorización trata estas 12 parejas como fijas y supone que cada asignación con el mismo tamaño es igualmente probable.</p>
  </Widget>;
}
