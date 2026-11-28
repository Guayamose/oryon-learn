import { useId, useRef, useState, type PointerEvent } from 'react';
import { Legend, Readout, Slider, Widget, fmt, r2, useWidth } from '@/widgets/kit';

type Key = 'c0' | 'c1' | 't0' | 't1';
type Means = Record<Key, number>;
const DEFAULTS: Means = { c0: 23.3, c1: 21.2, t0: 20.4, t1: 22.1 };

/** Las cuatro medias fijan DiD; delta fija una hipótesis contrafactual adicional. */
export function didFromMeans(m: Means, delta: number) {
  const controlChange = m.c1 - m.c0;
  const treatedChange = m.t1 - m.t0;
  const parallel = m.t0 + controlChange;
  const modelCounterfactual = parallel + delta;
  return { controlChange, treatedChange, parallel, modelCounterfactual,
    did: treatedChange - controlChange, modeledEffect: m.t1 - modelCounterfactual };
}

export default function DidFourMeans({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [means, setMeans] = useState<Means>(DEFAULTS);
  const [delta, setDelta] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const arrowId = useId().replaceAll(':', '');
  const dragging = useRef<{ key: Key; lo: number; hi: number } | null>(null);
  const [inDrag, setInDrag] = useState(false);
  const result = didFromMeans(means, delta);
  const values = [...Object.values(means), result.parallel, result.modelCounterfactual];
  const low = Math.min(...values), high = Math.max(...values), pad = Math.max(1, (high-low)*.18);
  const lo = inDrag && dragging.current ? dragging.current.lo : low-pad;
  const hi = inDrag && dragging.current ? dragging.current.hi : high+pad;
  const height = 285, top = 18, bottom = 42, left = 52, right = 60;
  const x0 = left, x1 = width-right;
  const sy = (v: number) => top + (hi-v) * (height-top-bottom)/(hi-lo);
  const assign = (key: Key, value: number) => setMeans(old => ({ ...old, [key]: value }));
  const startDrag = (e: PointerEvent<SVGCircleElement>, key: Key) => {
    dragging.current = { key, lo, hi };
    setInDrag(true);
    e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const moveDrag = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragging.current;
    if (!drag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const py = (e.clientY-rect.top)*height/rect.height;
    const v = drag.hi - (py-top)/(height-top-bottom)*(drag.hi-drag.lo);
    assign(drag.key, Math.max(0, Math.min(40, Math.round(v*10)/10)));
  };
  const endDrag = () => { dragging.current = null; setInDrag(false); };
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  return <Widget locale={locale} layout="bottom" ariaLabel={en ? "Four difference-in-differences means" : "Cuatro medias de diferencias en diferencias"}
    hint={en ? "Drag the points or use the sliders; change the counterfactual deviation to explore the assumption." : "Arrastra los puntos o usa los deslizadores; cambia la desviación contrafactual para explorar el supuesto."}
    onReset={() => { setMeans(DEFAULTS); setDelta(0); }}
    controls={<><Slider label={en ? "Control before" : "Control antes"} min={0} max={40} step={.1} value={means.c0} onChange={v => assign('c0', v)} />
      <Slider label={en ? "Control after" : "Control después"} min={0} max={40} step={.1} value={means.c1} onChange={v => assign('c1', v)} />
      <Slider label={en ? "Treated before" : "Tratado antes"} min={0} max={40} step={.1} value={means.t0} onChange={v => assign('t0', v)} />
      <Slider label={en ? "Treated after" : "Tratado después"} min={0} max={40} step={.1} value={means.t1} onChange={v => assign('t1', v)} />
      <Slider label={en ? "Hypothetical counterfactual deviation" : "Desviación contrafactual hipotética"} min={-5} max={5} step={.1} value={delta} onChange={setDelta} /></>}
    readouts={<><Readout label={en ? "Control change" : "Cambio del control"} value={fmt(result.controlChange, 2)} />
      <Readout label={en ? "Treated change" : "Cambio del tratado"} value={fmt(result.treatedChange, 2)} />
      <Readout label={en ? "Observed DiD" : "DiD observado"} value={fmt(result.did, 2)} emphasis />
      <Readout label={en ? "Counterfactual under parallel trends" : "Contrafactual si paralelo"} value={fmt(result.parallel, 2)} />
      <Readout label={en ? "Effect under the chosen deviation" : "Efecto bajo la desviación elegida"} value={fmt(result.modeledEffect, 2)} /></>}>
    <p style={paragraph}>{en ? "The four filled points are observed means. The dashed line projects the control change onto the treated group: its endpoint is the assumed untreated outcome under parallel trends." : "Los cuatro puntos llenos son medias observadas. La línea discontinua proyecta el cambio del control sobre el grupo tratado: su extremo es el resultado que se supone sin tratamiento si hay tendencias paralelas."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height={height} viewBox={'0 0 '+width+' '+height} role="img" aria-label={en ? "Before and after means, parallel counterfactual and difference-in-differences effect" : "Medias antes y después, contrafactual paralelo y efecto de diferencias en diferencias"}
        style={{ touchAction: 'none' }} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
        <defs><marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="var(--viz-3)" /></marker></defs>
        {[0, .5, 1].map(k => { const v = lo+(hi-lo)*k; return <g key={k}>
          <line x1={left} x2={width-right+38} y1={r2(sy(v))} y2={r2(sy(v))} stroke="var(--line)" />
          <text x={left-7} y={r2(sy(v)+4)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{fmt(v, 1)}</text>
        </g>; })}
        <line x1={x0-6} y1={r2(sy(means.c0))} x2={x1-6} y2={r2(sy(means.c1))} stroke="var(--viz-1)" strokeWidth="2.4" />
        <line x1={x0+6} y1={r2(sy(means.t0))} x2={x1+6} y2={r2(sy(means.t1))} stroke="var(--viz-2)" strokeWidth="2.4" />
        <line x1={x0+6} y1={r2(sy(means.t0))} x2={x1+6} y2={r2(sy(result.parallel))} stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4" />
        {delta !== 0 && <line x1={x0+6} y1={r2(sy(means.t0))} x2={x1+6} y2={r2(sy(result.modelCounterfactual))} stroke="var(--viz-7)" strokeWidth="2" strokeDasharray="2 4" />}
        <circle cx={x1+6} cy={r2(sy(result.parallel))} r="5" fill="var(--surface)" stroke="var(--viz-2)" strokeWidth="2" />
        {delta !== 0 && <circle cx={x1+6} cy={r2(sy(result.modelCounterfactual))} r="4.5" fill="var(--surface)" stroke="var(--viz-7)" strokeWidth="2" />}
        <line x1={x1+22} x2={x1+22} y1={r2(sy(result.parallel))} y2={r2(sy(means.t1))} stroke="var(--viz-3)" strokeWidth="2" markerEnd={'url(#'+arrowId+')'} />
        {(['c0','c1','t0','t1'] as Key[]).map(key => {
          const x = (key.endsWith('0') ? x0 : x1) + (key[0] === 'c' ? -6 : 6);
          return <circle key={key} cx={x} cy={r2(sy(means[key]))} r="6" fill={key[0] === 'c' ? 'var(--viz-1)' : 'var(--viz-2)'} stroke="var(--surface)" strokeWidth="1.5" style={{ cursor: 'grab' }} onPointerDown={e => startDrag(e, key)} />;
        })}
        <text x={x0} y={height-16} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en ? 'Before' : 'Antes'}</text>
        <text x={x1} y={height-16} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en ? 'After' : 'Después'}</text>
      </svg>
    </div>
    <Legend items={[{ label: en ? 'Observed control' : 'Control observado', color: 'var(--viz-1)' }, { label: en ? 'Observed treated' : 'Tratado observado', color: 'var(--viz-2)' }, { label: en ? 'Untreated treated group under parallel trends' : 'Tratado sin tratamiento si paralelo', color: 'var(--viz-2)', kind: 'dash' }, { label: en ? 'Observed DiD' : 'DiD observado', color: 'var(--viz-3)', kind: 'arrow' }, ...(delta !== 0 ? [{ label: en ? 'Another hypothetical counterfactual' : 'Otro contrafactual hipotético', color: 'var(--viz-7)', kind: 'dash' as const }] : [])]} />
    <p style={paragraph}>{en ? <>The chosen deviation adds {fmt(delta, 2)} to the change the treated group would have had without treatment, relative to the control change. Under this additional assumption, the counterfactual is {fmt(result.modelCounterfactual, 2)} and the modeled effect is DiD minus the deviation. The deviation is not observed in the four means: it cannot be deduced from this graph or a prior trend alone.</> : <>La desviación elegida suma {fmt(delta, 2)} al cambio que habría tenido el grupo tratado sin tratamiento, respecto al cambio del control. Con esa hipótesis adicional, el contrafactual es {fmt(result.modelCounterfactual, 2)} y el efecto modelado es DiD menos desviación. La desviación no se observa en las cuatro medias: no puede deducirse de este gráfico ni de una tendencia previa por sí sola.</>}</p>
    <p style={paragraph}>{en ? "Interpreting DiD as ATT requires parallel trends in untreated outcomes, no anticipation and consistency, as well as appropriate comparability. The four means identify the observed difference; they do not verify these assumptions." : "Para interpretar DiD como ATT hacen falta tendencias paralelas para los resultados sin tratamiento, ausencia de anticipación y consistencia, además de la comparabilidad apropiada. Las cuatro medias identifican la diferencia observada, no verifican esos supuestos."}</p>
  </Widget>;
}
