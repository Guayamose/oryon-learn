import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Slider, Toggle, Readout, Legend, rng, num, type Vec2 } from '@/widgets/kit';

/** Integración plana de IMU, correcciones GNSS y covarianza simplificada. */
export default function InertialDrift({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [ba,setBa]=useState(0.05), [bg,setBg]=useState(0.01), [sigma,setSigma]=useState(0.03), [gyroNoise,setGyroNoise]=useState(0.002), [gnss,setGnss]=useState(true), [step,setStep]=useState(200);
  const data=useMemo(()=>{
    const gen=rng(12), gps=rng(13), dt=0.1, omega=0.18, speed=1.5;
    let x=0,y=0,vx=speed,vy=0,theta=0;
    let p00=0.01,p01=0,p11=0.01;
    const truth:Vec2[]=[], est:Vec2[]=[], variances:number[]=[];
    for(let k=0;k<=200;k++) {
      const time=k*dt, a=omega*time;
      const tx=speed/omega*Math.sin(a), ty=speed/omega*(1-Math.cos(a));
      truth.push([tx,ty]);est.push([x,y]);variances.push(p00);
      if(k===200) break;
      // f_body=(0,vω); los errores se aplican antes de girar al mundo.
      const ax=ba+gen.normal(0,sigma), ay=speed*omega+gen.normal(0,sigma);
      const awx=Math.cos(theta)*ax-Math.sin(theta)*ay, awy=Math.sin(theta)*ax+Math.cos(theta)*ay;
      x+=vx*dt+0.5*awx*dt*dt;y+=vy*dt+0.5*awy*dt*dt;vx+=awx*dt;vy+=awy*dt;
      theta+=(omega+bg+gen.normal(0,gyroNoise))*dt;
      const n00=p00+2*dt*p01+dt*dt*p11+0.25*dt**4*sigma*sigma;
      const n01=p01+dt*p11+0.5*dt**3*sigma*sigma, n11=p11+dt*dt*sigma*sigma;
      p00=n00;p01=n01;p11=n11;
      if(gnss && (k+1)%10===0) {
        const aa=(k+1)*dt*omega, zx=speed/omega*Math.sin(aa)+gps.normal(0,0.3), zy=speed/omega*(1-Math.cos(aa))+gps.normal(0,0.3);
        const k0=p00/(p00+0.09),k1=p01/(p00+0.09), dx=zx-x,dy=zy-y;
        x+=k0*dx;y+=k0*dy;vx+=k1*dx;vy+=k1*dy;
        p11-=k1*p01;p01*=1-k0;p00*=1-k0;
      }
    }
    return {truth,est,variances};
  },[ba,bg,sigma,gyroNoise,gnss]);
  const p=data.est[step], q=data.truth[step], r=2*Math.sqrt(Math.max(0,data.variances[step]));
  const ellipse:Vec2[]=Array.from({length:65},(_,i)=>[p[0]+r*Math.cos(i*Math.PI/32),p[1]+r*Math.sin(i*Math.PI/32)]);
  const shown=[...data.truth.slice(0,step+1),...data.est.slice(0,step+1),...ellipse];
  const xd:Vec2=[Math.min(-12,...shown.map(v=>v[0]-1)),Math.max(16,...shown.map(v=>v[0]+1))];
  const yd:Vec2=[Math.min(-4,...shown.map(v=>v[1]-1)),Math.max(22,...shown.map(v=>v[1]+1))];
  return <Widget layout="bottom" hint={english ? "Add biases and compare with GNSS on or off. Covariance ignores bias and should not be interpreted as guaranteed coverage." : "Añade sesgos y compara con GNSS activado o desactivado. La covarianza ignora el sesgo y no debe interpretarse como cobertura garantizada."} onReset={()=>{setBa(0.05);setBg(0.01);setSigma(0.03);setGyroNoise(0.002);setGnss(true);setStep(200);}}
    controls={<><Slider label={english ? "Acceleration bias (m/s²)" : "Sesgo de aceleración (m/s²)"} value={ba} min={0} max={0.12} step={0.01} onChange={setBa}/><Slider label={english ? "Gyro bias (rad/s)" : "Sesgo de giro (rad/s)"} value={bg} min={0} max={0.03} step={0.001} format={v=>num(v,3)} onChange={setBg}/><Slider label={english ? "Acceleration noise per sample (m/s²)" : "Ruido de aceleración por muestra (m/s²)"} value={sigma} min={0} max={0.1} step={0.01} onChange={setSigma}/><Slider label={english ? "Gyro noise per sample (rad/s)" : "Ruido de giro por muestra (rad/s)"} value={gyroNoise} min={0} max={0.02} step={0.001} format={v=>num(v,3)} onChange={setGyroNoise}/><Slider label={english ? "Time (s)" : "Tiempo (s)"} value={step} min={0} max={200} step={1} format={v=>num(v/10,1)} onChange={setStep}/><Toggle label={english ? "GNSS corrections at 1 Hz" : "Correcciones GNSS a 1 Hz"} checked={gnss} onChange={setGnss}/></>}
    readouts={<><Readout label={english ? "Position error (m)" : "Error de posición (m)"} value={num(Math.hypot(p[0]-q[0],p[1]-q[1]),2)}/><Readout label={english ? "Declared deviation (m)" : "Desviación declarada (m)"} value={num(Math.sqrt(data.variances[step]),2)}/></>}>
    <Legend items={[{label:(english ? "True trajectory (solid, filled endpoint)" : "Trayectoria verdadera (continua, extremo lleno)"),color:'var(--viz-1)',kind:'line'},{label:(english ? "Estimate (dashed, hollow endpoint)" : "Estimación (discontinua, extremo hueco)"),color:'var(--viz-5)',kind:'dash'},{label:(english ? "Simplified 2σ radius (closed curve)" : "Radio 2σ simplificado (curva cerrada)"),color:'var(--ink-2)',kind:'dash'}]}/>
    <Plot x={xd} y={yd} equal={false} height={320} xLabel="x (m)" yLabel="y (m)" ariaLabel={english ? "True and estimated IMU trajectory" : "Trayectoria verdadera y estimada de la IMU"}>
      <Curve points={data.truth.slice(0,step+1)} color="var(--viz-1)" width={2}/><Curve points={data.est.slice(0,step+1)} color="var(--viz-5)" width={2} dashed/><Curve points={ellipse} color="var(--ink-2)" dashed/><PointMark at={q} color="var(--viz-1)" label={english ? "True" : "Real"} labelOffset={[10,-12]}/><PointMark at={p} color="var(--viz-5)" hollow label={english ? "Estimate" : "Estimación"} labelOffset={[-70,18]}/>
    </Plot>
  </Widget>;
}
