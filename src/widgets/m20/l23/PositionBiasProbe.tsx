import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Widget,num} from '@/widgets/kit';

type Item={id:string;human:'a'|'b'|'tie';p_a_ab:number;p_a_ba:number};
type Protocol={name:string;items:Item[];requested:number};
type Judge={id:string;revision:string;protocols:Protocol[]};
type Report={source:{id:string;revision:string};quick:boolean;judges:Judge[]};
const reports=import.meta.glob<Report>('./bias-report.json',{eager:true,import:'default'});
function wilson(k:number,n:number){if(!n)return null;const z=1.95996398454,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [c-h,c+h];}
function Ready({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [j,setJ]=useState(0),[p,setP]=useState(0);const judge=data.judges[j],protocol=judge.protocols[p]??judge.protocols[0];
 const cells=[[0,0],[0,0]];let excluded=0;
 protocol.items.forEach(x=>{if(x.p_a_ab===.5||x.p_a_ba===.5){excluded++;return}cells[x.p_a_ab>.5?0:1][x.p_a_ba>.5?0:1]++});
 const n=cells.flat().reduce((a,b)=>a+b,0),good=cells[0][0]+cells[1][1],interval=wilson(good,n);
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia de juez y de protocolo; las filas y columnas conservan la identidad original de cada respuesta.")} onReset={()=>{setJ(0);setP(0)}} controls={<>
  <label>{""}{tr("Juez")}{" "}<select value={j} onChange={e=>{setJ(Number(e.target.value));setP(0)}}>{data.judges.map((x,i)=><option value={i} key={x.id}>{x.id}</option>)}</select></label>
  <label>{""}{tr("Protocolo")}{" "}<select value={p} onChange={e=>setP(Number(e.target.value))}>{judge.protocols.map((x,i)=><option value={i} key={x.name}>{tr(x.name)}</option>)}</select></label>
 </>} readouts={<><div>{""}{tr("Consistencia")}{""}<br/><strong>{n?`${num(100*good/n,1)} %`:tr("Sin datos")}</strong></div><div>{""}{tr("Pares válidos")}{""}<br/><strong>{n} / {protocol.requested}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Cada celda cuenta la respuesta original elegida al presentarla primero en A/B y después en B/A. La diagonal conserva la preferencia; las celdas fuera de ella cambian de respuesta.")}{""}</p>
  <table style={{width:'100%',borderCollapse:'collapse',textAlign:'center',color:'var(--ink)'}}><caption>{""}{tr("Elección en ambos órdenes")}{""}</caption><thead><tr><th scope="col">{""}{tr("Orden A/B")}{""}</th><th scope="col">B/A: original A</th><th scope="col">B/A: original B</th></tr></thead><tbody>{cells.map((row,i)=><tr key={i}><th scope="row">Original {i?'B':'A'}</th>{row.map((v,k)=><td key={k} style={{padding:12,background:i===k?'color-mix(in srgb, var(--viz-1) 20%, transparent)':'color-mix(in srgb, var(--viz-2) 20%, transparent)'}}>{v}</td>)}</tr>)}</tbody></table>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Preferencia por la primera posición en ambos órdenes:")}{" "}{cells[0][1]}{""}{tr("; por la segunda:")}{" "}{cells[1][0]}{""}{tr(". Empates exactos excluidos:")}{" "}{excluded}{""}{tr(". Intervalo Wilson del 95 % para consistencia:")}{" "}{interval?`${num(100*interval[0],1)}${en ? " % to " : " % a "}${num(100*interval[1],1)} %`:tr("no definido")}.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Fuente")}{" "}{data.source.id}{""}{tr(", revisión")}{" "}{data.source.revision}{""}{tr("; juez")}{" "}{judge.id}{""}{tr(", revisión")}{" "}{judge.revision}. {data.quick?tr("Prueba reducida."):tr("Ejecución completa.")} {" "}{tr("El intervalo trata los pares como independientes y no corrige selección o contaminación; omisiones y casos que no caben permanecen fuera del numerador y figuran en el denominador solicitado.")}{""}</p>
 </Widget>;
}
export default function PositionBiasProbe({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando la comparación de órdenes.")}{""}</p>;return report?.judges?.length?<Ready locale={locale} data={report}/>:<p>{""}{tr("La comparación de posiciones espera mediciones reales del laboratorio.")}{""}</p>}
