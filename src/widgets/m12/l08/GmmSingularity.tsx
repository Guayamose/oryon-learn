import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, rng, Chart, pathOf, SvgText, panelTitle, COMP, logTicks, extent } from './lib';

/*
  Interactivo 3 de m12-l08: una componente que colapsa.
  Pregunta: ¿por qué la log-verosimilitud de una mezcla no está acotada y qué hace reg_covar?
  Modelo explícito: 14 datos 1D de la mezcla 0.5 N(-1.5, 0.7^2) + 0.5 N(1.8, 1^2) (semilla 3). La componente A tiene media en el dato elegido x_j,
  peso pi_A y desviación sigma_A; la componente B es la gaussiana de máxima verosimilitud de los otros 13 datos, con peso 1 - pi_A.
  Es una familia de parámetros (no un ajuste): ell(sigma_A) = sum_i log( pi_A N(x_i; x_j, sigma_A^2 + lambda) + (1 - pi_A) N(x_i; m_B, s_B^2) ).
  lambda es el suelo de varianza de reg_covar, que se suma a la varianza estimada.
*/

const N = 14;
const DATA = (() => {
  const r = rng(3);
  const out: number[] = [];
  for (let i = 0; i < N; i++) out.push(r.uniform() < 0.5 ? r.normal(-1.5, 0.7) : r.normal(1.8, 1.0));
  return out.sort((a, b) => a - b);
})();
const norm = (x: number, m: number, v: number) => Math.exp(-0.5 * ((x - m) ** 2) / v) / Math.sqrt(2 * Math.PI * v);
const SMIN = 1e-4;
const SMAX = 3;
const GRID = Array.from({ length: 90 }, (_, i) => Math.exp(Math.log(SMIN) + ((Math.log(SMAX) - Math.log(SMIN)) * i) / 89));
// remedios: suelo de varianza lambda (reg_covar) o prior inverso-gamma IG(alfa = 1, beta = 0.02) sobre la varianza de A (moda beta / (alfa + 1) = 0.01)
type Fix = '0' | '1e-6' | '1e-4' | '1e-2' | 'prior';
const FIXES: { value: Fix; label: string }[] = [
  { value: '0', label: 'ninguno' },
  { value: '1e-6', label: 'λ = 1e−6' },
  { value: '1e-4', label: 'λ = 1e−4' },
  { value: '1e-2', label: 'λ = 1e−2' },
  { value: 'prior', label: 'prior IG' },
];
const IG_A = 1;
const IG_B = 0.02;
/** log IG(v; alfa = 1, beta) = log beta - 2 log v - beta / v (con alfa = 1, Gamma(alfa) = 1). */
const logPrior = (s: number) => Math.log(IG_B) - (IG_A + 1) * Math.log(s * s) - IG_B / (s * s);
const lamLabel = (l: number) => (l === 1e-6 ? '1e−6' : l === 1e-4 ? '1e−4' : '1e−2');

function singleGaussLL(): number {
  const m = DATA.reduce((s, v) => s + v, 0) / N;
  const v = DATA.reduce((s, x) => s + (x - m) ** 2, 0) / N;
  return DATA.reduce((s, x) => s + Math.log(norm(x, m, v)), 0);
}
const LL1 = singleGaussLL();

