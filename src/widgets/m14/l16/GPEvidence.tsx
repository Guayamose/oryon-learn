import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, HeatmapImage, Slider, Readout, Legend, useThemeTokens, num, type Vec2 } from '@/widgets/kit';
import { grid, kernel, posterior } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';

// Serie del ejemplo reproducible de scikit-learn: RandomState(0) para x y (1) para ruido.
const X = [2.7440675196366238,3.5759468318620975,3.0138168803582195,2.724415914984484,2.1182739966945237,3.2294705653332807,2.1879360563134624,4.4588650039103985,4.818313802505147,1.9172075941288886,3.958625190413323,2.644474598764522,2.8402228054696614,4.627983191463305,0.3551802909894347,0.43564649850770354,0.1010919872016286,4.16309922773969,3.8907837547492523,4.3500607412340955];
const Y = [1.9166266700238768,-0.647899814047608,0.7155568489253521,1.1275754327342764,0.8311977163949743,-0.4510520612902537,1.3003977288658641,0.9960798075012377,1.5456448740033635,-0.08169199361308464,0.3017134768715284,0.8788039177847582,1.1891496604304999,1.352895112588185,1.7151816881107318,1.135423896498751,0.7469197987076347,0.15964582606567418,-0.2669311671429454,1.1400012551604304];
const TEST = grid(0, 5, 80);
const SIDE = 30;
/** Mapa evaluado sobre log10 longitud y log10 varianza de ruido; señal fija 0.36. */
export default function GPEvidence({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [scale, setScale] = useState(-0.35);
  const [noise, setNoise] = useState(-0.82);
  const tokens = useThemeTokens();
  const values = useMemo(() => Array.from({ length: SIDE }, (_, j) => Array.from({ length: SIDE }, (_, i) => {
    const lx = -2 + i * 6 / (SIDE - 1);
    const ln = -2 + j * 3 / (SIDE - 1);
    return posterior(X, Y, [], kernel('rbf', 10 ** lx, 0.36), 10 ** ln).logEvidence;
  })), []);
  const heat = useMemo(() => (x: number, y: number) => values[Math.max(0, Math.min(SIDE-1, Math.round((y+2)/3*(SIDE-1))))][Math.max(0, Math.min(SIDE-1, Math.round((x+2)/6*(SIDE-1))))], [values]);
  const color = useMemo(() => (v: number) => tokens.seq[Math.max(0, Math.min(6, Math.floor((Math.max(-40, Math.min(-20, v)) + 40) / 20 * 6)))], [tokens.seq]);
  const fit = useMemo(() => posterior(X, Y, TEST, kernel('rbf', 10 ** scale, 0.36), 10 ** noise), [scale, noise]);
  const choose = ([x, y]: Vec2) => { setScale(Math.max(-2, Math.min(4, x))); setNoise(Math.max(-2, Math.min(1, y))); };
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Click the map or use controls. Compare a short scale with little noise and a long scale with high noise.':'Pulsa el mapa o usa los controles. Compara una escala corta con poco ruido y una larga con ruido alto.'} onReset={() => { setScale(-0.35); setNoise(-0.82); }}
    controls={<><Slider label={en?'log10 length':'log10 longitud'} value={scale} min={-2} max={4} step={0.05} onChange={setScale} /><Slider label={en?'log10 noise variance':'log10 varianza del ruido'} value={noise} min={-2} max={1} step={0.05} onChange={setNoise} /></>}
    readouts={<><Readout label={en?'Length':'Longitud'} value={num(10 ** scale, 3)} /><Readout label={en?'Noise variance':'Varianza del ruido'} value={num(10 ** noise, 3)} /><Readout label={en?'Log evidence':'Log evidencia'} value={num(fit.logEvidence, 2)} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en?'Log evidence, visually clipped between −40 and −20. The vertical axis is log10 noise, from −2 at bottom to 1 at top.':'Log evidencia, recortada visualmente entre −40 y −20. El eje vertical es log10 del ruido, de −2 abajo a 1 arriba.'}</p>
    <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0 0.5rem 0.5rem' }}>
      <span>≤ −40</span>{[100, 200, 300, 400, 500, 600, 700].map(v => <span key={v} style={{ display: 'inline-block', width: '1.3rem', height: '0.65rem', backgroundColor: `var(--seq-${v})` }} />)}<span>≥ −20</span>
    </div>
    <Plot x={[-2, 4]} y={[-2, 1]} equal={false} height={220} grid={false} axes={false} ticks={false} onClick={choose} ariaLabel={en?'Log evidence map; click to select parameters':'Mapa de log evidencia; pulsa para seleccionar parámetros'}>
      <g style={{ pointerEvents: 'none' }}><HeatmapImage f={heat} color={color} resolution={90} /><PointMark at={[scale, noise]} color="var(--ink)" r={6} hollow /></g>
    </Plot>
    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0 0.5rem 0.5rem' }}><span>−2</span><span>{en?'log10 length':'log10 longitud'}</span><span>4</span></div>
    <Legend items={[{ label: en?'Posterior mean':'Media posterior', color: 'var(--viz-1)', kind: 'line' }, { label: en?'Observations':'Observaciones', color: 'var(--ink-2)', kind: 'dot' }]} />
    <Plot x={[0, 5]} y={[-2, 3]} equal={false} height={220} xLabel="x" yLabel="y" ariaLabel={en?'GP fit corresponding to map point':'Ajuste GP correspondiente al punto del mapa'}>
      <Curve points={TEST.map((x, i) => [x, fit.mean[i]])} color="var(--viz-1)" />
      {X.map((x, i) => <PointMark key={i} at={[x, Y[i]]} color="var(--ink-2)" r={4} />)}
    </Plot>
  </Widget>;
}
