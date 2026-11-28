import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Plot, Curve, PointMark, num, rng } from '@/widgets/kit';

type Point=[number,number];
type Net={w:number[];b:number[];v:number[];z:number[];c:number;d:number};
const initial:Point[]=[[-1.2,-.81],[-.8,-1.02],[-.4,-.61],[0,.07],[.4,.71],[.8,.93],[1.2,.75]];
const limit=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
function predict(net:Net,x:number){
  const h=net.w.map((w,i)=>Math.tanh(w*x/2+net.b[i]));
  const mean=net.c+h.reduce((s,v,i)=>s+v*net.v[i],0);
  const raw=net.d+h.reduce((s,v,i)=>s+v*net.z[i],0);
  return {h,mean,raw,logvar:limit(raw,-4,1)};
}
/** Cinco MLP gaussianos minúsculos, bootstrap y descenso de NLL en el navegador. */
function fit(points:Point[],seed:number):Net{
  const random=rng(seed),width=8;
  const net:Net={w:Array.from({length:width},()=>random.normal(0,.45)),
    b:Array.from({length:width},()=>random.normal(0,.3)),v:Array.from({length:width},()=>random.normal(0,.25)),
    z:Array.from({length:width},()=>random.normal(0,.08)),c:0,d:-.2};
  const sample=points.map(()=>points[random.int(0,points.length-1)]);
  for(let epoch=0;epoch<900;epoch++){
    const gw=Array(width).fill(0),gb=Array(width).fill(0),gv=Array(width).fill(0),gz=Array(width).fill(0);
    let gc=0,gd=0;
    for(const [x,y] of sample){
      const p=predict(net,x),err=p.mean-y,inv=Math.exp(-p.logvar);
      const dm=err*inv, dl=(p.raw>-4&&p.raw<1) ? .5*(1-err*err*inv) : 0;
      gc+=dm;gd+=dl;
      for(let j=0;j<width;j++){
        const dh=(dm*net.v[j]+dl*net.z[j])*(1-p.h[j]*p.h[j]);
        gv[j]+=dm*p.h[j];gz[j]+=dl*p.h[j];gw[j]+=dh*x/2;gb[j]+=dh;
      }
    }
    const rate=.012/sample.length, clip=(x:number)=>limit(x,-3*sample.length,3*sample.length);
    net.c-=rate*clip(gc);net.d-=rate*clip(gd);
    for(let j=0;j<width;j++){
      net.w[j]-=rate*clip(gw[j]+.001*net.w[j]);net.b[j]-=rate*clip(gb[j]);
      net.v[j]-=rate*clip(gv[j]+.001*net.v[j]);net.z[j]-=rate*clip(gz[j]);
    }
  }
  return net;
}
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)'];
export default function EnsembleUncertainty({ locale: localeOverride }: { locale?: Locale } = {}){
  const en = useWidgetLocale(localeOverride) === 'en';
  const [points,setPoints]=useState<Point[]>(initial),[x,setX]=useState(1.8),[y,setY]=useState(0);
  const models=useMemo(()=>Array.from({length:5},(_,i)=>fit(points,500+i)),[points]);
  const predictions=models.map(m=>predict(m,x));
  const mean=predictions.reduce((s,p)=>s+p.mean,0)/5;
  const epistemic=Math.sqrt(predictions.reduce((s,p)=>s+(p.mean-mean)**2,0)/5);
  const aleatoric=Math.sqrt(predictions.reduce((s,p)=>s+Math.exp(p.logvar),0)/5);
  const curves=models.map(m=>Array.from({length:121},(_,i):Point=>{
    const t=-3+6*i/120;return [t,predict(m,t).mean];
  }));
  function add(p:Point){setPoints(old=>old.length<20?[...old,p]:old);}
  return <Widget locale={localeOverride} hint={en ? "Click the plot or use x and y to add a data point. Five networks are retrained with bootstrap." : "Pulsa el gráfico o usa x e y y añade un dato. Cinco redes se vuelven a entrenar con bootstrap."}
    onReset={()=>{setPoints(initial);setX(1.8);setY(0);}}
    controls={<><Slider label={en ? "x coordinate" : "Coordenada x"} value={x} min={-3} max={3} step={.1} onChange={setX} />
      <Slider label={en ? "y coordinate" : "Coordenada y"} value={y} min={-2} max={2} step={.1} onChange={setY} />
      <Button onClick={()=>add([x,y])} disabled={points.length>=20}>{en ? "Add point" : "Añadir punto"}</Button></>}
    readouts={<><Readout label={en ? "Mean prediction" : "Media de las predicciones"} value={num(mean,3)} />
      <Readout label={en ? "Disagreement between means" : "Desacuerdo entre medias"} value={num(epistemic,3)} />
      <Readout label={en ? "Square root of mean aleatoric variance" : "Raíz de varianza aleatoria media"} value={num(aleatoric,3)} />
      <Readout label={en ? "Points" : "Puntos"} value={String(points.length)} /></>}>
    <Plot x={[-3,3]} y={[-2,2]} equal={false} height={300} xLabel="x" yLabel="y"
      ariaLabel={en ? "Five Gaussian regressions; click to add a data point" : "Cinco regresiones gaussianas; pulsa para añadir un dato"} onClick={p=>add([limit(p[0],-3,3),limit(p[1],-2,2)])}>
      {curves.map((curve,i)=><Curve key={i} points={curve} color={colors[i]} width={2} />)}
      {points.map((p,i)=><PointMark key={i} at={p} color="var(--ink-2)" r={4} />)}
      <PointMark at={[x,y]} color="var(--success-ink)" r={5} hollow />
    </Plot>
  </Widget>;
}

