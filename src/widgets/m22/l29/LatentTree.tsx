import {Widget,Readout,Plot,PointMark,Arrow,Label,Player,useStepper,num} from '@/widgets/kit';
import trace from './trace.json';
export default function LatentTree({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const player=useStepper(trace.tree_snapshots.length,{interval:800});const snap=trace.tree_snapshots[player.step],root=trace.tree_root as [number,number];
 return <Widget locale={locale} hint={en?"First two real latent coordinates of the reduced model; colors identify actions, not physical position.":"Primeras dos coordenadas latentes reales del modelo reducido; colores identifican acciones, no posición física."}
 onReset={player.reset} controls={<Player stepper={player} label={i=>(en?'Simulation ':'Simulación ')+(i+1)}/>}
 readouts={<><Readout label={en?"Selected root action":"Acción de raíz seleccionada"} value={String(snap.selected)}/><Readout label={en?"Minimum / maximum Q":"Q mínimo / máximo"} value={num(snap.qmin,2)+' / '+num(snap.qmax,2)}/></>}>
 <Plot x={[-.12,1.12]} y={[-.12,1.12]} equal={false} height={270} ariaLabel={en?"Projection of root and successors in two latent dimensions":"Proyección de raíz y sucesores en dos dimensiones latentes"}>
  <PointMark at={root} r={7} color="var(--ink)"/><Label at={root} text={en?"root":"raíz"} offset={[20,0]}/>
  {snap.nodes.map(node=>{const point=node.latent as [number,number];return <g key={node.action}><Arrow from={root} to={point} color={node.action===0?'var(--viz-1)':'var(--viz-2)'}/><PointMark at={point} r={7} color={node.action===0?'var(--viz-1)':'var(--viz-2)'}/><Label at={point} text={'a='+node.action} offset={[0,-18]}/></g>})}
 </Plot>
 <div style={{padding:'0 16px 16px',fontSize:13,color:'var(--ink-2)'}}>{snap.nodes.map(node=><p key={node.action}>{en?'Action':'Acción'} {node.action}: N={node.visits}, Q={num(node.q,3)}, {en?'normalized Q':'Q normalizado'}={num(node.qnorm,3)}, {en?'predicted reward':'recompensa predicha'}={num(node.reward,3)}</p>)}
 <p>{en?'Last backup':'Última copia hacia atrás'}: {snap.backup.map(b=>'r '+num(b.reward,2)+' + 0,99 × c '+num(b.continuation,2)+' × v '+num(b.child_value,2)+' = '+num(b.backed,2)).join(' ; ')}</p></div></Widget>;
}
