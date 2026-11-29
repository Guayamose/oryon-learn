import DeletionCurvesEnglish from './DeletionCurves.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Select, Readout, LineChart, num } from '@/widgets/kit';

type Base='cero'|'media'|'difuminada';
const x=[.4,1.2], baseline:Record<Base,number[]>={cero:[0,0],media:[0,1.2],difuminada:[.8,.8]};
const f=(z:number[])=>2*z[0]+z[1];
function curve(b:number[],order:number[],insert:boolean):[number,number][] {
  const state=(insert?b:x).slice(), destination=insert?x:b;
  const out:[number,number][]=[[0,f(state)]];
  order.forEach((j,i)=>{state[j]=destination[j];out.push([(i+1)/2,f(state)])});return out;
}
const area=(v:[number,number][])=>.25*(v[0][1]+2*v[1][1]+v[2][1]);
/** Curvas exactas para dos píxeles y una función explícita: el reemplazo altera la comparación. */
function DeletionCurvesSpanish(){
  const [base,setBase]=useState<Base>('cero'),[mode,setMode]=useState<'borrar'|'insertar'>('borrar');
  const a=curve(baseline[base],[0,1],mode==='insertar'),b=curve(baseline[base],[1,0],mode==='insertar');
  return <Widget layout="bottom" hint="Compara el orden de gradiente con gradiente por entrada. La misma función y la misma imagen dan clasificaciones distintas según el reemplazo."
    onReset={()=>{setBase('cero');setMode('borrar')}} controls={<><Select label="Reemplazo" value={base} onChange={setBase} options={[{value:'cero',label:'Cero'},{value:'media',label:'Media de referencia'},{value:'difuminada',label:'Difuminada'}]}/><Segmented label="Operación" value={mode} onChange={setMode} options={[{value:'borrar',label:'Borrado'},{value:'insertar',label:'Inserción'}]}/></>}
    readouts={<><Readout label="Área gradiente" value={num(area(a),3)}/><Readout label="Área gradiente por entrada" value={num(area(b),3)}/></>}>
    <LineChart series={[{name:'Gradiente',points:a,color:'var(--viz-1)'},{name:'Gradiente por entrada',points:b,color:'var(--viz-2)'}]} x={{label:'Fracción reemplazada',domain:[0,1]}} y={{label:'Puntuación',domain:[0,3]}} height={270}/>
  </Widget>;
}


export default function DeletionCurves({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <DeletionCurvesEnglish /> : <DeletionCurvesSpanish />;
}
