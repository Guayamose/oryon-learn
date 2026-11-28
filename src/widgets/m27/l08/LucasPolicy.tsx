import { useMemo, useState } from 'react';
import { Legend, Plot, Readout, Segmented, Widget, num, r2, rng, usePlot } from '@/widgets/kit';

type Rule = 'original' | 'progresiva' | 'devolucion';
type Point = { income: number; consumption: number };
const RULES: Record<Rule, { a: number; b: number }> = {
  original: { a: 1, b: .2 },
  progresiva: { a: 2, b: .6 },
  devolucion: { a: .5, b: -.1 },
};
const ALPHA = 2, BETA = .7, N = 80, SEED = 270801;
const mean = (xs: number[]) => xs.reduce((a,b) => a+b,0)/xs.length;
const conditional = (income: number, a: number, b: number, alpha: number, beta: number) =>
  alpha + beta * (income - (a + b * income));

/** Dos muestras fijadas para comparar políticas sin cambiar las perturbaciones. */
export function policyExperiment(rule: Rule) {
  const random = rng(SEED), initial = RULES.original, current = RULES[rule];
  const income = Array.from({length:N}, (_,i) => .5 + 9*i/(N-1));
  const train = income.map(x => conditional(x,initial.a,initial.b,ALPHA,BETA) + .5*random.normal());
  const noise = income.map(() => .5*random.normal());
  const xbar = mean(income), ybar = mean(train);
  const slope = income.reduce((s,x,i)=>s+(x-xbar)*(train[i]-ybar),0)
    / income.reduce((s,x)=>s+(x-xbar)**2,0);
  const intercept = ybar-slope*xbar;
  const betaHat = slope/(1-initial.b), alphaHat = intercept+betaHat*initial.a;
  const test: Point[] = income.map((x,i)=>({income:x,
    consumption:conditional(x,current.a,current.b,ALPHA,BETA)+noise[i]}));
  const reduced = (x:number) => intercept+slope*x;
  const structural = (x:number) => conditional(x,current.a,current.b,alphaHat,betaHat);
  const truth = (x:number) => conditional(x,current.a,current.b,ALPHA,BETA);
  const rmse = (f:(x:number)=>number) => Math.sqrt(mean(test.map(p=>(p.consumption-f(p.income))**2)));
  return {test,reduced,structural,truth,alphaHat,betaHat,rmseReduced:rmse(reduced),rmseStructural:rmse(structural),current};
}

function Curves({data}:{data:ReturnType<typeof policyExperiment>}) {
  const {sx,sy}=usePlot();
  const line=(f:(x:number)=>number,color:string,dash?:string)=><line
    x1={r2(sx(.5))} y1={r2(sy(f(.5)))} x2={r2(sx(9.5))} y2={r2(sy(f(9.5)))}
    stroke={color} strokeWidth="2.4" strokeDasharray={dash}/>;
  return <g>
    {data.test.map((point,i)=><circle key={i} cx={r2(sx(point.income))} cy={r2(sy(point.consumption))}
      r="2.5" fill="var(--viz-1)" opacity=".65"/>)}
    {line(data.reduced,'var(--viz-2)','6 4')}
    {line(data.structural,'var(--viz-3)')}
    {line(data.truth,'var(--viz-4)','2 4')}
  </g>;
}