export default function GmmSingularity({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [j, setJ] = useState(6);
  const [logS, setLogS] = useState(-2);
  const [piA, setPiA] = useState(0.15);
  const [fix, setFix] = useState<Fix>('0');
  const prior = fix === 'prior';
  const lam = prior ? 0 : Number(fix);
  const sA = 10 ** logS;

  const B = useMemo(() => {
    const rest = DATA.filter((_, i) => i !== j);
    const m = rest.reduce((s, v) => s + v, 0) / rest.length;
    const v = rest.reduce((s, x) => s + (x - m) ** 2, 0) / rest.length;
    return { m, v };
  }, [j]);
  const mu = DATA[j];

  const ll = (s: number, l: number) => {
    const va = s * s + l;
    let t = 0;
    for (const x of DATA) t += Math.log(piA * norm(x, mu, va) + (1 - piA) * norm(x, B.m, B.v));
    return t;
  };
  const curve0 = useMemo(() => GRID.map((s) => ll(s, 0)), [j, piA]); // eslint-disable-line react-hooks/exhaustive-deps
  const objL = (s: number) => (prior ? ll(s, 0) + logPrior(s) : ll(s, lam));
  const curveL = useMemo(() => (fix === '0' ? curve0 : GRID.map(objL)), [j, piA, fix, curve0]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur0 = ll(sA, 0);
  const curL = objL(sA);
  const peak = piA * norm(mu, mu, sA * sA + lam);
  const dec = ll(sA / 10, lam) - ll(sA, lam);
  // el objetivo con prior cae a -infinito al estrechar A: la escala vertical la fijan la curva sin remedio, la de una gaussiana y el máximo del objetivo
  const [ylo0, yhi0] = extent([...curve0, LL1]);
  const yhi = Math.max(yhi0, ...curveL);
  const ylo = Math.min(ylo0, prior ? ylo0 : Math.min(...curveL));
  const yDom: [number, number] = [Math.floor(ylo - 2), Math.ceil(yhi + 2)];
  const clampY = (v: number) => Math.min(yDom[1], Math.max(yDom[0], v));
  let best = { s: GRID[0], v: -Infinity };
  for (let i = 0; i < GRID.length; i++) if (curveL[i] > best.v) best = { s: GRID[i], v: curveL[i] };

  const reset = () => {
    setJ(6);
    setLogS(-2);
    setPiA(0.15);
    setFix('0');
  };

  // panel superior: densidad de la mezcla
  const XL = -5;
  const XH = 5;
  const XS = Array.from({ length: 401 }, (_, i) => XL + ((XH - XL) * i) / 400);
  const va = sA * sA + lam;
  const fA = XS.map((x) => piA * norm(x, mu, va));
  const fB = XS.map((x) => (1 - piA) * norm(x, B.m, B.v));
  const fM = XS.map((_, i) => fA[i] + fB[i]);
  const YM = Math.min(1.2, Math.max(0.6, peak * 1.15));
  const H1 = narrow ? 170 : 190;
  const H2 = narrow ? 170 : 190;
  const unbounded = fix === '0';
  const atEdge = best.s === GRID[0] || best.s === GRID[1];

  let msg: string;
  if (unbounded) msg = `Sin remedio, cada vez que divides $\\sigma_A$ entre 10 la log-verosimilitud sube ${num(dec, 2)} (tiende a $\\log 10 = 2.30$ cuando $\\sigma_A$ es pequeña). No hay máximo: puedes superar cualquier cifra, y la mezcla «ajusta» un solo dato con un pico de altura ${num(peak, 1)}.`;
  else if (prior) msg = `Con el prior, el objetivo es $\\ell + \\log p(\\sigma_A^2)$, y el término $-0.02/\\sigma_A^2$ lo hunde cuando la componente se estrecha: ya no hay supremo en el borde, sino un máximo interior de ${num(best.v, 2)} en $\\sigma_A \\approx ${num(best.s, 3)}$. Es el MAP, no el MLE: la escala del prior también es una decisión tuya.`;
  else msg = `Con $\\lambda = ${lamLabel(lam)}$ la desviación efectiva nunca baja de $\\sqrt{\\lambda} = ${num(Math.sqrt(lam), 3)}$: la curva azul se aplana y no pasa de ${num(best.v, 2)}. ${atEdge ? 'Pero su mejor valor sigue en el borde, con la componente pegada al dato: el suelo acota $\\ell$, no elimina la solución espuria.' : `Su mejor valor ya no está en el borde, sino en $\\sigma_A \\approx ${num(best.s, 3)}$: un suelo así de grande también deforma la componente.`}`;

  if (en) {
    if (unbounded) msg = 'Without a remedy, each tenfold reduction of σ_A raises log-likelihood by ' + num(dec, 2) + ' (approaching log 10 = 2.30 for small σ_A). There is no maximum: the mixture fits one point with a peak of height ' + num(peak, 1) + '.';
    else if (prior) msg = 'With the prior, the objective is ℓ + log p(σ_A²), and the −0.02/σ_A² term drives it down as the component narrows: there is an interior maximum of ' + num(best.v, 2) + ' at σ_A ≈ ' + num(best.s, 3) + '. This is MAP, not MLE: the prior scale is also your choice.';
    else msg = 'With λ = ' + lamLabel(lam) + ', effective deviation never falls below √λ = ' + num(Math.sqrt(lam), 3) + ': the blue curve flattens below ' + num(best.v, 2) + '. ' + (atEdge ? 'Its optimum remains on the boundary at the data point: the floor bounds ℓ but does not remove the spurious solution.' : 'Its optimum is interior at σ_A ≈ ' + num(best.s, 3) + ': such a large floor also distorts the component.');
  }

  return (
    <Widget
      onReset={reset}
      hint={en ? "Lower σ_A toward 0.0001 without a remedy and watch ℓ grow without bound. Then try a floor λ (blue curve flattens) and the prior (blue curve falls and has an interior maximum)." : "Baja σ_A hacia 0.0001 sin remedio y mira cómo crece ℓ sin límite. Después prueba un suelo λ (la curva azul se aplana) y el prior (la curva azul cae y tiene un máximo interior)."}
      controls={
        <>
          <Slider label={en ? "Captured point (in order)" : "Punto capturado (por orden)"} value={j} min={0} max={N - 1} step={1} onChange={setJ} format={(v) => `${v + 1} ${en ? "of" : "de"} ${N}`} />
          <Slider label={en ? "Component standard deviation $\\sigma_A$" : "Desviación de la componente $\\sigma_A$"} value={logS} min={-4} max={0.48} step={0.01} onChange={setLogS} format={(v) => num(10 ** v, 4)} color={COMP[5]} />
          <Slider label={en ? "Weight $\\pi_A$" : "Peso $\\pi_A$"} value={piA} min={0.05} max={0.4} step={0.01} onChange={setPiA} format={(v) => num(v, 2)} />
          <Segmented<Fix> label={en ? "Remedy: variance floor $\\lambda$ (reg_covar) or prior on $\\sigma_A^2$" : "Remedio: suelo de varianza $\\lambda$ (reg_covar) o prior sobre $\\sigma_A^2$"} value={fix} onChange={setFix} options={en ? FIXES.map((item) => ({ ...item, label: item.value === '0' ? 'none' : item.label })) : FIXES} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\ell$ without floor ($\\lambda = 0$)" : "$\\ell$ sin suelo ($\\lambda = 0$)"} value={num(cur0, 2)} emphasis color={COMP[5]} />
          {!unbounded && <Readout label={prior ? (en ? '$\\ell + \\log p(\\sigma_A^2)$ with prior' : '$\\ell + \\log p(\\sigma_A^2)$ con el prior') : `${en ? "$\\ell$ with" : "$\\ell$ con"} $\\lambda = ${lamLabel(lam)}$`} value={num(curL, 2)} color={COMP[0]} />}
          <Readout label={en ? "$\\ell$ of a single Gaussian" : "$\\ell$ de una sola gaussiana"} value={num(LL1, 2)} />
          <Readout label={en ? "Peak height at $x_j$" : "Altura del pico en $x_j$"} value={num(peak, 1)} />
          <Callout tone={unbounded ? 'warn' : 'good'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Mixture density: component A (red) on the captured data point and B (blue) on the rest" : "Densidad de la mezcla: la componente A (roja) sobre el dato capturado y la B (azul) sobre los demás"} />
        </div>
        <Chart width={w} height={H1} x={{ domain: [XL, XH] }} y={{ domain: [0, YM], ticks: [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2].filter((v) => v <= YM).map((v) => ({ v, label: String(v) })) }} ariaLabel={en ? "Mixture density with a narrow component" : "Densidad de la mezcla con una componente estrecha"}>
          {(c) => (
            <g>
              <path d={pathOf(XS, fB, c, [0, YM])} fill="none" stroke={COMP[0]} strokeWidth={1.8} />
              <path d={`${pathOf(XS, fA, c, [0, YM])}L${c.sx(XH)},${c.sy(0)}L${c.sx(XL)},${c.sy(0)}Z`} fill={COMP[5]} fillOpacity={0.22} stroke="none" />
              <path d={pathOf(XS, fA, c, [0, YM])} fill="none" stroke={COMP[5]} strokeWidth={1.8} />
              <path d={pathOf(XS, fM, c, [0, YM])} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
              {DATA.map((x, i) => (
                <circle key={i} cx={c.sx(x)} cy={c.y0 - 6} r={i === j ? 5.5 : 3.4} fill={i === j ? COMP[5] : 'var(--ink-2)'} stroke={i === j ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={i === j ? 2 : 1} />
              ))}
              {peak > YM && (
                <SvgText x={c.sx(mu) + 7 + 135 < c.x1 ? c.sx(mu) + 7 : c.sx(mu) - 7} anchor={c.sx(mu) + 7 + 135 < c.x1 ? 'start' : 'end'} y={c.y1 + 12} color={COMP[5]}>
                  {`${en ? "height" : "altura"} ${num(peak, 1)} (${en ? "clipped" : "recortado"})`}
                </SvgText>
              )}
            </g>
          )}
        </Chart>
        <div style={panelTitle}>
          <RichText text={en ? "Mixture log-likelihood versus $\\sigma_A$ (log scale: component narrows toward the left)" : "Log-verosimilitud de la mezcla frente a $\\sigma_A$ (escala logarítmica: la componente se estrecha hacia la izquierda)"} />
        </div>
        <Chart
          width={w}
          height={H2}
          x={{ domain: [SMIN, SMAX], log: true, ticks: logTicks(SMIN, SMAX, [1]), label: (en ? 'deviation σ_A' : 'desviación σ_A') }}
          y={{ domain: yDom, label: 'ℓ' }}
          ariaLabel={en ? "Log-likelihood versus component deviation" : "Log-verosimilitud frente a la desviación de la componente"}
        >
          {(c) => (
            <g>
              <line x1={c.x0} x2={c.x1} y1={c.sy(LL1)} y2={c.sy(LL1)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="4 3" />
              <SvgText x={c.x1 - 4} y={c.sy(LL1) - 5} anchor="end" size={10.5}>
                {en ? "single Gaussian" : "una sola gaussiana"}
              </SvgText>
              <path d={pathOf(GRID, curve0, c)} fill="none" stroke={COMP[5]} strokeWidth={2} />
              {!unbounded && <path d={pathOf(GRID, curveL, c, [yDom[0] - 5, yDom[1]])} fill="none" stroke={COMP[0]} strokeWidth={2.4} />}
              {!unbounded && !atEdge && <circle cx={c.sx(best.s)} cy={c.sy(best.v)} r={4} fill="var(--viz-surface)" stroke={COMP[0]} strokeWidth={2} />}
              <line x1={c.sx(sA)} x2={c.sx(sA)} y1={c.y0} y2={c.y1} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="2 3" />
              <circle cx={c.sx(sA)} cy={c.sy(cur0)} r={unbounded ? 6 : 4.5} fill={COMP[5]} stroke="var(--viz-surface)" strokeWidth={2} />
              {!unbounded && <circle cx={c.sx(sA)} cy={c.sy(clampY(curL))} r={6} fill={COMP[0]} stroke="var(--viz-surface)" strokeWidth={2} />}
            </g>
          )}
        </Chart>
      </div>
      <Legend
        items={[
          { label: (en ? 'without variance floor' : 'sin suelo de varianza'), color: COMP[5], kind: 'line' },
          { label: (en ? 'with chosen remedy (floor λ or prior)' : 'con el remedio elegido (suelo λ o prior)'), color: COMP[0], kind: 'line' },
          { label: (en ? 'mixture' : 'mezcla'), color: 'var(--ink)', kind: 'dash' },
          { label: (en ? 'single Gaussian' : 'una sola gaussiana'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
