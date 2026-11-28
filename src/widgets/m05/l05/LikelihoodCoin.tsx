import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, bandPath, linearTicks, rng, f2, xlogy, lgam } from './lib';

/*
  Interactivo 1 de m05-l05: la verosimilitud se afila con los datos.
  Pregunta: ¿cómo cambia L(p) al añadir lanzamientos? El usuario añade caras y cruces (a mano o sorteadas con una p
  verdadera que elige) y ve la verosimilitud relativa L(p)/L(p̂) y la log-verosimilitud ℓ(p) − ℓ(p̂). El máximo sigue a la
  proporción observada, la región de verosimilitud relativa ≥ 0.15 se estrecha como 1/√n y la curvatura en el máximo,
  n/(p̂(1 − p̂)), crece con n (la información observada, que formalizará la lección siguiente).
*/

const START = [1, 1, 0, 1, 1, 0, 1, 1, 0, 1];
const GRID = 401;
const CUT = Math.log(0.15); // región de verosimilitud relativa ≥ 0.15
const LOWER = -6;
const SHOW = 40;

const loglik = (p: number, k: number, n: number) => xlogy(k, p) + xlogy(n - k, 1 - p);
const sci = (x: number) => (x === 0 ? '0' : x >= 0.01 ? f2(x, 4) : x.toExponential(2).replace('e-', 'e−'));