/** Una regla tributaria cambia la forma reducida aunque el mecanismo sea estable. */
export default function LucasPolicy({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [rule,setRule]=useState<Rule>('progresiva');
  const data=useMemo(()=>policyExperiment(rule),[rule]);
  const all=data.test.map(p=>p.consumption).concat(
    [.5,9.5].flatMap(x=>[data.reduced(x),data.structural(x),data.truth(x)]));
  const ymin=Math.floor(Math.min(...all)-.5), ymax=Math.ceil(Math.max(...all)+.5);
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.55rem 0'};
  return <Widget layout="bottom" hint={english ? "Change the rule and compare the two out-of-sample predictions." : "Cambia la regla y compara las dos predicciones fuera de muestra."}
    onReset={()=>setRule('progresiva')}
    controls={<Segmented label={english ? "Expected tax rule" : "Regla de impuestos esperados"} value={rule} onChange={setRule} options={[
      {value:'original',label:'Original'},{value:'progresiva',label:english ? 'Progressive' : 'Progresiva'},{value:'devolucion',label:english ? 'Rebate' : 'Devolución'},
    ]}/>}
    readouts={<>
      <Readout label={english ? "Current rule: intercept a" : "Regla actual: intercepto a"} value={num(data.current.a,2)}/>
      <Readout label={english ? "Current rule: slope b" : "Regla actual: pendiente b"} value={num(data.current.b,2)}/>
      <Readout label={english ? "Old reduced-form RMSE" : "RMSE forma reducida antigua"} value={num(data.rmseReduced,3)}/>
      <Readout label={english ? "Recomputed mechanism RMSE" : "RMSE mecanismo recalculado"} value={num(data.rmseStructural,3)} emphasis/>
    </>}>
    <p style={paragraph}>{english ? "The horizontal axis shows income Y and the vertical consumption C. Evaluation observations are generated under the selected rule with disturbances retained when it changes. The reduced-form line was learned only under the original rule; the mechanism was calibrated once on the same sample and then incorporates the new rule." : <> El eje horizontal muestra la renta Y y el vertical el consumo C. Las observaciones de evaluación se generan bajo la regla seleccionada, con perturbaciones que se conservan al cambiarla. La recta reducida se aprendió solo con la regla original; el mecanismo se calibró una vez en esa misma muestra y después incorpora la regla nueva.</>}</p>
    <Plot x={[0,10]} y={[ymin,ymax]} equal={false} height={270} ariaLabel={english ? "Consumption and predictions under tax-rule change" : "Consumo y predicciones ante el cambio de regla fiscal"}>
      <Curves data={data}/>
    </Plot>
    <Legend items={[
      {label:english ? 'Evaluation' : 'Evaluación',color:'var(--viz-1)',kind:'dot'},
      {label:english ? 'Old reduced form' : 'Forma reducida antigua',color:'var(--viz-2)',kind:'dash'},
      {label:english ? 'Recomputed mechanism' : 'Mecanismo recalculado',color:'var(--viz-3)'},
      {label:english ? 'Simulated true mean' : 'Media verdadera simulada',color:'var(--viz-4)',kind:'dash'},
    ]}/>
    <p style={paragraph}>{english ? <> Explicit model: each agent has income Y and expects taxes E[T|Y]=a+bY. Consumption is C=2+0.7(Y−E[T|Y])+ε, with normal ε of standard deviation 0.5. Incomes form a fixed grid of 80 values from 0.5 to 9.5. The two samples use independent disturbances from seed {SEED}; these are not historical data.</> : <> Modelo explícito: cada agente tiene renta Y y anticipa impuestos E[T|Y]=a+bY. Su consumo es C=2+0,7(Y−E[T|Y])+ε, con ε normal de desviación 0,5. Los ingresos son una rejilla fija de 80 valores entre 0,5 y 9,5. Las dos muestras usan perturbaciones independientes de la semilla {SEED}; no son datos históricos.</>}</p>
    <p style={paragraph}>{english ? "The initial rule has a=1 and b=0.2. Estimate intercept and slope of C on Y in training, then recover β̂=slope/(1−0.2) and α̂=intercept+β̂. Under the new rule evaluate α̂+β̂[Y−(a+bY)]; RMSE uses the evaluation sample. Mechanism stability is imposed here and must be justified in a real application: calling it structural does not guarantee invariance." : <> La regla inicial tiene a=1 y b=0,2. Estimamos intercepto y pendiente de C sobre Y en entrenamiento y recuperamos β̂=pendiente/(1−0,2) y α̂=intercepto+β̂. Con la nueva regla evaluamos α̂+β̂[Y−(a+bY)]; el RMSE usa la muestra de evaluación. La estabilidad del mecanismo se impone en este experimento y debe defenderse en una aplicación real: llamarlo estructural no garantiza invariancia.</>}</p>
  </Widget>;
}
