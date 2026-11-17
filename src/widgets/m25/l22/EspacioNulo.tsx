import { useMemo,useState } from 'react';
import { Widget, Segmented, Toggle, Readout } from '@/widgets/kit';
type Group='c4'|'d4'|'s3'|'so2';type Rep='trivial'|'natural'|'doble';type M=number[][];
const R:M=[[0,-1],[1,0]],S:M=[[1,0],[0,-1]],P:M=[[0,0,1],[1,0,0],[0,1,0]],T:M=[[0,1,0],[1,0,0],[0,0,1]];
const duplicate=(a:M,c:number)=>Array.from({length:a.length*c},(_,i)=>Array.from({length:a.length*c},(_,j)=>Math.floor(i/a.length)===Math.floor(j/a.length)?a[i%a.length][j%a.length]:0));
function constraints(a:M,b:M){const n=a.length,m=b.length,rows:M=[];for(let j=0;j<n;j++)for(let i=0;i<m;i++){const row=Array(m*n).fill(0);for(let k=0;k<n;k++)row[k*m+i]+=a[k][j];for(let k=0;k<m;k++)row[j*m+k]-=b[i][k];rows.push(row);}return rows;}
// Autovalores y vectores de AᵀA mediante rotaciones de Jacobi para matrices pequeñas.
function eigSym(input:M){const a=input.map(row=>row.slice()),n=a.length,v=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>Number(i===j)));for(let iter=0;iter<100*n*n;iter++){
 let p=0,q=1,best=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(a[i][j])>best){best=Math.abs(a[i][j]);p=i;q=j;}if(best<1e-12)break;
 const tau=(a[q][q]-a[p][p])/(2*a[p][q]),t=(tau>=0?1:-1)/(Math.abs(tau)+Math.sqrt(1+tau*tau)),c=1/Math.sqrt(1+t*t),s=t*c,app=a[p][p],aqq=a[q][q],apq=a[p][q];
 for(let k=0;k<n;k++)if(k!==p&&k!==q){const akp=a[k][p],akq=a[k][q];a[k][p]=a[p][k]=c*akp-s*akq;a[k][q]=a[q][k]=s*akp+c*akq;}
 a[p][p]=c*c*app-2*s*c*apq+s*s*aqq;a[q][q]=s*s*app+2*s*c*apq+c*c*aqq;a[p][q]=a[q][p]=0;
 for(let k=0;k<n;k++){const vp=v[k][p],vq=v[k][q];v[k][p]=c*vp-s*vq;v[k][q]=s*vp+c*vq;}
 }return Array.from({length:n},(_,i)=>({value:Math.max(0,a[i][i]),vector:v.map(row=>row[i])})).sort((x,y)=>x.value-y.value);}
function solve(group:Group,input:Rep,output:Rep,extra:boolean){const first=group==='s3'?P:R,second=group==='s3'?T:S;
 const rep=(a:M,kind:Rep,infinitesimal:boolean):M=>kind==='trivial'?[[infinitesimal?0:1]]:duplicate(a,kind==='doble'?2:1);
 const ain=rep(first,input,group==='so2'),aout=rep(first,output,group==='so2'),n=ain.length,m=aout.length;
 let rows=constraints(ain,aout);if(extra)rows=rows.concat(constraints(rep(second,input,false),rep(second,output,false)));
 const dim=m*n,gram=Array.from({length:dim},()=>Array(dim).fill(0));for(const row of rows)for(let i=0;i<dim;i++)for(let j=0;j<dim;j++)gram[i][j]+=row[i]*row[j];
 const eigen=eigSym(gram),max=Math.sqrt(eigen[eigen.length-1].value),tol=1e-7*Math.max(1,max),basis=eigen.filter(e=>Math.sqrt(e.value)<tol).map(e=>Array.from({length:m},(_,i)=>Array.from({length:n},(_,j)=>e.vector[j*m+i])));
 return {basis,singular:eigen.map(e=>Math.sqrt(e.value)).reverse(),tol,m,n};}
export default function EspacioNulo(){const [group,setGroup]=useState<Group>('c4'),[input,setInput]=useState<Rep>('natural'),[output,setOutput]=useState<Rep>('natural'),[extra,setExtra]=useState(false);
 const data=useMemo(()=>solve(group,input,output,extra),[group,input,output,extra]);function select(g:Group){setGroup(g);setExtra(g==='d4');}
 const extraName=group==='s3'?'Añadir transposición':'Añadir reflexión';const effective=group==='s3'?(extra?'S₃':'C₃'):group==='so2'?(extra?'O(2)':'SO(2)'):(extra?'D₄':'C₄');
 return <Widget hint="Elige las representaciones de entrada y salida por separado y compara el núcleo al añadir un generador." onReset={()=>{setGroup('c4');setInput('natural');setOutput('natural');setExtra(false);}}
 controls={<><Segmented label="Grupo" value={group} onChange={select} options={[{value:'c4',label:'C₄'},{value:'d4',label:'D₄'},{value:'s3',label:'S₃'},{value:'so2',label:'SO(2)'}]}/><Segmented label="Representación de entrada" value={input} onChange={setInput} options={[{value:'trivial',label:'Trivial'},{value:'natural',label:'Natural'},{value:'doble',label:'Dos copias'}]}/><Segmented label="Representación de salida" value={output} onChange={setOutput} options={[{value:'trivial',label:'Trivial'},{value:'natural',label:'Natural'},{value:'doble',label:'Dos copias'}]}/><Toggle label={extraName} checked={extra} onChange={setExtra}/></>}
 readouts={<><Readout label="Grupo generado" value={effective}/><Readout label="Dimensión del núcleo" value={String(data.basis.length)}/><Readout label="Forma de W" value={`${data.m} × ${data.n}`}/><Readout label="Umbral" value={data.tol.toExponential(1)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p>{group==='so2'?'Generador infinitesimal J; añadir reflexión impone O(2).':'Generador de giro o ciclo; el control añade un generador discreto.'} La representación natural de S₃ permuta tres coordenadas; para C₄ y SO(2) actúa sobre vectores del plano. La trivial es escalar.</p><p><strong>Valores singulares:</strong> {data.singular.map(x=>x.toFixed(4)).join(' · ')}</p>{data.basis.length===0&&<p>No hay entrelazadores no nulos para esta pareja.</p>}<div style={{display:'flex',flexWrap:'wrap',gap:'1rem'}}>{data.basis.map((matrix,k)=><div key={k}><strong>Base {k+1}</strong><table style={{textAlign:'center',borderCollapse:'collapse'}}><tbody>{matrix.map((row,i)=><tr key={i}>{row.map((x,j)=><td key={j} style={{padding:'.3rem',background:`color-mix(in srgb, var(${x<0?'--viz-2':'--viz-1'}) ${Math.round(Math.abs(x)*45)}%, var(--viz-surface))`}}>{x.toFixed(2)}</td>)}</tr>)}</tbody></table></div>)}</div><p style={{color:'var(--ink-2)'}}>Se diagonaliza AᵀA para obtener estas singularidades y vectores, una técnica ilustrativa que pierde precisión cerca de cero. Para problemas reales usa SVD de A y una tolerancia relativa al espectro. Las bases pueden girar dentro del núcleo sin cambiar el espacio.</p></div>
 </Widget>;
}
