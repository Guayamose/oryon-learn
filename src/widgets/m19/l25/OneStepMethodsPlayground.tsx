import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Segmented, Widget, num } from '@/widgets/kit';

type Study='pd'|'cm'|'ict'|'dmd';
type Budget='1'|'2'|'4'|'8';
type Entry={method:string,nfe:number,fid:number,teacher:string,cost:string};
const studies = (en: boolean): Record<Study,{title:string,url:string,note:string,entries:Entry[]}> => ({
 pd:{title:(en ? "Salimans and Ho: unconditional CIFAR-10" : 'Salimans y Ho: CIFAR-10 incondicional'),url:'https://arxiv.org/html/2202.00512',note:(en ? "Table 2 and Section 5.2. The teacher starts with 8,192 steps. Rounds down to 4 steps use 50,000 updates each, and the last two use 100,000 each. The counts begin with that trained teacher and exclude its training." : 'Tabla 2 y sección 5.2. El docente parte de 8192 pasos; las rondas hasta 4 usan 50 000 actualizaciones cada una y las dos últimas 100 000 cada una. Las actualizaciones mostradas se suman desde ese docente y no incluyen entrenarlo.'),entries:[
  {method:(en ? "Progressive distillation" : 'Destilación progresiva'),nfe:1,fid:9.12,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "750,000 distillation updates, teacher training separate" : '750 000 actualizaciones de destilación; maestro aparte')},
  {method:(en ? "Progressive distillation" : 'Destilación progresiva'),nfe:2,fid:4.51,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "650,000 distillation updates, teacher training separate" : '650 000 actualizaciones de destilación; maestro aparte')},
  {method:(en ? "Progressive distillation" : 'Destilación progresiva'),nfe:4,fid:3.00,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "550,000 distillation updates, teacher training separate" : '550 000 actualizaciones de destilación; maestro aparte')},
  {method:(en ? "Progressive distillation" : 'Destilación progresiva'),nfe:8,fid:2.57,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "500,000 distillation updates, teacher training separate" : '500 000 actualizaciones de destilación; maestro aparte')},
 ]},
 cm:{title:(en ? "Song et al.: unconditional CIFAR-10" : 'Song y colaboradores: CIFAR-10 incondicional'),url:'https://arxiv.org/html/2303.01469',note:(en ? "Table 1 and Appendix C. CD distills a pretrained EDM. CT learns without that teacher. Each uses 800,000 updates with batch size 512. The PD values come from this study’s comparison." : 'Tabla 1 y apéndice C. CD destila un EDM preentrenado; CT aprende sin ese maestro. Ambos usan 800 000 actualizaciones y lote 512 en este experimento. Los valores PD de esta tabla pertenecen a la comparación de este estudio, no a la tabla original de Salimans y Ho.'),entries:[
  {method:'Consistency distillation (CD)',nfe:1,fid:3.55,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "800,000 updates, batch size 512, teacher training separate" : '800 000 actualizaciones, lote 512; maestro aparte')},
  {method:'Consistency distillation (CD)',nfe:2,fid:2.93,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "800,000 updates, batch size 512, teacher training separate" : '800 000 actualizaciones, lote 512; maestro aparte')},
  {method:'Consistency training (CT)',nfe:1,fid:8.70,teacher:'No',cost:(en ? "800,000 updates, batch size 512" : '800 000 actualizaciones, lote 512')},
  {method:'Consistency training (CT)',nfe:2,fid:5.83,teacher:'No',cost:(en ? "800,000 updates, batch size 512" : '800 000 actualizaciones, lote 512')},
  {method:(en ? "Progressive distillation in this study" : 'Destilación progresiva, comparación del estudio'),nfe:1,fid:8.34,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "Total cost per row unspecified" : 'Coste total por fila no especificado')},
  {method:(en ? "Progressive distillation in this study" : 'Destilación progresiva, comparación del estudio'),nfe:2,fid:5.58,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "Total cost per row unspecified" : 'Coste total por fila no especificado')},
 ]},
 ict:{title:(en ? "Song and Dhariwal: unconditional CIFAR-10" : 'Song y Dhariwal: CIFAR-10 incondicional'),url:'https://arxiv.org/html/2310.14189',note:(en ? "Table 4 and Appendix B. iCT-deep doubles the baseline block count and uses 400,000 updates with batch size 1,024. Training does not distill a diffusion model. The other study panels use different architectures." : 'Tabla 4 y apéndice B: iCT-deep usa el doble de bloques que la arquitectura base, 400 000 actualizaciones y lote 1024; el entrenamiento no destila un modelo de difusión. No es una comparación controlada frente a las arquitecturas de las otras pestañas.'),entries:[
  {method:'iCT-deep',nfe:1,fid:2.51,teacher:'No',cost:(en ? "400,000 updates, batch size 1,024, deep architecture" : '400 000 actualizaciones, lote 1024; arquitectura profunda')},
  {method:'iCT-deep',nfe:2,fid:2.24,teacher:'No',cost:(en ? "400,000 updates, batch size 1,024, deep architecture" : '400 000 actualizaciones, lote 1024; arquitectura profunda')},
 ]},
 dmd:{title:(en ? "Yin et al.: class-conditional CIFAR-10" : 'Yin y colaboradores: CIFAR-10 condicional'),url:'https://openaccess.thecvf.com/content/CVPR2024/papers/Yin_One-step_Diffusion_with_Distribution_Matching_Distillation_CVPR_2024_paper.pdf',note:(en ? "Section 4.1 and Table 2. This result is class-conditional. Training uses a teacher and a second score model. The total CIFAR training budget is unavailable here." : 'Sección 4.1 y tabla 2. El resultado es condicional por clase y no debe ordenarse junto a las pestañas incondicionales. El entrenamiento incluye docente y segundo modelo de score; el presupuesto total CIFAR no se cuantifica aquí.'),entries:[
  {method:'Distribution matching distillation (DMD)',nfe:1,fid:2.66,teacher:(en ? "Yes" : 'Sí'),cost:(en ? "Teacher, generator and synthetic score model, total cost unavailable" : 'Docente, generador y score sintético; coste total no indicado aquí')},
 ]}
});
export default function OneStepMethodsPlayground({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [study,setStudy]=useState<Study>('cm'),[budget,setBudget]=useState<Budget>('2'),data=studies(en)[study],visible=data.entries.filter(item=>item.nfe<=Number(budget));
 const max=Math.max(...data.entries.map(e=>e.fid));
 return <Widget locale={locale} layout="bottom" hint={en ? "Filter by network evaluations, switch studies, and check the training cost for each result." : "Filtra por evaluaciones y cambia de estudio; mira también quién paga el entrenamiento."} onReset={()=>{setStudy('cm');setBudget('2');}} controls={<>
  <Segmented label={en ? "Study" : "Estudio"} value={study} onChange={setStudy} options={[{value:'pd',label:'PD 2022'},{value:'cm',label:'CM 2023'},{value:'ict',label:'iCT 2023'},{value:'dmd',label:'DMD 2024'}]}/>
  <Segmented label={en ? "Maximum NFE" : "NFE máximo"} value={budget} onChange={setBudget} options={(['1','2','4','8'] as Budget[]).map(value=>({value,label:value}))}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? <>Visible results</> : <>Resultados visibles</>}</span><br/><strong>{visible.length}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? <>Evaluation</> : <>Evaluación</>}</span><br/><strong>{study==='dmd'?(en ? "Class-conditional" : 'Condicional'):(en ? "Unconditional" : 'Incondicional')}</strong></div></>}>
  <p style={{fontWeight:600,margin:'0 0 .4rem'}}>{data.title}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .8rem'}}>{en ? <>Published FID. Lower scores are better by this metric. Bars share a scale within the selected study.</> : <>FID publicado, menor es mejor según esta métrica; las barras solo comparten escala dentro de la pestaña actual.</>}</p>
  <div style={{display:'grid',gap:'.6rem'}}>{visible.map((item,i)=><div key={i} style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.65rem',minWidth:0}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:'.5rem',flexWrap:'wrap'}}><strong>{item.method}</strong><strong>FID {num(item.fid,2)}</strong></div>
    <div aria-hidden="true" style={{height:6,background:'var(--surface-2)',borderRadius:4,margin:'.5rem 0',overflow:'hidden'}}><div style={{height:'100%',width:`${100*item.fid/max}%`,background:'var(--viz-1)'}}/></div>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{item.nfe} NFE · {en ? 'Teacher' : 'Maestro'}: {item.teacher} · {item.cost}</div>
  </div>)}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.8rem 0 0'}}>{data.note} <a href={data.url}>{en ? <>Primary study</> : <>Fuente primaria del estudio</>}</a>.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>One NFE counts one network evaluation. Its cost varies by architecture. Update counts likewise depend on batch size, hardware and teacher cost. FID describes one aspect of output quality. Study protocols, conditioning and architectures differ, so rankings are only meaningful within a study.</> : <>Un NFE cuenta una evaluación de red, pero no iguala arquitecturas ni coste por evaluación. Las actualizaciones tampoco igualan lotes, hardware o coste del maestro. FID no mide por sí solo cobertura, diversidad ni coste completo; protocolos, condicionamiento y arquitecturas difieren entre estudios, así que no se forma una clasificación global.</>}</p>
 </Widget>;
}
