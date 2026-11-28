import {useState} from 'react';
import type { Locale } from '@/lib/i18n';
import {Widget,Slider,Select,Readout,BarChart,fmtBytes} from '@/widgets/kit';
/** Contabilidad de tensores materializados, diferenciando caché mínima y extras. */
export default function AttentionMemory({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [B,setB]=useState(1),[H,setH]=useState(8),[power,setPower]=useState(10),[d,setD]=useState(64),[bytes,setBytes]=useState('4');
 const T=2**power, b=Number(bytes), q=B*H*T*d*b, p=B*H*T*T*b, total=3*q+p;
 return <Widget
   hint={en ? 'Compare the storage for P with that for Q, K and V. S and O are additional tensors outside the minimal cache.' : 'Compara el almacenamiento de P con Q, K y V. S y O se muestran como extras, no como caché mínima.'}
   onReset={()=>{setB(1);setH(8);setPower(10);setD(64);setBytes('4')}}
   controls={<>
     <Slider label={en ? 'Batch size B' : 'Lote B'} value={B} min={1} max={16} step={1} onChange={setB} />
     <Slider label={en ? 'Heads H' : 'Cabezas H'} value={H} min={1} max={32} step={1} onChange={setH} />
     <Slider label={en ? 'Length T = 2^n' : 'Longitud T = 2^n'} value={power} min={5} max={14} step={1} onChange={setPower} />
     <Slider label={en ? 'Head dimension d' : 'Dimensión por cabeza d'} value={d} min={16} max={128} step={16} onChange={setD} />
     <Select label={en ? 'Data type' : 'Tipo'} value={bytes} onChange={setBytes}
       options={[{value:'2',label:'2 bytes'},{value:'4',label:'4 bytes'}]} />
   </>}
   readouts={<>
     <Readout label="T" value={String(T)} />
     <Readout label={en ? 'Q, K, V, P cache' : 'Caché Q, K, V, P'} value={fmtBytes(total)} emphasis />
     <Readout label={en ? 'Hypothetical reference' : 'Referencia hipotética'} value="8 GiB" />
   </>}>
 <BarChart data={[{label:'Q',value:q/1048576},{label:'K',value:q/1048576},{label:'V',value:q/1048576},{label:'S',value:p/1048576},{label:'P',value:p/1048576},{label:'O',value:q/1048576}]}/>
 <p style={{fontSize:'.8rem',color:'var(--ink-2)',padding:'0 .5rem'}}>
   {en ? 'The bars show MiB. The cache total excludes S and O because they can be recomputed.' : 'Barras en MiB: S y O pueden recomputarse y no se suman a la caché mostrada.'}
 </p>
 </Widget>;
}
