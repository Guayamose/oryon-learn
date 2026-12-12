import { Widget, Readout, Legend, Player, useStepper, useThemeTokens, num } from '@/widgets/kit';
import { Scene3D, Arrow3D, Curve3D, Label3D } from '@/widgets/kit/Scene3D';

/** Secuencia ESKF reducida a un giro alrededor del eje z. */
export default function ErrorStateSteps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const stepper=useStepper(6,{interval:1100}), t=useThemeTokens();
  const prior=0.15, measurement=0.30, P=0.09, V=0.04;
  const gain=P/(P+V), delta=gain*(measurement-prior), posterior=(1-gain)*P;
  const angle=stepper.step>=4 ? prior+delta : prior;
  const notes = english ? ['Start with a nominal state and covariance.','Propagate the nominal state using measured rotation.','Propagate the error covariance.','The measurement produces an innovation and tangent correction.','Inject the correction on the right of the orientation.','Reset the error mean and transform the covariance.'] : ['Parte de un nominal y una covarianza.','Propaga el nominal con el giro medido.','Propaga la covarianza del error.','La medida produce innovación y corrección tangente.','Inyecta la corrección por la derecha en la orientación.','Reinicia la media del error y transforma la covarianza.'];
  return <Widget layout="bottom" hint={english ? "Advance through six steps. This single-axis example shows the mechanics, not a full inertial filter." : "Avanza los seis pasos. El ejemplo es un único eje: muestra la mecánica, no un filtro inercial completo."} onReset={stepper.reset}
    controls={<Player stepper={stepper} label={s=>english ? `step ${s+1} of 6` : `paso ${s+1} de 6`}/>}
    readouts={<><Readout label={english ? "Nominal orientation (rad)" : "Orientación nominal (rad)"} value={num(angle,3)}/><Readout label={english ? "Tangent correction (rad)" : "Corrección tangente (rad)"} value={stepper.step>=3 && stepper.step<5 ? num(delta,3) : '0'} /><Readout label={english ? "Angular variance" : "Varianza angular"} value={num(stepper.step>=3 ? posterior : P,3)}/></>}>
    <Legend items={[{label:(english ? "Reference frame (X, Y)" : "Marco de referencia (X, Y)"),color:'var(--ink-2)',kind:'arrow'},{label:(english ? "Nominal axis (N)" : "Eje nominal (N)"),color:'var(--viz-1)',kind:'arrow'},{label:(english ? "Angular measurement (M)" : "Medida angular (M)"),color:'var(--viz-5)',kind:'arrow'}]}/>
    <Scene3D height={300} camera={[0,-3,3]} extent={1} grid={false} axes={false} ariaLabel={english ? "Nominal and observed orientation around the z axis" : "Orientación nominal y orientación observada en torno al eje z"}>
      <Arrow3D to={[1,0,0]} color={t.ink2}/><Arrow3D to={[0,1,0]} color={t.ink2}/>
      <Arrow3D to={[Math.cos(angle),Math.sin(angle),0]} color={t.viz[0]}/><Arrow3D to={[-Math.sin(angle),Math.cos(angle),0]} color={t.viz[0]}/>
      <Arrow3D to={[Math.cos(measurement),Math.sin(measurement),0]} color={t.viz[4]}/>
      <Label3D at={[1.15,-0.17,0]} text="X"/><Label3D at={[-0.17,1.15,0]} text="Y"/>
      <Label3D at={[1.18*Math.cos(angle),1.18*Math.sin(angle),0]} text="N"/><Label3D at={[1.5*Math.cos(measurement),1.5*Math.sin(measurement),0]} text="M"/>
      {stepper.step>=3 && stepper.step<5 && <Curve3D points={Array.from({length:16},(_,i)=>{const a=prior+delta*i/15;return [1.25*Math.cos(a),1.25*Math.sin(a),0] as [number,number,number];})} color={t.viz[4]} width={3}/>}
    </Scene3D>
    <p style={{color:'var(--ink)',padding:'0 1rem'}}>{notes[stepper.step]}</p>
  </Widget>;
}
