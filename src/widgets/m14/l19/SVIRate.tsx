import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,LineChart,Select,Slider,Readout,num,rng } from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';

const N=1_000_000;
const dataset=(()=>{const rg=rng(2026), x=new Float64Array(N);let sum=0;for(let i=0;i<N;i++){x[i]=0.7+rg.normal();sum+=x[i];}return {x,mean:sum/N};})();
/** SVI sobre un millón de observaciones normales generadas con semilla fija. */
export default function SVIRate({ locale: localeOverride }: { locale?: Locale } = {}){
  const en=useWidgetLocale(localeOverride)==='en';
  const [size,setSize]=useState('50');
  const [power,setPower]=useState(0.7);
  const result=useMemo(()=>{
    const B=Number(size), rg=rng(48), n=N;
    const targetVar=1/(1+n),targetMean=n*dataset.mean/(1+n);
    let eta1=0,eta2=-.5;
    const points:[number,number][]=[];
    let mean=0;
    for(let t=1;t<=250;t++){
      let batch=0;for(let i=0;i<B;i++) batch+=dataset.x[rg.int(0,n-1)];
      const rate=(t+10)**(-power);
      eta1=(1-rate)*eta1+rate*n*batch/B;
      eta2=(1-rate)*eta2+rate*(-.5*(1+n));
      const v=-1/(2*eta2);mean=eta1*v;
      const kl=.5*(Math.log(targetVar/v)+(v+(mean-targetMean)**2)/targetVar-1);
      points.push([t,Math.log10(1+Math.max(0,kl))]);
    }
    return {points,mean,targetMean};
  },[size,power]);
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Change minibatch and exponent. The exact gap uses the conjugate posterior of one million data points, not an ELBO estimated with the same minibatch.':'Cambia el minilote y el exponente. La brecha exacta usa el posterior conjugado del millón de datos, no un ELBO estimado con el mismo minilote.'} onReset={()=>{setSize('50');setPower(.7);}}
    controls={<><Select label={en?'Minibatch size':'Tamaño del minilote'} value={size} onChange={setSize} options={[{value:'10',label:'10'},{value:'50',label:'50'},{value:'200',label:'200'},{value:'1000',label:'1000'}]} /><Slider label={en?'Exponent κ':'Exponente κ'} value={power} min={0.4} max={1.2} step={0.1} onChange={setPower} /></>}
    readouts={<><Readout label={en?'Exact posterior mean':'Media posterior exacta'} value={num(result.targetMean,4)} /><Readout label={en?'Final q mean':'Media q final'} value={num(result.mean,4)} /><Readout label={en?'Observations':'Observaciones'} value="1 000 000" /></>}>
    <LineChart series={[{name:en?'log10(1 + ELBO gap)':'log10(1 + brecha ELBO)',points:result.points,color:'var(--viz-1)'}]} x={{label:en?'Update':'Actualización'}} y={{label:en?'log10(1 + gap)':'log10(1 + brecha)'}} height={260} />
  </Widget>;
}
