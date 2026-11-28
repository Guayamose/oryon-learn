import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Toggle, Widget, num, pct, r2, useWidth } from '@/widgets/kit';
import { ladderEnumerate, type LadderGraph, type LadderRung } from './LadderModel';

const equations:Record<LadderGraph,string>={directo:'X=U⊕Nₓ; Y=X⊕Nᵧ',confundido:'X=U⊕Nₓ; Y=(X·U)⊕Nᵧ'};
const symbols:Record<LadderRung,string>={asociacion:'P(Y=1 | X=1)',intervencion:'P(Y=1 | do(X=1))',contrafactual:'P(Y₀=1 | X=1,Y=1)'};
const questions:Record<LadderRung,[string,string]>={
  asociacion:['Entre quienes recibieron el tratamiento, ¿qué probabilidad hay de que mejoraran?','Entre los casos con X=1, ¿qué probabilidad hay de que Y=1?'],
  intervencion:['Si se asignara tratamiento a toda la población, ¿qué probabilidad habría de mejoría?','Si se fijara X=1 en toda la población, ¿qué probabilidad habría de Y=1?'],
  contrafactual:['Una persona se elige al azar entre quienes recibieron el tratamiento y mejoraron. ¿Qué probabilidad hay de que hubiera mejorado sin recibirlo?','Un caso se elige al azar entre quienes tienen X=1 e Y=1. ¿Qué probabilidad hay de que Y hubiera sido 1 si X hubiera sido 0?']
};

