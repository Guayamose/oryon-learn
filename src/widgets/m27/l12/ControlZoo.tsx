import { useMemo, useState } from 'react';
import { Legend, Readout, Select, Slider, Toggle, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

type Kind='confounder'|'mediator'|'collider'|'instrument'|'precision'|'proxy'|'descendant'|'mbias';
type Vec=number[];
type Spec={x:Vec;y:Vec;z:Vec;truth:number;formula:string;explanation:string};
type Experiment={unadjusted:number[];adjusted:number[];population:number[]};
type Moments=number[][];
const N=180,REPS=250,SEED=271202;
const A=[1,0,0,0,0],B=[0,1,0,0,0],EX=[0,0,1,0,0],EY=[0,0,0,1,0],EZ=[0,0,0,0,1];
const add=(...vectors:Vec[])=>A.map((_,i)=>vectors.reduce((s,v)=>s+v[i],0));
const mul=(k:number,v:Vec)=>v.map(x=>k*x);
const dot=(a:Vec,b:Vec)=>a.reduce((s,v,i)=>s+v*b[i],0);
const mean=(values:number[])=>values.reduce((s,x)=>s+x,0)/values.length;

/** Cada vector describe una combinación de cinco ruidos normales independientes. */
export function zooSpec(kind:Kind,hidden:number):Spec {
  let x:Vec,y:Vec,z:Vec,truth=1,formula='',explanation='';
  switch(kind) {
    case 'confounder':
      z=A;x=add(mul(.8,A),EX);y=add(x,mul(.8,A),EY);
      formula='Z=A; X=0,8A+Eₓ; Y=X+0,8A+Eᵧ.';
      explanation='Z es una causa común observada. Ajustarlo bloquea el camino trasero.';break;
    case 'mediator':
      x=A;z=add(mul(.8,x),EZ);y=add(mul(.4,x),mul(.8,z),EY);truth=1.04;
      formula='X=A; Z=0,8X+E𝓏; Y=0,4X+0,8Z+Eᵧ.';
      explanation='Z media parte del efecto. Ajustarlo estima aquí el efecto directo, no el total.';break;
    case 'collider':
      x=A;y=add(x,EY);z=add(x,y,EZ);
      formula='X=A; Y=X+Eᵧ; Z=X+Y+E𝓏.';
      explanation='Z es colisionador de X e Y. Condicionarlo abre una asociación espuria.';break;
    case 'instrument':
      z=A;x=add(mul(.8,z),mul(hidden,B),EX);y=add(x,mul(hidden,B),EY);
      formula=`Z=A; X=0,8Z+${num(hidden,2)}B+Eₓ; Y=X+${num(hidden,2)}B+Eᵧ.`;
      explanation='Z afecta a X y no a Y directamente. Por sí solo no sesga; si B confunde, controlar Z puede amplificar ese sesgo.';break;
    case 'precision':
      z=A;x=EX;y=add(x,mul(1.2,z),EY);
      formula='Z=A; X=Eₓ; Y=X+1,2Z+Eᵧ.';
      explanation='Z predice Y y es independiente de X. Puede mejorar precisión sin eliminar confusión.';break;
    case 'proxy':
      z=add(A,mul(.8,B));x=add(mul(.8,A),EX);y=add(x,mul(.8,A),EY);
      formula='Z=A+0,8B; X=0,8A+Eₓ; Y=X+0,8A+Eᵧ.';
      explanation='Z mide con ruido el confusor oculto A. Puede reducir el sesgo, pero no bloquearlo por completo.';break;
    case 'descendant':
      x=A;y=add(x,EY);z=add(y,EZ);
      formula='X=A; Y=X+Eᵧ; Z=Y+E𝓏.';
      explanation='Z desciende del resultado: ajustar por él usa información posterior e introduce sesgo.';break;
    case 'mbias':
      x=add(mul(.8,A),EX);y=add(x,mul(.8,B),EY);z=add(mul(.8,A),mul(.8,B),EZ);
      formula='X=0,8A+Eₓ; Y=X+0,8B+Eᵧ; Z=0,8A+0,8B+E𝓏.';
      explanation='A y B son independientes. Z es un colisionador previo que abre el camino X←A→Z←B→Y.';break;
  }
  return {x,y,z,truth,formula,explanation};
}

/** Límite de la pendiente ajustada y sin ajustar bajo el modelo gaussiano. */
export function zooPopulation(spec:Spec):number[] {
  const xx=dot(spec.x,spec.x),xy=dot(spec.x,spec.y),xz=dot(spec.x,spec.z),zz=dot(spec.z,spec.z),zy=dot(spec.z,spec.y);
  return [xy/xx,(xy-xz*zy/zz)/(xx-xz*xz/zz)];
}

/** Resume cada réplica con los productos centrados de sus cinco perturbaciones. */
export function zooSampleMoments():Moments {
  const random=rng(SEED), moments:Moments=[];
  for(let rep=0;rep<REPS;rep++) {
    const sum=Array(5).fill(0),cross=Array(25).fill(0);
    for(let i=0;i<N;i++) {
      const e=A.map(()=>random.normal());
      for(let j=0;j<5;j++) {
        sum[j]+=e[j];
        for(let k=0;k<=j;k++) cross[j*5+k]+=e[j]*e[k];
      }
    }
    for(let j=0;j<5;j++) for(let k=0;k<=j;k++) {
      const value=cross[j*5+k]-sum[j]*sum[k]/N;
      cross[j*5+k]=value;cross[k*5+j]=value;
    }
    moments.push(cross);
  }
  return moments;
}

/** Las dos regresiones usan las mismas muestras de una simulación reproducible. */
export function zooExperiment(kind:Kind,hidden:number,moments:Moments=zooSampleMoments()):Experiment {
  const spec=zooSpec(kind,hidden),unadjusted:number[]=[],adjusted:number[]=[];
  for(const matrix of moments) {
    const covariance=(a:Vec,b:Vec)=>{
      let total=0;
      for(let j=0;j<5;j++) for(let k=0;k<5;k++) total+=a[j]*matrix[j*5+k]*b[k];
      return total;
    };
    const xx=covariance(spec.x,spec.x),xy=covariance(spec.x,spec.y),xz=covariance(spec.x,spec.z),zy=covariance(spec.z,spec.y),zz=covariance(spec.z,spec.z);
    unadjusted.push(xy/xx);
    adjusted.push((xy-xz*zy/zz)/(xx-xz*xz/zz));
  }
  return {unadjusted,adjusted,population:zooPopulation(spec)};
}

const OPTIONS:[Kind,string][]=[['confounder','Confusor'],['mediator','Mediador'],['collider','Colisionador'],['instrument','Instrumento'],['precision','Predictor de precisión'],['proxy','Proxy de confusor'],['descendant','Descendiente del resultado'],['mbias','Colisionador previo: M-bias']];

/** Compara sesgo y varianza al incluir ocho controles causales distintos. */
export default function ControlZoo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind,setKind]=useState<Kind>('confounder'),[adjust,setAdjust]=useState(false),[hidden,setHidden]=useState(0);
  const [ref,width]=useWidth<HTMLDivElement>(650,260);
  const moments=useMemo(zooSampleMoments,[]);
  const spec=useMemo(()=>zooSpec(kind,hidden),[kind,hidden]);
  const data=useMemo(()=>zooExperiment(kind,hidden,moments),[kind,hidden,moments]);
  const values=adjust?data.adjusted:data.unadjusted, average=mean(values);
  const variance=values.reduce((s,v)=>s+(v-average)**2,0)/(values.length-1);
  const selectedPopulation=data.population[adjust?1:0];
  const all=[...data.unadjusted,...data.adjusted,spec.truth];
  const lo=Math.floor(Math.min(...all)*2)/2-.1, hi=Math.ceil(Math.max(...all)*2)/2+.1,bins=30;
  const histogram=(v:number[])=>Array.from({length:bins},(_,i)=>v.filter(x=>x>=lo+i*(hi-lo)/bins&&x<lo+(i+1)*(hi-lo)/bins).length/v.length);
  const h0=histogram(data.unadjusted),h1=histogram(data.adjusted),ymax=Math.max(.01,...h0,...h1)*1.1;
  const left=40,right=width-12,top=18,bottom=182;
  const sx=(v:number)=>left+(v-lo)/(hi-lo)*(right-left),sy=(v:number)=>bottom-v/ymax*(bottom-top);
  const path=(h:number[])=>h.map((v,i)=>(i?'L':'M')+r2(sx(lo+(i+.5)*(hi-lo)/bins))+' '+r2(sy(v))).join(' ');
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Choose a control and compare both regressions on the same samples." : "Elige un control y compara las dos regresiones sobre las mismas muestras."}
    onReset={()=>{setKind('confounder');setAdjust(false);setHidden(0);}}
    controls={<>
      <Select label={en ? "Role of Z" : "Papel de Z"} value={kind} onChange={setKind} options={OPTIONS.map(([value,label])=>({value,label:en ? ({confounder:'Confounder',mediator:'Mediator',collider:'Collider',instrument:'Instrument',precision:'Precision predictor',proxy:'Confounder proxy',descendant:'Outcome descendant',mbias:'Pretreatment collider: M-bias'} as Record<Kind,string>)[value] : label}))} />
      <Toggle label={en ? "Adjust for Z" : "Ajustar por Z"} checked={adjust} onChange={setAdjust} />
      {kind==='instrument' && <Slider label={en ? "Strength of hidden confounder B" : "Fuerza del confusor oculto B"} min={0} max={1} step={.1} value={hidden} onChange={setHidden} />}
    </>}
    readouts={<>
      <Readout label={en ? "True total effect" : "Efecto total verdadero"} value={num(spec.truth,3)} />
      <Readout label={en ? "Mean of selected estimator" : "Media del estimador elegido"} value={num(average,3)} />
      <Readout label={en ? "Monte Carlo bias" : "Sesgo Monte Carlo"} value={num(average-spec.truth,3)} emphasis />
      <Readout label={en ? "Variance across replications" : "Varianza entre réplicas"} value={num(variance,4)} />
      <Readout label={en ? "Population coefficient" : "Coeficiente poblacional"} value={num(selectedPopulation,3)} />
    </>}>
    <p style={paragraph}>{en ? <>Each curve groups {REPS} regressions on independent samples of size {N}. Both regressions use the same samples; the dashed line marks the true total effect. The chosen curve is drawn thicker.</> : <>Cada curva agrupa {REPS} regresiones sobre muestras independientes de tamaño {N}. Ambas regresiones usan las mismas muestras; la línea discontinua marca el efecto total verdadero. La curva elegida se resalta con mayor grosor.</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height="224" viewBox={'0 0 '+width+' 224'} role="img" aria-label={en ? "Distribution of slopes with and without control adjustment" : "Distribución de pendientes con y sin ajuste por el control"}>
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)" />
        <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--line)" />
        <line x1={r2(sx(spec.truth))} x2={r2(sx(spec.truth))} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="5 4" />
        <path d={path(h0)} fill="none" stroke="var(--viz-1)" strokeWidth={adjust?1.7:3} opacity={adjust?.85:1} />
        <path d={path(h1)} fill="none" stroke="var(--viz-2)" strokeWidth={adjust?3:1.7} opacity={adjust?1:.85} />
        <text x={left-4} y={top+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(ymax,2)}</text>
        <text x={left-4} y={bottom} textAnchor="end" fontSize="10" fill="var(--ink-2)">0</text>
        {[lo,(lo+hi)/2,hi].map((v,i)=><text key={i} x={r2(sx(v))} y={bottom+16} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num(v,1)}</text>)}
        <text x={r2((left+right)/2)} y="222" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en ? "Estimated slope of X" : "Pendiente estimada de X"}</text>
      </svg>
    </div>
    <Legend items={[{label:(en ? 'Unadjusted' : 'Sin ajustar'),color:'var(--viz-1)'},{label:(en ? 'Adjusting for Z' : 'Ajustando por Z'),color:'var(--viz-2)'}]} />
    <p style={paragraph}><strong>{en ? "Selected model:" : "Modelo seleccionado:"}</strong> {spec.formula} {en ? ({confounder:'Z is an observed common cause. Adjusting blocks the backdoor path.',mediator:'Z mediates part of the effect. Adjusting estimates the direct effect here, not the total effect.',collider:'Z is a collider of X and Y. Conditioning opens a spurious association.',instrument:'Z affects X but not Y directly. It does not by itself introduce bias; if B confounds, controlling Z can amplify that bias.',precision:'Z predicts Y and is independent of X. It can improve precision without removing confounding.',proxy:'Z measures hidden confounder A with noise. It can reduce but not fully block bias.',descendant:'Z descends from the outcome: adjusting uses later information and introduces bias.',mbias:'A and B are independent. Z is a pretreatment collider that opens X←A→Z←B→Y.'} as Record<Kind,string>)[kind] : spec.explanation}</p>
    <p style={paragraph}>{en ? <>A, B, Eₓ, Eᵧ and E𝓏 are mutually independent standard normals for each unit and replication. Regressions include an intercept. The seed is {SEED}; only the equation indicated by the scenario changes. The population coefficient uses model covariances, while the mean and variance come from finite replications.</> : <>A, B, Eₓ, Eᵧ y E𝓏 son normales estándar mutuamente independientes en cada unidad y réplica. Las regresiones incluyen constante. La semilla es {SEED}; solo se modifica la ecuación indicada por el escenario. El coeficiente poblacional se calcula con covarianzas del modelo, mientras que la media y la varianza proceden de las réplicas finitas.</>}</p>
    <p style={paragraph}>{en ? "Bias here is measured against the total effect, which changes from 1 to 1.04 in the mediator scenario. Variance differences are results of this simulation, not guarantees for all samples. The graph and estimand determine whether a control is valid; an imperfect proxy or an instrument does not automatically replace the confounder." : "El sesgo aquí se mide respecto del efecto total, que cambia de 1 a 1,04 en el escenario del mediador. Las diferencias entre varianzas son resultados de esta simulación, no garantías para todas las muestras. El grafo y el estimando deciden si un control es válido; un proxy imperfecto o un instrumento no sustituyen automáticamente al confusor."}</p>
  </Widget>;
}
