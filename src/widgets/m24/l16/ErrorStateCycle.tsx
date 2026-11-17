import { Widget, Readout, Legend, Player, useStepper, useThemeTokens, num } from '@/widgets/kit';
import { Scene3D, Arrow3D, Curve3D } from '@/widgets/kit/Scene3D';

/** Secuencia ESKF reducida a un giro alrededor del eje z. */
export default function ErrorStateSteps() {
  const stepper=useStepper(6,{interval:1100}), t=useThemeTokens();
  const prior=0.15, measurement=0.30, P=0.09, V=0.04;
  const gain=P/(P+V), delta=gain*(measurement-prior), posterior=(1-gain)*P;
  const angle=stepper.step>=4 ? prior+delta : prior;
  const notes=['Parte de un nominal y una covarianza.','Propaga el nominal con el giro medido.','Propaga la covarianza del error.','La medida produce innovación y corrección tangente.','Inyecta la corrección por la derecha en la orientación.','Reinicia la media del error y transforma la covarianza.'];
  return <Widget layout="bottom" hint="Avanza los seis pasos. El ejemplo es un único eje: muestra la mecánica, no un filtro inercial completo." onReset={stepper.reset}
    controls={<Player stepper={stepper} label={s=>`paso ${s+1} de 6`}/>}
    readouts={<><Readout label="Orientación nominal (rad)" value={num(angle,3)}/><Readout label="Corrección tangente (rad)" value={stepper.step>=3 && stepper.step<5 ? num(delta,3) : '0'} /><Readout label="Varianza angular" value={num(stepper.step>=3 ? posterior : P,3)}/></>}>
    <Legend items={[{label:'Marco de referencia',color:'var(--ink-2)',kind:'arrow'},{label:'Eje nominal',color:'var(--viz-1)',kind:'arrow'},{label:'Medida angular',color:'var(--viz-5)',kind:'arrow'}]}/>
    <Scene3D height={300} camera={[0,-3,3]} extent={1} grid={false} axes={false} ariaLabel="Orientación nominal y orientación observada en torno al eje z">
      <Arrow3D to={[1,0,0]} color={t.ink2}/><Arrow3D to={[0,1,0]} color={t.ink2}/>
      <Arrow3D to={[Math.cos(angle),Math.sin(angle),0]} color={t.viz[0]}/><Arrow3D to={[-Math.sin(angle),Math.cos(angle),0]} color={t.viz[0]}/>
      <Arrow3D to={[Math.cos(measurement),Math.sin(measurement),0]} color={t.viz[4]}/>
      {stepper.step>=3 && stepper.step<5 && <Curve3D points={Array.from({length:16},(_,i)=>{const a=prior+delta*i/15;return [1.25*Math.cos(a),1.25*Math.sin(a),0] as [number,number,number];})} color={t.viz[4]} width={3}/>}
    </Scene3D>
    <p style={{color:'var(--ink)',padding:'0 1rem'}}>{notes[stepper.step]}</p>
  </Widget>;
}
