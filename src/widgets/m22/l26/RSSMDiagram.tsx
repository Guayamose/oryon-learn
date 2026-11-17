import { useState } from 'react';
import { Widget, Select, Readout, Plot, Arrow, PointMark, Label, Player, useStepper } from '@/widgets/kit';

type Loss='recon'|'reward'|'dyn'|'rep';
const names:Record<Loss,string>={recon:'Reconstrucción',reward:'Recompensa',dyn:'KL dinámica',rep:'KL representación'};
const description:Record<Loss,string>={
  recon:'Posterior y salida',
  reward:'Posterior y recompensa',
  dyn:'Prior; posterior detenido',
  rep:'Posterior; prior detenido',
};
export default function RSSMDiagram(){
  const [loss,setLoss]=useState<Loss>('recon');
  const player=useStepper(4,{interval:700});
  const priorColor=loss==='dyn'?'var(--viz-2)':'var(--ink-3)';
  const postColor=loss==='rep'||loss==='recon'||loss==='reward'?'var(--viz-1)':'var(--ink-3)';
  const headColor=loss==='recon'||loss==='reward'?'var(--viz-3)':'var(--ink-3)';
  return <Widget hint="El color resalta la rama local con gradiente. El estado recurrente también recibe gradientes a través del tiempo."
    onReset={()=>{setLoss('recon');player.reset();}}
    controls={<><Select label="Pérdida" value={loss} onChange={setLoss}
      options={(Object.keys(names) as Loss[]).map(k=>({value:k,label:names[k]}))} />
      <Player stepper={player} label={s=>'Instante '+s} /></>}
    readouts={<><Readout label="Flujo local" value={description[loss]} />
      <Readout label="Tiempo representado" value={String(player.step)} /></>}>
    <Plot x={[-3,5]} y={[-1,3]} equal={false} height={290} grid={false} axes={false}
      ariaLabel="Flujo local de prior, posterior y pérdidas de una RSSM">
      <Arrow from={[-2,2]} to={[-.15,2]} color="var(--ink-3)" />
      <Arrow from={[.15,2]} to={[1.8,2]} color={priorColor} />
      <Arrow from={[.15,1.9]} to={[1.8,.6]} color={postColor} />
      <Arrow from={[-1.8,.5]} to={[1.8,.5]} color={postColor} />
      <Arrow from={[2.2,.5]} to={[3.8,.5]} color={headColor} />
      <Arrow from={[2.15,.6]} to={[3.85,1.9]} color="var(--ink-3)" dashed />
      <PointMark at={[-2,2]} color="var(--ink-2)" r={6} />
      <PointMark at={[0,2]} color="var(--ink-2)" r={6} />
      <PointMark at={[2,2]} color={priorColor} r={6} />
      <PointMark at={[-2,.5]} color="var(--ink-2)" r={6} />
      <PointMark at={[2,.5]} color={postColor} r={6} />
      <PointMark at={[4,.5]} color={headColor} r={6} />
      <PointMark at={[4,2]} color="var(--ink-2)" r={6} />
      <Label at={[-2,2]} text="previo" offset={[0,-18]} />
      <Label at={[0,2]} text={'h, t='+player.step} offset={[0,-18]} />
      <Label at={[2,2]} text="prior" offset={[0,-18]} />
      <Label at={[-2,.5]} text="imagen" offset={[0,-18]} />
      <Label at={[2,.5]} text="posterior" offset={[0,22]} />
      <Label at={[4,.5]} text={loss==='reward'?'recompensa':'salida'} offset={[0,22]} />
      <Label at={[4,2]} text="h siguiente" offset={[0,-18]} />
    </Plot>
  </Widget>;
}

