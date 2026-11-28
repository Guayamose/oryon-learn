import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget,LineChart,Segmented,Readout } from '@/widgets/kit';
import paths from './label_paths.json';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function LabelPaths({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [chain,setChain]=useState<'0'|'1'>('0'),[alignment,setAlignment]=useState<'raw'|'ordered'>('raw');
 const samples=paths[Number(chain)].map(v=>alignment==='raw'?v:[...v].sort((a,b)=>a-b));
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-5)'];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'These are two actual simple Gibbs chains from this lesson with seeds 1 and 2. In these runs each chain keeps its label order; the order changes between them.':'Son dos cadenas reales del Gibbs simple de esta lección con semillas 1 y 2. En estas ejecuciones cada cadena mantiene su orden de etiquetas; al comparar entre ellas el orden cambia.'} onReset={()=>{setChain('0');setAlignment('raw');}}
 controls={<><Segmented label={en?'Chain':'Cadena'} value={chain} onChange={setChain} options={[{value:'0',label:en?'Seed 1':'Semilla 1'},{value:'1',label:en?'Seed 2':'Semilla 2'}]}/><Segmented label={en?'Representation':'Representación'} value={alignment} onChange={setAlignment} options={[{value:'raw',label:en?'Original labels':'Etiquetas originales'},{value:'ordered',label:en?'Ordered means':'Medias ordenadas'}]}/></>} readouts={<Readout label={en?'Sweeps per chain':'Barridos por cadena'} value="250"/>}>
 <LineChart series={colors.map((color,k)=>({name:`${en?'Component':'Componente'} ${k+1}`,color,points:samples.map((v,t)=>[t,v[k]] as [number,number])}))} x={{label:en?'Sweep':'Barrido'}} y={{label:en?'Component mean':'Media del componente'}} height={260}/>
 </Widget>;
}
