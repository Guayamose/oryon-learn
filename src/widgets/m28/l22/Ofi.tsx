import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {random} from './random';
function corr2(a:number[],b:number[]){const am=a.reduce((x,y)=>x+y)/a.length,bm=b.reduce((x,y)=>x+y)/b.length;const cov=a.reduce((s,v,i)=>s+(v-am)*(b[i]-bm),0);return cov**2/(a.reduce((s,v)=>s+(v-am)**2,0)*b.reduce((s,v)=>s+(v-bm)**2,0))}
export default function Ofi(){
 const [depth,setDepth]=useState(2);const base=useMemo(()=>{const r=random(282201);return Array.from({length:80},()=>({trade:r.n(),other:r.n(),noise:r.n()}))},[]);
 const data=base.map(d=>({ofi:d.trade+d.other,trade:d.trade,move:(d.trade+d.other)/depth+.3*d.noise})), xs=data.map(x=>x.ofi),ys=data.map(x=>x.move),rOfi=corr2(xs,ys),rTrade=corr2(data.map(x=>x.trade),ys);
 const limx=Math.max(...xs.map(Math.abs))*1.1;
 const xm=xs.reduce((a,b)=>a+b)/xs.length,ym=ys.reduce((a,b)=>a+b)/ys.length,slope=xs.reduce((s,v,i)=>s+(v-xm)*(ys[i]-ym),0)/xs.reduce((s,v)=>s+(v-xm)**2,0),inter=ym-slope*xm;
 const limy=Math.max(...ys.map(Math.abs),Math.abs(inter-slope*limx),Math.abs(inter+slope*limx))*1.05;const x=(v:number)=>r2(250+200*v/limx),y=(v:number)=>r2(145-110*v/limy);
 return <Widget layout="bottom" hint="Cambia la profundidad. El modelo de esta figura impone relación lineal y ruido: no es evidencia empírica." onReset={()=>setDepth(2)} controls={<Slider label="Profundidad relativa" value={depth} min={.5} max={5} step={.1} onChange={setDepth} format={v=>num(v,1)}/>} readouts={<><Readout label="Pendiente estimada" value={num(slope,3)}/><Readout label="R² con OFI" value={num(rOfi,3)}/><Readout label="R² con volumen firmado" value={num(rTrade,3)}/></>}>
 <p>80 intervalos sintéticos: OFI = flujo de transacciones + otros cambios del mejor nivel; Δmedio = OFI / profundidad + ruido independiente. El resultado sigue estas ecuaciones por construcción.</p>
 <svg viewBox="0 0 500 300" style={{width:'100%',maxWidth:600}} role="img" aria-label={`Nube simulada OFI y cambio de medio, pendiente ${num(slope,3)}`}><line x1="50" x2="450" y1="145" y2="145" stroke="var(--line-strong)"/><line x1="250" x2="250" y1="35" y2="255" stroke="var(--line-strong)"/>{data.map((v,i)=><circle key={i} cx={x(v.ofi)} cy={y(v.move)} r="3.2" fill="var(--viz-1)"/>)}<line x1={x(-limx)} y1={y(inter-slope*limx)} x2={x(limx)} y2={y(inter+slope*limx)} stroke="var(--viz-2)" strokeWidth="3"/><text x="250" y="290" textAnchor="middle" fill="var(--ink-2)" fontSize="15">OFI</text><text x="10" y="20" fill="var(--ink-2)" fontSize="15">Cambio del medio</text><text x="50" y="277" fill="var(--ink-2)" fontSize="13">−{num(limx,1)}</text><text x="450" y="277" textAnchor="end" fill="var(--ink-2)" fontSize="13">{num(limx,1)}</text><text x="245" y="40" textAnchor="end" fill="var(--ink-2)" fontSize="13">{num(limy,1)}</text></svg>
 <p>La escala vertical se adapta a cada profundidad. La relación contemporánea no demuestra que el OFI prediga el siguiente intervalo ni que una orden cause por sí sola el cambio.</p>
 </Widget>;
}
