import { useState } from 'react';
import { Readout, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

type Triple = [number, number, number];
const memory = (n: number, T: number, k: number): Triple => [n * n + T * n, n * n + k * n, n * n + n ** 3];
const work = (n: number, T: number): Triple => [T * n ** 2, T * n ** 2, T * n ** 4];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
const NAMES = ['BPTT', 'Truncado sin solape', 'RTRL'];

export default function RTRLCostExplorer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const names = english ? ['BPTT', 'Non-overlapping truncation', 'RTRL'] : NAMES;
  const [expN, setExpN] = useState(4), [expT, setExpT] = useState(10), [expK, setExpK] = useState(5);
  const narrow = useNarrow();
  const n = 2 ** expN, T = 2 ** expT, k = Math.min(2 ** expK, T);
  const width = narrow ? 360 : 620;
  const reset = () => { setExpN(4); setExpT(10); setExpK(5); };
  const chart = (kind: 'memory' | 'work') => {
    const all = Array.from({ length: 8 }, (_, i) => kind === 'memory' ? memory(2 ** (i + 1), T, k) : work(2 ** (i + 1), T));
    const topValue = Math.max(...all.flat().map(Math.log10));
    const x = (i: number) => r2(46 + (width - 66) * i / 7);
    const y = (value: number) => r2(160 - 145 * Math.log10(value) / topValue);
    return <svg viewBox={`0 0 ${width} 196`} width="100%" role="img" aria-label={english ? `Estimated ${kind === 'memory' ? 'memory' : 'computation'} for state sizes 2 to 256. Both axes use logarithmic scales.` : `${kind === 'memory' ? 'Memoria' : 'Cómputo'} estimado para tamaños de estado de 2 a 256. Ambos ejes usan escala logarítmica.`}>
      <line x1="46" y1="160" x2={width - 20} y2="160" stroke="var(--line)" />
      <line x1={x(expN - 1)} y1="15" x2={x(expN - 1)} y2="160" stroke="var(--ink-2)" strokeDasharray="3 3" />
      {[0, 1, 2].map(j => <polyline key={j} points={all.map((values, i) => `${x(i)},${y(values[j])}`).join(' ')} fill="none" stroke={COLORS[j]} strokeWidth="3" strokeDasharray={j === 1 ? '7 4' : j === 2 ? '2 3' : undefined} />)}
      <text x="2" y="20" fill="var(--ink-2)" fontSize="11">10^{num(topValue, 1)}</text>
      <text x="16" y="164" fill="var(--ink-2)" fontSize="11">1</text>
      <text x="46" y="181" fill="var(--ink-2)" fontSize="11" textAnchor="middle">2</text>
      <text x={width - 20} y="181" fill="var(--ink-2)" fontSize="11" textAnchor="end">256</text>
      <text x={r2(width / 2)} y="194" fill="var(--ink-2)" fontSize="11" textAnchor="middle">{english ? 'n, logarithmic axis' : 'n, eje logarítmico'}</text>
    </svg>;
  };
  const m = memory(n, T, k), ops = work(n, T);
  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Cost orders of BPTT and RTRL' : 'Órdenes de coste de BPTT y RTRL'} onReset={reset}
    hint={english ? 'Explore sequence length and state size; the curves are counts from a cost model, not measured times.' : 'Explora la longitud y el tamaño del estado; las curvas son recuentos de un modelo de coste, no tiempos medidos.'}
    controls={<>
      <Slider label={english ? 'State exponent n = 2^x' : 'Exponente del estado n = 2^x'} min={1} max={8} step={1} value={expN} onChange={setExpN} />
      <Slider label={english ? 'Step exponent T = 2^x' : 'Exponente de pasos T = 2^x'} min={7} max={16} step={1} value={expT} onChange={setExpT} />
      <Slider label={english ? 'Window exponent k = 2^x' : 'Exponente de ventana k = 2^x'} min={1} max={7} step={1} value={expK} onChange={setExpK} />
    </>}
    readouts={<>
      <Readout label={english ? 'State n' : 'Estado n'} value={num(n, 0)} /><Readout label={english ? 'Length T' : 'Longitud T'} value={num(T, 0)} /><Readout label={english ? 'Window k' : 'Ventana k'} value={num(k, 0)} />
      <Readout label={english ? 'RTRL / BPTT work ratio' : 'Cociente de trabajo RTRL / BPTT'} value={num(ops[2] / ops[0], 0)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'We count scalars and dominant operations in a dense single-stream RNN with n² recurrent parameters. This is an order-of-growth model with unit coefficients, not a measurement of actual memory or speed.' : 'Contamos escalares y operaciones dominantes en una RNN densa de un flujo, con n² parámetros recurrentes. Es un modelo de órdenes con coeficientes uno: no es una medición de memoria real ni de velocidad.'}</p>
    <p style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{english ? 'Approximate memory, in scalars' : 'Memoria aproximada, en escalares'}</p>{chart('memory')}
    <p style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{english ? 'Work per sequence, in arbitrary units' : 'Trabajo por secuencia, en unidades arbitrarias'}</p>{chart('work')}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 'var(--text-sm)' }}>{names.map((name, i) => <span key={name}><svg width="28" height="10" aria-hidden="true"><line x1="0" y1="5" x2="28" y2="5" stroke={COLORS[i]} strokeWidth="3" strokeDasharray={i === 1 ? '7 4' : i === 2 ? '2 3' : undefined} /></svg> {name} ({(english ? ['solid', 'dashes', 'dots'] : ['continua', 'guiones', 'puntos'])[i]})</span>)}</div>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}><caption style={{ textAlign: 'left', margin: '10px 0', fontWeight: 600 }}>{english ? 'Estimates for' : 'Estimaciones para'} n={n}, T={T}, k={k}</caption><thead><tr><th scope="col">{english ? 'Method' : 'Método'}</th><th scope="col">{english ? 'Scalars' : 'Escalares'}</th><th scope="col">{english ? 'Work' : 'Trabajo'}</th></tr></thead><tbody>{names.map((name, i) => <tr key={name}><th scope="row">{name}</th><td>{num(m[i], 0)}</td><td>{num(ops[i], 0)}</td></tr>)}</tbody></table></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{english ? 'Memory: n²+Tn, n²+kn, and n²+n³. Work: Tn², Tn², and Tn⁴. Input, output, optimizer, and constants are ignored; truncation uses non-overlapping blocks. Overlap and recomputation change the cost. In this model RTRL can store less than BPTT for sufficiently large T, although its work grows much faster; there is no universal rule about runtime.' : 'Memoria: n²+Tn, n²+kn y n²+n³. Trabajo: Tn², Tn² y Tn⁴. Se ignoran entrada, salida, optimizador y constantes; truncado usa bloques sin solape. Solapes y recálculo modifican el coste. RTRL puede guardar menos que BPTT para T suficientemente grande según este modelo, aunque su trabajo crece mucho más rápido; no hay una regla universal sobre tiempos.'}</p>
  </Widget>;
}
