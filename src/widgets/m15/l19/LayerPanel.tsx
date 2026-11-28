import { num, pct, r2 } from '@/widgets/kit';
import data from './diagnostics-fashion-short.json';

export type Layer={activation_mean:number|null;activation_std:number|null;activation_rms:number|null;inactive_units_on_batch:number|null;sigmoid_saturated_fraction:number|null;hist_under_fraction:number|null;hist_over_fraction:number|null;histogram:number[];histogram_range:number[];weight_norm:number|null;weight_gradient_norm:number|null;actual_update_norm:number|null;update_ratio:number|null};
export type Snapshot={step:number;training_loss:number|null;layers:Layer[]};
export type Run={id:string;status:string;history:Snapshot[]};
export const records=data.records as Run[];
export const names:Record<string,string>={control:'ReLU, He y η=0,03',sigmoide:'Sigmoide profunda',he_x3:'He ×3',lr_x10:'η ×10',congelada:'Capa congelada',muerta:'Capa con ReLU inactiva',he_x3_bn:'He ×3 con BN',sigmoide_bn:'Sigmoide con BN'};
export const englishNames:Record<string,string>={control:'ReLU, He and η=0.03',sigmoide:'Deep sigmoid',he_x3:'He ×3',lr_x10:'η ×10',congelada:'Frozen layer',muerta:'Layer with inactive ReLU',he_x3_bn:'He ×3 with BN',sigmoide_bn:'Sigmoid with BN'};

function readable(value:number|null, en=false) {
  if(value===null || !Number.isFinite(value)) return en ? 'Unavailable' : 'No disponible';
  return value!==0 && (Math.abs(value)<0.001 || Math.abs(value)>=10000)?value.toExponential(2):num(value,3);
}

function Histogram({layer,en}:{layer:Layer;en:boolean}) {
  if(layer.activation_mean===null) return <span>{en ? 'Non-finite activations' : 'Activaciones no finitas'}</span>;
  const largest=Math.max(1,...layer.histogram);
  return <div style={{minWidth:175,flex:'1 1 180px'}}>
    <svg viewBox="0 0 200 54" role="img" aria-label={`${en ? 'Activation histogram between' : 'Histograma de activación entre'} ${layer.histogram_range[0]} ${en ? 'and' : 'y'} ${layer.histogram_range[1]}`} style={{width:'100%',height:54}}>
      {layer.histogram.map((v,i)=><rect key={i} x={i*10} y={50-45*v/largest} width="8" height={45*v/largest} fill="var(--viz-1)" />)}
      <line x1="0" y1="51" x2="200" y2="51" stroke="var(--ink-3)" />
    </svg>
    <div>{en ? 'Range' : 'Rango'} [{num(layer.histogram_range[0],0)}, {num(layer.histogram_range[1],0)}]; {en ? 'outside' : 'fuera'}: {layer.hist_under_fraction===null||layer.hist_over_fraction===null?(en ? 'unavailable' : 'no disponible'):pct(layer.hist_under_fraction+layer.hist_over_fraction,1).replace(' ','\u00a0')}</div>
  </div>;
}

function Ratio({value,weight,en}:{value:number|null;weight:number|null;en:boolean}) {
  if(value===null) return <div>{weight===0?(en ? 'Undefined: zero weight norm' : 'Indefinida: norma de peso cero'):(en ? 'Unavailable or non-finite' : 'No disponible o no finita')}</div>;
  if(value===0) return <div>0: {en ? 'no update' : 'sin actualización'}</div>;
  const log=Math.log10(value), x=8+Math.min(1,Math.max(0,(log+8)/10))*184;
  return <div style={{width:200,maxWidth:'100%'}}><svg viewBox="0 0 200 24" role="img" aria-label={`${en ? 'Update ratio' : 'Razón de actualización'} ${readable(value,en)}, ${en ? 'logarithmic scale from 10 to the minus 8 to 100' : 'escala logarítmica de 10 elevado a menos 8 a 100'}`} style={{width:'100%',height:24}}><line x1="8" x2="192" y1="12" y2="12" stroke="var(--ink-3)"/><circle cx={r2(x)} cy="12" r="5" fill="var(--viz-2)"/></svg><div>{en ? 'Ratio' : 'Razón'}: {readable(value,en)}{log < -8 || log > 2 ? (en ? ' (outside axis)' : ' (fuera del eje)') : ''}; {en ? 'axis' : 'eje'}: 10⁻⁸ {en ? 'to' : 'a'} 10²</div></div>;
}

/** Un panel común a la clínica ciega y al explorador; cada histograma es medido. */
export function LayerPanel({snapshot,en=false}:{snapshot:Snapshot;en?:boolean}) {
  return <div>
    {snapshot.layers.map((layer,i)=><div key={i} style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',alignItems:'center',borderTop:'1px solid var(--line)',padding:'0.65rem 0',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>
      <div style={{width:70,color:'var(--ink)',fontWeight:600}}>{en ? 'Layer' : 'Capa'} {i+1}</div>
      <Histogram en={en} layer={layer}/>
      <div style={{minWidth:150,flex:'1 1 150px'}}>‖W‖ {readable(layer.weight_norm,en)}<br/>‖∇W‖ {readable(layer.weight_gradient_norm,en)}<br/>{en ? 'Change' : 'Cambio'} {readable(layer.actual_update_norm,en)}</div>
      <div style={{flex:'1 1 200px'}}>‖ΔW‖/‖W‖<Ratio en={en} value={layer.update_ratio} weight={layer.weight_norm}/></div>
      <div style={{flex:'1 1 170px'}}>{en ? 'Mean' : 'Media'} {readable(layer.activation_mean,en)} · {en ? 'std.' : 'desv.'} {readable(layer.activation_std,en)}<br/>{en ? 'Inactive in batch' : 'Inactivas en lote'}: {layer.activation_mean===null?(en ? 'unavailable' : 'no disponible'):layer.inactive_units_on_batch===null?(en ? 'not applicable' : 'no aplica'):pct(layer.inactive_units_on_batch,1)}<br/>{en ? 'Sigmoid saturation' : 'Saturación sigmoide'}: {layer.activation_mean===null?(en ? 'unavailable' : 'no disponible'):layer.sigmoid_saturated_fraction===null?(en ? 'not applicable' : 'no aplica'):pct(layer.sigmoid_saturated_fraction,1)}</div>
    </div>)}
  </div>;
}