const questionsEn: Record<LadderRung, [string, string]> = {
  asociacion: ['Among those treated, what is the probability they improved?', 'Among cases with X=1, what is the probability that Y=1?'],
  intervencion: ['If treatment were assigned to everyone, what would be the probability of improvement?', 'If X were set to 1 for everyone, what would be the probability that Y=1?'],
  contrafactual: ['A person is selected at random among those treated who improved. What is the probability they would have improved without treatment?', 'A case is selected at random among those with X=1 and Y=1. What is the probability Y would have been 1 if X had been 0?'],
};
export default function LadderProbe({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [graph,setGraph]=useState<LadderGraph>('confundido'),[rung,setRung]=useState<LadderRung>('asociacion'),[p,setP]=useState(.4),[reveal,setReveal]=useState(false);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const result=useMemo(()=>ladderEnumerate(p,graph),[p,graph]),answer=result[rung];
  const u=width/2,x=width*.23,y=width*.77,top=30,bottom=115;
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5,margin:'.6rem 0'};
  const common=english ? `U, Nₓ and Nᵧ are independent binary variables with P(U=1)=${num(p,1)}, P(Nₓ=1)=0.2 and P(Nᵧ=1)=0.1. Equations: ${equations[graph]}. ⊕ is XOR. Changing X retains the same exogenous values.` : `U, Nₓ y Nᵧ son binarias e independientes, con P(U=1)=${num(p,1)}, P(Nₓ=1)=0.2 y P(Nᵧ=1)=0.1. Ecuaciones: ${equations[graph]}. ⊕ es XOR. Al cambiar X se conservan los mismos valores exógenos.`;
  const statements=[
    {title:english ? 'Meaningful version' : 'Versión con significado',intro:english ? 'In this fictional world, U=1 is vulnerability, X=1 is receiving treatment and Y=1 is improvement.' : 'En este mundo ficticio, U=1 es vulnerabilidad, X=1 es recibir tratamiento e Y=1 es mejorar.',question:english ? questionsEn[rung][0] : questions[rung][0]},
    {title:english ? 'Abstract version' : 'Versión abstracta',intro:english ? 'In this fictional world, U, X and Y are labels without further meaning.' : 'En este mundo ficticio, U, X e Y son etiquetas sin significado adicional.',question:english ? questionsEn[rung][1] : questions[rung][1]}
  ];
  const labels:Record<LadderRung,[string,string]>=english ? {asociacion:['Cases with X=1','Cases with X=1 and Y=1'],intervencion:['Whole population','Cases with Y=1 when X=1'],contrafactual:['Cases with X=1 and Y=1','Of those cases, Y₀=1']} : {asociacion:['Casos con X=1','Casos con X=1 e Y=1'],intervencion:['Toda la población','Casos con Y=1 al fijar X=1'],contrafactual:['Casos con X=1 e Y=1','De esos casos, Y₀=1']};
  const reset=()=>{setGraph('confundido');setRung('asociacion');setP(.4);setReveal(false);};
  return <Widget layout="bottom" onReset={reset} hint={english ? "Compare equivalent questions, then reveal the model’s calculated answer." : "Compara preguntas equivalentes, luego revela la respuesta calculada del modelo."}
    controls={<><Segmented label={english ? "Graph and mechanism" : "Grafo y mecanismo"} value={graph} onChange={setGraph} options={[{value:'directo' as const,label:english ? 'Direct' : 'Directo'},{value:'confundido' as const,label:english ? 'With U→Y' : 'Con U→Y'}]}/><Segmented label={english ? "Rung" : "Peldaño"} value={rung} onChange={setRung} options={[{value:'asociacion' as const,label:english ? 'Observe' : 'Observar'},{value:'intervencion' as const,label:english ? 'Intervene' : 'Intervenir'},{value:'contrafactual' as const,label:english ? 'Imagine' : 'Imaginar'}]}/><Slider label="P(U=1)" min={.1} max={.9} step={.1} value={p} onChange={setP}/><Toggle label={english ? "Show answer" : "Mostrar respuesta"} checked={reveal} onChange={setReveal}/></>}
    readouts={<><Readout label={english ? "Formal question" : "Pregunta formal"} value={symbols[rung]}/><Readout label={english ? "Probability" : "Probabilidad"} value={reveal?pct(answer.probability,2):(english ? 'Hidden' : 'Oculta')} emphasis/></>}>
    <p style={paragraph}>{english ? "Choose a mechanism and a rung. Both wordings contain the same model and change the labels; both have the same exact answer." : <> Elige un mecanismo y un peldaño. Los dos enunciados contienen el mismo modelo y cambian las etiquetas; ambos admiten la misma respuesta exacta.</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}><svg width="100%" height="150" viewBox={`0 0 ${width} 150`} role="img" aria-label={english ? (graph==='directo'?'Graph U to X to Y':'Graph U to X and Y, and X to Y') : graph==='directo'?'Grafo U hacia X hacia Y':'Grafo U hacia X e Y, y X hacia Y'}>
      <defs><marker id="ladder-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--ink-2)"/></marker></defs>
      <line x1={r2(u-13)} y1={top+13} x2={r2(x+13)} y2={bottom-13} stroke="var(--ink-2)" strokeWidth="2" markerEnd="url(#ladder-arrow)"/>
      <line x1={r2(x+19)} y1={bottom} x2={r2(y-19)} y2={bottom} stroke="var(--ink-2)" strokeWidth="2" markerEnd="url(#ladder-arrow)"/>
      {graph==='confundido'&&<line x1={r2(u+13)} y1={top+13} x2={r2(y-13)} y2={bottom-13} stroke="var(--ink-2)" strokeWidth="2" markerEnd="url(#ladder-arrow)"/>}
      {[{x:u,y:top,text:'U'},{x,y:bottom,text:'X'},{x:y,y:bottom,text:'Y'}].map(n=><g key={n.text}><circle cx={r2(n.x)} cy={n.y} r="17" fill="var(--surface-2)" stroke="var(--ink-2)"/><text x={r2(n.x)} y={n.y+4} textAnchor="middle" fill="var(--ink)" fontSize="12">{n.text}</text></g>)}
    </svg></div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:'.75rem'}}>
      {statements.map(s=><div key={s.title} style={{border:'1px solid var(--line)',borderRadius:8,padding:'.8rem',minWidth:0}}><strong>{s.title}</strong><p style={paragraph}>{s.intro} {common}</p><p style={{...paragraph,color:'var(--ink)'}}>{s.question}</p></div>)}
    </div>
    {reveal&&<div aria-live="polite">
      <p style={paragraph}>{english ? <>Enumerate the eight combinations of U, Nₓ and Nᵧ with their probabilities. The answer is {num(answer.numerator,5)} / {num(answer.denominator,5)} = <strong>{pct(answer.probability,2)}</strong>. {rung==='contrafactual'?'First filter factual observations; then reevaluate Y with X=0 and the same exogenous values.':rung==='intervencion'?'Intervention replaces the X equation with X=1 before evaluating Y.':'Filter observed cases with X=1.'}</> : <>Se enumeran las ocho combinaciones de U, Nₓ y Nᵧ con su probabilidad. La respuesta es {num(answer.numerator,5)} / {num(answer.denominator,5)} = <strong>{pct(answer.probability,2)}</strong>. {rung==='contrafactual'?'Primero se filtran las observaciones factuales; después se vuelve a evaluar Y con X=0 y los mismos exógenos.':rung==='intervencion'?'Al intervenir se sustituye la ecuación de X por X=1 antes de evaluar Y.':'Se filtran los casos observados con X=1.'}</>}</p>
      <div style={{display:'grid',gridTemplateColumns:'minmax(120px, 1fr) 2fr 4rem',gap:'.45rem',alignItems:'center',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>
        {([[labels[rung][0],answer.denominator,'var(--viz-1)'],[labels[rung][1],answer.numerator,'var(--viz-2)']] as const).map(([label,value,color])=><div key={label} style={{display:'contents'}}><span>{label}</span><span style={{background:'var(--surface-2)',height:10,borderRadius:6}}><span style={{display:'block',width:`${Math.max(0,Math.min(100,value*100))}%`,height:10,borderRadius:6,background:color}}/></span><span>{pct(value,1)}</span></div>)}
      </div>
      <Legend items={[{label:english ? 'Conditioning mass or population' : 'Masa condicionante o población',color:'var(--viz-1)',kind:'area'},{label:english ? 'Mass also satisfying the question' : 'Masa que además satisface la pregunta',color:'var(--viz-2)',kind:'area'}]}/>
    </div>}
    <p style={paragraph}>{english ? "The direct graph removes U→Y; the other includes confounding and changes the effect of X by U. An observational distribution alone is insufficient for the counterfactual: structural equations and all exogenous distributions are also given here." : <> El grafo directo elimina U→Y; el otro incluye confusión y modifica el efecto de X según U. Para el contrafactual no basta con una distribución observacional: aquí se dan también las ecuaciones estructurales y la distribución de todos los exógenos.</>}</p>
    <p style={paragraph}>{english ? 'The two questions can be sent to a local model outside this figure. Different answers reveal wording sensitivity, but alone do not prove memory or training contamination. This example contains no LLM responses. See ' : 'Las dos preguntas pueden enviarse a un modelo local fuera de esta figura. Una diferencia entre respuestas revela sensibilidad al enunciado, pero por sí sola no prueba memoria ni demuestra contaminación del entrenamiento. Este ejemplo no contiene respuestas de ningún LLM. Véase '}<a href="https://arxiv.org/abs/2312.04350" target="_blank" rel="noreferrer">CLadder</a>.</p>
  </Widget>;
}
