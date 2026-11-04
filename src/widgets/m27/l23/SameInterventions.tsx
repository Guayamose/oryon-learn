import { useState } from 'react';
import { Legend, Readout, Slider, Widget, pct, r2, useWidth } from '@/widgets/kit';
import { coupling, necessityBounds, type Types } from './counterfactual-model';

export default function SameInterventions(){
  const [p0,setP0]=useState(.3),[p1,setP1]=useState(.7),[ref,width]=useWidth<HTMLDivElement>(640,260);
  const aligned=coupling(p0,p1,'same'),opposed=coupling(p0,p1,'opposite'),[lo,hi]=necessityBounds(p0,p1);
  const left=30,right=width-16,barWidth=right-left,keys=['never','benefit','harm','always'] as const;
  const colors=['var(--ink-2)','var(--viz-1)','var(--viz-2)','var(--viz-3)'];
  const rects=(model:Types,row:number)=>{let cumulative=0;return keys.map((key,i)=>{
    const value=model[key],start=cumulative;cumulative+=value;
    return <g key={key}><rect x={r2(left+start*barWidth)} y={row} width={r2(value*barWidth)} height="30" fill={colors[i]} fillOpacity={i===0?.45:.8}/>{value*barWidth>37&&<text x={r2(left+(start+value/2)*barWidth)} y={row+19} textAnchor="middle" fill="var(--ink)" stroke="var(--surface)" strokeWidth="2.5" paintOrder="stroke" fontWeight="bold" fontSize="10">{pct(value,0)}</text>}</g>;
  });};
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint="Cambia las tasas de respuesta y compara lo que permanece igual con la atribución contrafactual." onReset={()=>{setP0(.3);setP1(.7);}}
    controls={<><Slider label="P(Y=1 | do(X=0))" min={.1} max={.9} step={.05} value={p0} onChange={setP0}/><Slider label="P(Y=1 | do(X=1))" min={.1} max={.9} step={.05} value={p1} onChange={setP1}/></>}
    readouts={<><Readout label="PN modelo alineado" value={pct(aligned.pn,1)}/><Readout label="PN modelo opuesto" value={pct(opposed.pn,1)} emphasis/><Readout label="Cotas de PN" value={'['+pct(lo,1)+'; '+pct(hi,1)+']'}/><Readout label="PNS alineado / opuesto" value={pct(aligned.pns,1)+' / '+pct(opposed.pns,1)}/></>}>
    <p style={paragraph}>Las franjas descomponen la misma población según sus dos resultados potenciales. Ambos modelos tienen las mismas tasas experimentales y la misma distribución observacional, pero pueden discrepar sobre quién habría respondido sin tratamiento.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="176" viewBox={'0 0 '+width+' 176'} role="img" aria-label="Tipos de respuesta conjunta en dos modelos con intervenciones idénticas">
      <text x={left} y="20" fill="var(--ink)" fontSize="12">Modelo A: umbrales alineados</text>{rects(aligned,30)}
      <text x={left} y="100" fill="var(--ink)" fontSize="12">Modelo B: umbrales opuestos</text>{rects(opposed,110)}
      <text x={left} y="160" fill="var(--ink-2)" fontSize="10">Cada franja suma el 100 %</text>
    </svg></div>
    <Legend items={[{label:'(Y₀,Y₁) = (0,0)',color:colors[0],kind:'area'},{label:'(0,1): beneficio',color:colors[1],kind:'area'},{label:'(1,0): perjuicio',color:colors[2],kind:'area'},{label:'(1,1)',color:colors[3],kind:'area'}]}/>
    <p style={paragraph}>Modelo explícito: U uniforme en [0,1], X independiente Bernoulli(1/2) y Y=Yₓ. En ambos, Y₀=1{'{'}U&lt;p₀{'}'}. En A, Y₁=1{'{'}U&lt;p₁{'}'}; en B, Y₁=1{'{'}U&gt;1−p₁{'}'}. Así P(Y=1|do(X=0))={pct(p0,1)} y P(Y=1|do(X=1))={pct(p1,1)} en los dos modelos. También coincide P(X,Y) porque X es independiente de U.</p>
    <p style={paragraph}>La probabilidad de necesidad PN=P(Y₀=0 | X=1,Y=1) es la fracción del tipo (0,1) entre quienes responden al tratamiento; PNS es la proporción de ese tipo en la población. Para este diseño aleatorizado, las cotas de PN son máx(0,p₁−p₀)/p₁ y mín(1,(1−p₀)/p₁); ambos modelos alcanzan extremos. Al imponer monotonía Y₁≥Y₀ cuando p₁≥p₀, el tipo de perjuicio desaparece y queda el extremo inferior; si p₁&lt;p₀, esa monotonía es incompatible con las marginales. Las cotas no identifican la respuesta individual de una persona.</p>
    <p style={paragraph}>Los dos SCM especifican el acoplamiento entre mundos que falta en las distribuciones por separado. Véanse <a href="https://ftp.cs.ucla.edu/pub/stat_ser/r271-A.pdf" target="_blank" rel="noreferrer">Tian y Pearl (2000)</a>.</p>
  </Widget>;
}
