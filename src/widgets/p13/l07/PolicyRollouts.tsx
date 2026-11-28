import { useState } from 'react';
import { Widget, Slider, Select, Readout, Legend, r2, useWidth, pct } from '@/widgets/kit';

export type Frame = { agent: number[]; object: number[]; angle: number; coverage: number };
export type Episode = { policy: string; seed: number; success: boolean; frames: Frame[] };

const contour: [number, number][] = [[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]];
function polygon(x: number, y: number, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return contour.map(([a,b]) => `${r2(x+c*a-s*b)},${r2(512-(y+s*a+c*b))}`).join(' ');
}

/** Reproducción de estados registrados, sin interpolar ni fabricar trayectorias. */
export default function PolicyRollouts({ episodes, locale = 'es' }: { episodes: Episode[]; locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const policies = Array.from(new Set(episodes.map(e => e.policy)));
  const seeds = Array.from(new Set(episodes.map(e => e.seed))).sort((a,b) => a-b);
  const [policy, setPolicy] = useState(policies[0]);
  const [seed, setSeed] = useState(String(seeds[0]));
  const [step, setStep] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(480, 240);
  const ep = episodes.find(e => e.policy === policy && e.seed === Number(seed));
  const maxStep = Math.max(0,(ep?.frames.length ?? 1)-1);
  const index = Math.min(step,maxStep);
  const frame = ep?.frames[index];
  return <Widget hint={en ? 'Compare policies from the same seed and step through their recorded states.' : 'Compara políticas desde la misma semilla y recorre sus estados registrados.'} onReset={() => { setPolicy(policies[0]); setSeed(String(seeds[0])); setStep(0); }}
    controls={<><Select label={en ? 'Policy' : 'Política'} value={policy} onChange={v => { setPolicy(v); setStep(0); }} options={policies.map(v => ({value:v,label:v}))} />
      <Select label={en ? 'Initial seed' : 'Semilla inicial'} value={seed} onChange={v => { setSeed(v); setStep(0); }} options={seeds.map(v => ({value:String(v),label:String(v)}))} />
      <Slider label={en ? 'Recorded step' : 'Paso registrado'} value={index} min={0} max={Math.max(1,maxStep)} step={1} onChange={setStep} /></>}
    readouts={<><Readout label={en ? 'Coverage' : 'Cobertura'} value={frame ? pct(frame.coverage) : (en ? 'No record' : 'Sin registro')} /><Readout label={en ? 'Episode outcome' : 'Resultado del episodio'} value={ep ? (ep.success ? (en ? 'Success' : 'Éxito') : (en ? 'Failure' : 'Sin éxito')) : (en ? 'No record' : 'Sin registro')} /></>}>
    <Legend items={[{label:en ? 'Target' : 'Meta',color:'var(--viz-3)',kind:'line'},{label:en ? 'Object' : 'Objeto',color:'var(--viz-1)',kind:'line'},{label:en ? 'Pusher' : 'Empujador',color:'var(--viz-2)',kind:'dot'}]} />
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width={width} height={width} viewBox="0 0 512 512" role="img" aria-label={en ? 'Recorded T-pushing state' : 'Estado registrado del empuje en T'}>
        <rect x="0" y="0" width="512" height="512" fill="var(--viz-surface)" stroke="var(--viz-grid)" />
        <polygon points={polygon(256,256,Math.PI/4)} fill="var(--viz-3)" fillOpacity="0.25" stroke="var(--viz-3)" strokeWidth="3" />
        {frame && <><polygon points={polygon(frame.object[0],frame.object[1],frame.angle)} fill="var(--viz-1)" fillOpacity="0.4" stroke="var(--viz-1)" strokeWidth="3" />
          <circle cx={r2(frame.agent[0])} cy={r2(512-frame.agent[1])} r="15" fill="var(--viz-2)" /></>}
      </svg>
    </div>
  </Widget>;
}