export default function LikelihoodCoin({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [tosses, setTosses] = useState<number[]>(START);
  const [trueP, setTrueP] = useState(0.7);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(400, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(400, 240);

  const n = tosses.length;
  const k = tosses.reduce((a, b) => a + b, 0);
  const phat = n > 0 ? k / n : NaN;
  const lhat = n > 0 ? loglik(phat, k, n) : 0;

  const grid = useMemo(() => Array.from({ length: GRID }, (_, i) => i / (GRID - 1)), []);
  const ll = useMemo(() => grid.map((p) => loglik(p, k, n) - lhat), [grid, k, n, lhat]);
  const rel = useMemo(() => ll.map((v) => Math.exp(v)), [ll]);
  const inside = grid.filter((_, i) => ll[i] >= CUT);
  const lo = inside.length ? inside[0] : 0;
  const hi = inside.length ? inside[inside.length - 1] : 1;
  const fisher = n > 0 && phat > 0 && phat < 1 ? n / (phat * (1 - phat)) : NaN;
  const area = Math.exp(lgam(k + 1) + lgam(n - k + 1) - lgam(n + 2));

  const add = (m: number, mode: 'h' | 't' | 'rand') => {
    const g = rng(seed * 104729 + n * 31 + 7);
    const nxt: number[] = [];
    for (let i = 0; i < m; i++) nxt.push(mode === 'h' ? 1 : mode === 't' ? 0 : g.uniform() < trueP ? 1 : 0);
    setTosses((t) => [...t, ...nxt]);
    setSeed((s) => s + 1);
  };
  const reset = () => {
    setTosses(START);
    setTrueP(0.7);
    setSeed(1);
  };

  /* ---------- paneles ---------- */
  const hP = narrow ? 230 : 262;
  const mP = { l: 44, r: 12, t: 16, b: 36 };
  const sxA = scaleOf(0, 1, mP.l, wA - mP.r);
  const syA = scaleOf(0, 1.08, hP - mP.b, mP.t);
  const sxB = scaleOf(0, 1, mP.l, wB - mP.r);
  const syB = scaleOf(LOWER, 0.4, hP - mP.b, mP.t);
  const quad = useMemo(() => (Number.isFinite(fisher) ? grid.map((p) => -0.5 * fisher * (p - phat) ** 2) : []), [grid, fisher, phat]);
  const xT = linearTicks(0, 1, 5);

  /* tira de lanzamientos */
  const shown = tosses.slice(-SHOW);
  const stripW = narrow ? wA : Math.min(wA + wB, 720);
  const step = Math.min(18, (stripW - 12) / Math.max(shown.length, 20));
  const rr = Math.min(5.2, step * 0.42);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Each toss multiplies $L(p)$ by $p$ (heads) or $1 - p$ (tails). Add 100 tosses with true $p$ of $0.7$ and watch the curve narrow.' : 'Cada lanzamiento multiplica $L(p)$ por $p$ (cara) o por $1 - p$ (cruz). Añade 100 lanzamientos con $p$ verdadero $0.7$ y observa cómo se estrecha la curva.'}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={() => add(1, 'h')}>+ {en ? 'Heads' : 'Cara'}</Button>
            <Button onClick={() => add(1, 't')}>+ {en ? 'Tails' : 'Cruz'}</Button>
            <Button onClick={() => add(10, 'rand')}>+ 10 {en ? 'random tosses' : 'sorteadas'}</Button>
            <Button onClick={() => add(100, 'rand')} variant="primary">
              + 100 {en ? 'random tosses' : 'sorteadas'}
            </Button>
            <Button onClick={() => setTosses([])}>{en ? 'Start over' : 'Empezar de cero'}</Button>
          </div>
          <Slider label={en ? 'True coin $p$ (for random tosses)' : '$p$ verdadero de la moneda (para las sorteadas)'} value={trueP} min={0.05} max={0.95} step={0.01} onChange={setTrueP} format={(v) => v.toFixed(2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Tosses $n$ | heads $k$' : 'Lanzamientos $n$ | caras $k$'} value={`${n} | ${k}`} />
          <Readout label={en ? 'Maximum $\\hat p = k/n$' : 'Máximo $\\hat p = k/n$'} value={n > 0 ? f2(phat, 3) : en ? 'no data' : 'sin datos'} emphasis color="var(--viz-2)" />
          <Readout label={en ? 'Region with $L/\\hat L \\ge 0.15$' : 'Región con $L/\\hat L \\ge 0.15$'} value={n > 0 ? `[${f2(lo, 3)}, ${f2(hi, 3)}]` : '[0, 1]'} />
          <Readout label={en ? 'Region width' : 'Anchura de la región'} value={f2(hi - lo, 3)} />
          <Readout label={en ? "Curvature $-\\ell''(\\hat p) = n/(\\hat p(1-\\hat p))$" : "Curvatura $-\\ell''(\\hat p) = n/(\\hat p(1-\\hat p))$"} value={Number.isFinite(fisher) ? f2(fisher, 1) : en ? 'undefined' : 'no definida'} emphasis color="var(--viz-1)" />
          <Readout label={en ? 'Area under $L(p)$ (not 1!)' : 'Área bajo $L(p)$ (¡no es 1!)'} value={sci(area)} />
        </>
      }
    >
      <div style={{ minWidth: 0, marginBottom: '0.4rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? `Data: ${n > SHOW ? `last ${SHOW} of ${n} tosses` : `${n} tosses`} (filled circle = heads, hollow = tails)` : `Los datos: ${n > SHOW ? `últimos ${SHOW} de ${n} lanzamientos` : `${n} lanzamientos`} (círculo lleno = cara, vacío = cruz)`} />
        </div>
        <svg viewBox={`0 0 ${stripW} 26`} width="100%" style={{ display: 'block', maxWidth: stripW, minHeight: 26 }} role="img" aria-label={en ? 'Sequence of observed tosses' : 'Secuencia de lanzamientos observados'}>
          {shown.map((t, i) =>
            t === 1 ? (
              <circle key={i} cx={Math.round((8 + i * step) * 100) / 100} cy={13} r={Math.round(rr * 100) / 100} fill="var(--viz-1)" />
            ) : (
              <circle key={i} cx={Math.round((8 + i * step) * 100) / 100} cy={13} r={Math.round(rr * 88) / 100} fill="none" stroke="var(--ink-3)" strokeWidth={1.4} />
            ),
          )}
        </svg>
      </div>
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Relative likelihood $L(p)/L(\\hat p)$' : 'Verosimilitud relativa $L(p)/L(\\hat p)$'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mP} sx={sxA} sy={syA} xTicks={xT} yTicks={linearTicks(0, 1, 4)} xLabel={en ? 'heads probability p' : 'probabilidad de cara p'} ariaLabel={en ? 'Relative likelihood of heads probability' : 'Verosimilitud relativa de la probabilidad de cara'}>
              {n > 0 && inside.length > 0 && (
                <path
                  d={bandPath(
                    grid.filter((p) => p >= lo && p <= hi),
                    grid.filter((p) => p >= lo && p <= hi).map(() => 0),
                    rel.filter((_, i) => grid[i] >= lo && grid[i] <= hi),
                    sxA,
                    syA,
                  )}
                  fill="var(--viz-1)"
                  fillOpacity={0.2}
                />
              )}
              <line x1={mP.l} x2={wA - mP.r} y1={syA(0.15)} y2={syA(0.15)} stroke="var(--ink-3)" strokeDasharray="3 3" />
              <SvgText x={wA - mP.r - 4} y={syA(0.15) - 5} anchor="end" color="var(--ink-3)" size={10}>
                0.15
              </SvgText>
              <line x1={sxA(trueP)} x2={sxA(trueP)} y1={mP.t} y2={hP - mP.b} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.4} />
              <SvgText x={sxA(trueP) + (trueP > 0.5 ? -5 : 5)} y={mP.t + 11} anchor={trueP > 0.5 ? 'end' : 'start'} color="var(--ink-2)" size={10}>
                {en ? 'true p' : 'p verdadero'}
              </SvgText>
              <path d={linePath(grid, rel, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} />
              {n > 0 && <line x1={sxA(phat)} x2={sxA(phat)} y1={syA(0)} y2={syA(1)} stroke="var(--viz-2)" strokeWidth={2.2} />}
              {n > 0 && <circle cx={sxA(phat)} cy={syA(1)} r={5.2} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Log likelihood $\\ell(p) - \\ell(\\hat p)$ and its parabola at the maximum' : 'Log-verosimilitud $\\ell(p) - \\ell(\\hat p)$ y su parábola en el máximo'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hP} m={mP} sx={sxB} sy={syB} xTicks={xT} yTicks={linearTicks(LOWER, 0, 3)} xLabel={en ? 'heads probability p' : 'probabilidad de cara p'} ariaLabel={en ? 'Relative log likelihood and parabolic approximation' : 'Log-verosimilitud relativa y su aproximación parabólica'}>
              <line x1={mP.l} x2={wB - mP.r} y1={syB(CUT)} y2={syB(CUT)} stroke="var(--ink-3)" strokeDasharray="3 3" />
              <SvgText x={mP.l + 6} y={syB(CUT) - 5} anchor="start" color="var(--ink-3)" size={10}>
                log 0.15 = −1.90
              </SvgText>
              <line x1={sxB(trueP)} x2={sxB(trueP)} y1={mP.t} y2={hP - mP.b} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.4} />
              {quad.length > 0 && <path d={linePath(grid, quad, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeOpacity={0.7} strokeWidth={1.8} strokeDasharray="5 4" />}
              <path d={linePath(grid, ll, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} />
              {n > 0 && <line x1={sxB(phat)} x2={sxB(phat)} y1={syB(LOWER)} y2={syB(0)} stroke="var(--viz-2)" strokeWidth={2.2} />}
              {n > 0 && <circle cx={sxB(phat)} cy={syB(0)} r={5.2} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'likelihood' : 'verosimilitud', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'maximum $\\hat p$' : 'máximo $\\hat p$', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'region $\\ge 0.15$' : 'región $\\ge 0.15$', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'parabola with curvature at maximum' : 'parábola con la curvatura del máximo', color: 'var(--viz-1)', kind: 'dash' },
            { label: en ? 'true $p$' : '$p$ verdadero', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
