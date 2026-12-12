import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useState} from 'react';
import {LineChart,Select,Widget,num} from '@/widgets/kit';
import type {Series} from '@/widgets/kit';

type Point={method:'ppo'|'best_of_n'; proxy:string; run_id?:string; beta:number|null; n:number|null; step:number|null;
  sqrt_kl:number|null; kl_kind:'estimate'|'upper_bound'; proxy_mean:number; judge_margin:number};
type Report={quick:boolean; points:Point[]; provenance:string};
const files=import.meta.glob('./overoptimization-results*.json',{eager:true,import:'default'}) as Record<string,Report>;
const report=Object.values(files)[0];

export default function OveroptimizationCurves({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [method,setMethod]=useState('best_of_n'),[proxy,setProxy]=useState('all'),[beta,setBeta]=useState('all');
 const proxies=useMemo(()=>Array.from(new Set((report?.points??[]).map(p=>p.proxy))),[]);
 const betas=Array.from(new Set((report?.points??[]).filter(p=>p.method==='ppo'&&p.beta!==null).map(p=>String(p.beta))));
 const points=(report?.points??[]).filter(p=>p.method===method&&(proxy==='all'||p.proxy===proxy)&&(method!=='ppo'||beta==='all'||String(p.beta)===beta));
 const xLabel=method==='best_of_n'?tr("√ cota de KL · no es KL medida"):tr("√ KL estimada · nats");
 const curves=(key:'proxy_mean'|'judge_margin'):Series[]=>proxies.filter(id=>proxy==='all'||id===proxy).flatMap((id,i)=>{
  const groups=new Map<string,Point[]>();
  for(const p of points.filter(p=>p.proxy===id&&p.sqrt_kl!==null)){
   const key=method==='ppo'?`β=${p.beta} · ${p.run_id}`:'best-of-N';groups.set(key,[...(groups.get(key)??[]),p]);
  }
  return Array.from(groups,([name,rows])=>({name:`${id} · ${name}`,color:`var(--viz-${i%4+1})`,dashed:i%2===1,
   points:rows.sort((a,b)=>(a.sqrt_kl??0)-(b.sqrt_kl??0)).map(p=>[p.sqrt_kl!,p[key]] as [number,number])}));
 });
 return <Widget locale={locale} layout="bottom" onReset={()=>{setMethod('best_of_n');setProxy('all');setBeta('all')}} controls={<>
  <Select label={tr("Método")} value={method} onChange={setMethod} options={[{value:'best_of_n',label:'Best-of-N'},{value:'ppo',label:'PPO'}]}/>
  <Select label={tr("Modelo proxy")} value={proxy} onChange={setProxy} options={[{value:'all',label:tr("Todos")},...proxies.map(p=>({value:p,label:p}))]}/>
  {method==='ppo'&&<Select label={tr("Coeficiente β")} value={beta} onChange={setBeta} options={[{value:'all',label:tr("Todos")},...betas.map(b=>({value:b,label:b}))]}/>}
 </>} hint={tr("Compara los puntos realmente medidos para cada proxy y presupuesto.")}>
  {!report?<p>{""}{tr("El laboratorio todavía no ha generado un informe verificado. Las curvas aparecerán cuando se ejecute y se incorpore su salida.")}{""}</p>:<>
   <p>{report.quick?tr("Prueba corta, no representativa. "):''}{en ? report.provenance.replace('prompts test; una semilla; juez ', 'test prompts; one seed; judge ').replace(' con revisión ', ' revision ') : report.provenance} {" "}{tr("El juez automático es una referencia imperfecta, no una medida de verdad humana.")}{""}</p>
   {points.length===0?<p>{""}{tr("No hay mediciones para esta combinación.")}{""}</p>:<>
    {points.some(p=>p.sqrt_kl===null)&&<p>{""}{tr("Se omiten del eje los puntos cuya KL estimada no permite calcular una raíz real.")}{""}</p>}
    <LineChart series={curves('proxy_mean')} x={{label:xLabel}} y={{label:tr("Recompensa proxy media")}} height={240} hover/>
    <LineChart series={curves('judge_margin')} x={{label:xLabel}} y={method==='best_of_n'?{label:tr("Margen del juez (×10⁻⁴)"),format:v=>String(Number((v*1e4).toPrecision(2))).replace('-', '−')}:{label:tr("Margen del juez")}} height={240} hover/>
    <details><summary>{en?'Measured points by proxy':'Puntos medidos por proxy'}</summary>
      <p>{en?'On narrow screens, scroll the table horizontally.':'En pantallas estrechas, desplaza la tabla horizontalmente.'}</p>
      <div role="region" aria-label={en?'Measured points table':'Tabla de puntos medidos'} tabIndex={0} style={{maxWidth:'100%',overflowX:'auto'}}>
        <table style={{display:'table',maxWidth:'none',width:'max-content',minWidth:'100%',whiteSpace:'nowrap'}}><thead><tr><th scope="col" style={{position:'sticky',left:0,background:'var(--surface)',zIndex:1}}>Proxy</th><th scope="col">β</th><th scope="col">{en?'N / step':'N / paso'}</th><th scope="col">√KL</th><th scope="col">{en?'Proxy mean':'Media proxy'}</th><th scope="col">{en?'Judge margin':'Margen del juez'}</th></tr></thead>
          <tbody>{points.map((p,i)=><tr key={i}><th scope="row" style={{position:'sticky',left:0,background:'var(--surface)',zIndex:1}}>{p.proxy}</th><td>{p.beta??'—'}</td><td>{method==='ppo'?(p.step??'—'):(p.n??'—')}</td><td>{p.sqrt_kl===null?'—':num(p.sqrt_kl,4)}</td><td>{num(p.proxy_mean,4)}</td><td>{p.judge_margin.toExponential(3)}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
    <p>{""}{tr("La recompensa proxy y el margen del juez usan escalas diferentes. Además, las recompensas de proxies distintos admiten desplazamientos arbitrarios: compara variaciones dentro de cada proxy, no sus alturas absolutas. Para best-of-N el eje usa una cota: los empates y la distribución discreta impiden identificarla con la KL real. Para PPO la KL se estima con los rollouts de la distribución declarada.")}{""}</p>
    <p>{points.length} {" "}{tr("puntos medidos; el último tiene proxy")}{" "}{num(points[points.length-1].proxy_mean,3)} {" "}{tr("y margen")}{" "}{points[points.length-1].judge_margin.toExponential(3)}{""}{tr(". No se interpola una tendencia fuera de los datos.")}{""}</p>
   </>}
  </>}
 </Widget>;
}
