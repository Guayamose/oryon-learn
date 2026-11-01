import { useState } from 'react';
import { Readout, Segmented, Select, Slider, Widget, num, pct } from '@/widgets/kit';
import experiment from './fashion-dropout-short.json';

type Position = 'before' | 'after';
type Record = { seed:number; config:{name:string}; final:{accuracy:number}; batchnorm_diagnostic:{clean_var:number;dropout_var:number;running_var:number;eval_bn_output_var:number} };
const records = experiment.records as Record[];

/** Modelo poblacional exacto y mediciones independientes de Fashion-MNIST. */
export default function DropoutBNShift() {
  const [p,setP] = useState(0.5);
  const [position,setPosition] = useState<Position>('before');
  const [seed,setSeed] = useState('17');
  const q=1-p, eps=0.00001;
  // X equiprobable en {1,3}, E[X]=2 y Var(X)=1; máscara independiente.
  const dropoutVar=(1+4*p)/q;
  const storedVar=position==='before'?dropoutVar:1;
  const evalVar=1/(storedVar+eps);
  const record=records.find(r=>r.seed===Number(seed) && r.config.name===(position==='before'?'dropout-antes-bn':'dropout-0.5'))!;
  const d=record.batchnorm_diagnostic;
  const measured=[
    {name:'Entrada limpia',value:d.clean_var,color:'var(--viz-1)'},
    {name:position==='before'?'Entrada con dropout':'Control hipotético con dropout',value:d.dropout_var,color:'var(--viz-2)'},
    {name:'Varianza móvil de BN',value:d.running_var,color:'var(--viz-3)'},
    {name:'Salida de BN en eval',value:d.eval_bn_output_var,color:'var(--viz-4)'},
  ];
  const max=Math.max(...measured.map(v=>v.value),0.001);
  return <Widget layout="bottom" hint="Cambia la posición y p en el modelo. Cambia la semilla para examinar las mediciones reales a p=0,5." onReset={()=>{setP(0.5);setPosition('before');setSeed('17');}}
    controls={<>
      <Segmented<Position> label="Posición de dropout" value={position} onChange={setPosition} options={[{value:'before',label:'Antes de BN'},{value:'after',label:'Después de BN'}]} />
      <Slider label="p en el modelo exacto" value={p} min={0} max={0.9} step={0.05} onChange={setP} format={v=>num(v,2)} />
      <Select label="Semilla del experimento" value={seed} onChange={setSeed} options={['17','31','43'].map(v=>({value:v,label:v}))} />
    </>}
    readouts={<>
      <Readout label="Varianza teórica almacenada" value={num(storedVar,3)} />
      <Readout label="Varianza teórica de salida en eval" value={num(evalVar,3)} />
      <Readout label="Precisión Fashion en validación" value={pct(record.final.accuracy,1)} emphasis />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Modelo exacto: X vale 1 o 3 con igual probabilidad. La máscara Bernoulli es independiente y el dropout es invertido. La media de X es 2 y su varianza 1; después de dropout la varianza es (1+4p)/(1−p).</p>
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'0.65rem',margin:'1rem 0',fontSize:'var(--text-sm)'}}>
      <span>X: varianza 1</span><span>→</span><strong>{position==='before'?'Dropout':'BatchNorm'}</strong><span>→</span><strong>{position==='before'?'BatchNorm':'Dropout'}</strong><span>→ eval</span>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Suponemos estadísticas poblacionales fijas, γ=1, β=0 y ε=0,00001. En eval la entrada vuelve a tener varianza 1; el dropout se apaga. Si está antes de BN, esta usa la varianza (1+4p)/(1−p) aprendida bajo ruido. Si está después, usa 1. No se modela aquí una media móvil finita.</p>
    <p style={{color:'var(--ink)',fontWeight:600,fontSize:'var(--text-sm)',marginTop:'1rem'}}>Fashion-MNIST medido, p=0,5 fijo</p>
    <div role="img" aria-label="Varianzas medias por canal medidas en Fashion-MNIST">
      {measured.map(item=><div key={item.name} style={{margin:'0.45rem 0',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><div>{item.name}: {num(item.value,3)}</div><div style={{height:10,width:`${100*item.value/max}%`,background:item.color,borderRadius:3}} /></div>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Tres semillas, 1024 ejemplos de entrenamiento, 512 de validación, lote 64 y 120 actualizaciones; misma inicialización e índices por semilla. Se muestra la media de varianzas por canal, con corrección muestral, en validación. La varianza móvil es la media del estado acumulado durante entrenamiento; la salida incluye el afín aprendido. Con dropout después de BN, el control con máscara se aplica solo para diagnosticar la entrada limpia, no es una entrada real a BN durante ese entrenamiento.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>El deslizador p cambia únicamente el modelo exacto: el experimento mostrado emplea p=0,5. La precisión puede subir o bajar según la semilla y los modelos entrenados difieren; estas ejecuciones no demuestran un efecto universal ni atribuyen causalmente la diferencia al desajuste de varianza.</p>
  </Widget>;
}
