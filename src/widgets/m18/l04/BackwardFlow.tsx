import {Widget,Player,useStepper,Readout} from '@/widgets/kit';
import type { Locale } from '@/lib/i18n';
const q=[[1,0],[0,1],[1,1],[-1,1]], k=[[.3,1],[1,0],[-1,.5],[.5,-1]], v=[[1,0],[0,1],[-1,1],[1,-1]], go=[[1,.2],[-.3,.7],[.2,-1],[.5,.1]];
const transpose=(a:number[][])=>a[0].map((_,i)=>a.map(r=>r[i]));
const mm=(a:number[][],b:number[][])=>a.map(r=>transpose(b).map(c=>r.reduce((s,x,i)=>s+x*c[i],0)));
const s=mm(q,transpose(k)).map(row=>row.map(x=>x/Math.sqrt(2)));
const p=s.map(row=>{const m=Math.max(...row),e=row.map(x=>Math.exp(x-m)),z=e.reduce((a,b)=>a+b,0);return e.map(x=>x/z)});
const dv=mm(transpose(p),go), dp=mm(go,transpose(v));
const ds=p.map((row,i)=>{const dot=row.reduce((a,x,j)=>a+x*dp[i][j],0);return row.map((x,j)=>x*(dp[i][j]-dot));});
const dq=mm(ds,k).map(row=>row.map(x=>x/Math.sqrt(2))),dk=mm(transpose(ds),q).map(row=>row.map(x=>x/Math.sqrt(2)));
const matrices=[go,dv,dp,ds,dq,dk]; const names=['dO','dV','dP','dS','dQ','dK']; const formulas=['Gradiente recibido','Pᵀ dO','dO Vᵀ','P ⊙ (dP - rowsum(P ⊙ dP))','dS K / √d','dSᵀ Q / √d'];
/** Recorrido de los VJP con un ejemplo numérico definido en el propio componente. */
export default function BackwardFlow({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const stepper=useStepper(6,{interval:700});
 const step=stepper.step;
 const a=matrices[step],max=Math.max(...a.flat().map(Math.abs))||1;
 return <Widget
   hint={en ? 'Step backward through the graph and compare the matrix shapes.' : 'Avanza por el grafo hacia atrás y compara las formas de las matrices.'}
   onReset={stepper.reset}
   controls={<Player stepper={stepper} label={n => en ? `step ${n+1} of 6` : `paso ${n+1} de 6`} />}
   readouts={<>
     <Readout label={en ? 'Node' : 'Nodo'} value={names[step]} />
     <Readout label={en ? 'Shape' : 'Forma'} value={`${a.length} × ${a[0].length}`} />
   </>}>
 <p style={{color:'var(--ink-2)',padding:'0 .5rem'}}>{names[step]} = {en && step === 0 ? 'Incoming gradient' : formulas[step]}</p>
 <div style={{display:'grid',gridTemplateColumns:`repeat(${a[0].length},minmax(0,1fr))`,gap:3,padding:'.5rem'}}>{a.flatMap((row,i)=>row.map((x,j)=><span key={`${i}-${j}`} style={{padding:'.5rem',textAlign:'center',fontSize:'.8rem',color:'var(--ink)',background:`color-mix(in srgb, var(${x<0?'--viz-8':'--viz-1'}) ${Math.round(10+45*Math.abs(x)/max)}%, var(--viz-surface))`}}>{x.toFixed(3)}</span>))}</div>
 </Widget>;
}
