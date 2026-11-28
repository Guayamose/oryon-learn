import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend, LineChart } from '@/widgets/kit';
import { num, panelTitle, fx, mixData, mixLL, mixResp, mixBound, mixM, mixInfo } from './lib';
import { ChartFrame, useChart, pathOf } from './chart';

/*
  Interactivo 1 de m12-l09: la cota que toca y empuja.
  Pregunta: ¿por qué un paso de EM nunca baja la verosimilitud y no puede pasarse de largo?
  Modelo explícito (lib.ts): p(x | θ) = ½ N(0, 1) + ½ N(θ, 1) con 36 datos en tres grupos (cuantiles de N(−s, 0.6²), N(0, 0.6²) y N(s, 0.6²)).
  La cota es L(q_t, θ) = ℓ(t) − ½ Σ r_i(t) [(x_i − θ)² − (x_i − t)²], una parábola en θ que toca ℓ en t.
*/

const TH: [number, number] = [-6, 6];
const GRID = Array.from({ length: 241 }, (_, i) => TH[0] + ((TH[1] - TH[0]) * i) / 240);

interface St {
  th: number; // parámetro actual
  t: number | null; // punto donde se ajustó la cota (paso E), o null si aún no hay cota
  hist: number[]; // θ tras cada paso M (empieza con θ0)
}

export default function EmBoundClimb({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [sep, setSep] = useState(3);
  const [th0, setTh0] = useState(-0.4);
  const [st, setSt] = useState<St>({ th: -0.4, t: -0.4, hist: [-0.4] });

  const x = useMemo(() => mixData(sep), [sep]);
  const llCurve = useMemo(() => GRID.map((g) => [g, mixLL(x, g)] as [number, number]), [x]);
  const yr = useMemo(() => {
    const v = llCurve.map((p) => p[1]);
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    const R = hi - lo;
    return [lo - 0.04 * R, hi + 0.1 * R] as [number, number];
  }, [llCurve]);

  const c = useChart(TH, yr, 300, { l: 46, r: 10, t: 8, b: 30 });

  const restart = (t0: number) => setSt({ th: t0, t: t0, hist: [t0] });

  const bound = useMemo(() => {
    if (st.t === null) return null;
    const r = mixResp(x, st.t);
    const llT = mixLL(x, st.t);
    return { r, llT, t: st.t, pts: GRID.map((g) => [g, mixBound(x, r, st.t!, llT, g)] as [number, number]), curv: r.reduce((a, b) => a + b, 0) };
  }, [x, st.t]);

  const ll = mixLL(x, st.th);
  const L = bound ? mixBound(x, bound.r, bound.t, bound.llT, st.th) : null;
  const gap = L !== null ? ll - L : null;
  const tight = st.t !== null && Math.abs(st.t - st.th) < 1e-12;

  const eStep = () => setSt((s) => ({ ...s, t: s.th }));
  const mStep = () =>
    setSt((s) => {
      if (s.t === null) return s;
      const nt = mixM(x, mixResp(x, s.t));
      return { th: nt, t: s.t, hist: [...s.hist, nt] };
    });
  const iterate = (k: number) =>
    setSt((s) => {
      let th = s.th;
      const hist = [...s.hist];
      let t = th;
      for (let j = 0; j < k; j++) {
        t = th;
        th = mixM(x, mixResp(x, t));
        hist.push(th);
        if (Math.abs(th - t) < 1e-12) break;
      }
      return { th, t, hist };
    });

  const lls = st.hist.map((h) => mixLL(x, h));
  const k = st.hist.length - 1;
  const last = k > 0 ? { dl: lls[k] - lls[k - 1], db: bound ? mixBound(x, bound.r, bound.t, bound.llT, st.th) - lls[k - 1] : 0 } : null;
  const info = mixInfo(x, st.th);
  const frac = 1 - info.obs / info.comp;
  const converged = k > 0 && Math.abs(st.hist[k] - st.hist[k - 1]) < 1e-9;

  let msg: string;
  if (st.t === null) msg = 'Aún no hay cota. Pulsa «Paso E»: se construye $\\mathcal{L}(q, \\theta)$ con $q$ igual a la posterior en el $\\theta$ actual.';
  else if (tight && !converged)
    msg = `Tras el paso E la cota toca $\\ell$ en $\\theta = ${fx(st.th, 2)}$ y queda por debajo en todo lo demás. Es una parábola de curvatura $\\sum_i r_i = ${num(bound!.curv, 1)}$. Pulsa «Paso M».`;
  else if (converged)
    msg =
      frac < 1
        ? `Punto fijo en $\\theta^\\star = ${fx(st.th, 3)}$: la cota es tangente a $\\ell$ en su máximo. ¿Es el máximo global? Mira la curva azul.`
        : `Punto fijo en $\\theta = ${fx(st.th, 3)}$, pero es un mínimo de $\\ell$: EM se queda quieto aquí solo si empieza exactamente aquí.`;
  else
    msg = `$\\theta$ salta al máximo de la parábola. $\\ell$ sube ${num(last!.dl, 3)}: lo que sube la cota (${num(last!.db, 3)}) más la KL que se abre (${num(gap!, 3)}).`;

  if (en) {
    if (st.t === null) msg = 'There is no bound yet. Press E-step to construct the lower bound with q equal to the posterior at the current θ.';
    else if (tight && !converged) msg = 'After the E-step the bound touches ℓ at θ = ' + fx(st.th, 2) + ' and stays below it elsewhere. It is a parabola of curvature Σrᵢ = ' + num(bound!.curv, 1) + '. Press M-step.';
    else if (converged) msg = frac < 1 ? 'Fixed point at θ* = ' + fx(st.th, 3) + ': the bound touches ℓ at its maximum. Is it global? Inspect the blue curve.' : 'Fixed point at θ = ' + fx(st.th, 3) + ', but it is a minimum of ℓ: EM remains here only if initialized exactly here.';
    else msg = 'θ jumps to the parabola maximum. ℓ rises by ' + num(last!.dl, 3) + ': the bound increase (' + num(last!.db, 3) + ') plus the KL gap (' + num(gap!, 3) + ').';
  }

  return (
    <Widget
      onReset={() => {
        setSep(3);
        setTh0(-0.4);
        restart(-0.4);
      }}
      hint={en ? "Alternate “E-step” and “M-step”. Change the starting point or group separation to see other maxima." : "Alterna «Paso E» y «Paso M». Cambia el punto de partida o la separación de los grupos para ver otros máximos."}
      controls={
        <>
          <Slider label={en ? "Group separation $s$" : "Separación de los grupos $s$"} value={sep} min={1.5} max={4.5} step={0.1} onChange={(v) => { setSep(v); restart(th0); }} format={(v) => num(v, 1)} />
          <Slider label={en ? "Starting point $\\theta_0$" : "Punto de partida $\\theta_0$"} value={th0} min={-5.5} max={5.5} step={0.05} onChange={(v) => { setTh0(v); restart(v); }} format={(v) => fx(v, 2)} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button variant="primary" onClick={eStep} disabled={tight}>
              {en ? "E-step" : "Paso E"}
            </Button>
            <Button variant="primary" onClick={mStep} disabled={!tight || converged}>
              {en ? "M-step" : "Paso M"}
            </Button>
            <Button onClick={() => iterate(1)} disabled={converged}>
              {en ? "E + M iteration" : "Iteración E + M"}
            </Button>
            <Button onClick={() => iterate(500)} disabled={converged}>
              {en ? "Until convergence" : "Hasta converger"}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration $k$" : "Iteración $k$"} value={String(k)} />
          <Readout label="$\theta_k$" value={fx(st.th, 4)} emphasis color="var(--viz-1)" />
          <Readout label="$\ell(\theta_k)$" value={fx(ll, 3)} />
          <Readout label={en ? "Bound $\\mathcal{L}(q, \\theta_k)$" : "Cota $\\mathcal{L}(q, \\theta_k)$"} value={L === null ? (en ? 'n/a' : 'n/d') : fx(L, 3)} color="var(--viz-2)" />
          <Readout label={en ? "Gap: KL between $q$ and posterior at $\\theta_k$" : "Hueco: KL entre $q$ y la posterior en $\\theta_k$"} value={gap === null ? (en ? 'n/a' : 'n/d') : num(gap, 4)} color="var(--viz-5)" />
          <Readout label={en ? "Largest decrease in $\\ell$ between iterations" : "Mayor bajada de $\\ell$ entre iteraciones"} value={k > 0 ? num(Math.min(0, ...lls.slice(1).map((v, i) => v - lls[i])), 6) : (en ? 'n/a' : 'n/d')} />
          <Readout label={en ? "Linear rate at the fixed point, $1 - I_{\\mathrm{obs}}/I_c$" : "Tasa lineal en el punto fijo, $1 - I_{\\mathrm{obs}}/I_c$"} value={converged ? num(frac, 3) : (en ? 'n/a' : 'n/d')} />
          <Callout tone={converged ? (frac < 1 ? 'good' : 'warn') : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Log-likelihood $\\ell(\\theta)$ and lower bound $\\mathcal{L}(q, \\theta)$" : "Log-verosimilitud $\\ell(\\theta)$ y cota inferior $\\mathcal{L}(q, \\theta)$"} />
      </div>
      <ChartFrame c={c} xLabel="θ" ariaLabel={en ? "EM log-likelihood and lower bound" : "Log-verosimilitud y cota inferior de EM"}>
        <path d={pathOf(llCurve, c.sx, c.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
        {bound && <path d={pathOf(bound.pts, c.sx, c.sy)} fill="none" stroke="var(--viz-2)" strokeWidth={2} />}
        {gap !== null && gap > 1e-6 && <line x1={c.sx(st.th)} x2={c.sx(st.th)} y1={c.sy(L!)} y2={c.sy(ll)} stroke="var(--viz-5)" strokeWidth={3} />}
        {st.hist.slice(0, -1).map((h, i) => (
          <circle key={i} cx={c.sx(h)} cy={c.sy(lls[i])} r={2.8} fill="var(--ink-3)" />
        ))}
        {bound && <circle cx={c.sx(bound.t)} cy={c.sy(bound.llT)} r={5.5} fill="var(--viz-surface)" stroke="var(--viz-2)" strokeWidth={2} />}
        <circle cx={c.sx(st.th)} cy={c.sy(ll)} r={6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
      </ChartFrame>
      <Legend
        items={[
          { label: '$\\ell(\\theta) = \\log p(x \\mid \\theta)$', color: 'var(--viz-1)' },
          { label: (en ? 'bound $\\mathcal{L}(q, \\theta)$ with $q = p(z \\mid x, t)$' : 'cota $\\mathcal{L}(q, \\theta)$ con $q = p(z \\mid x, t)$'), color: 'var(--viz-2)' },
          { label: (en ? 'gap = KL' : 'hueco = KL'), color: 'var(--viz-5)' },
          { label: (en ? 'previous iterates' : 'iterados anteriores'), color: 'var(--ink-3)', kind: 'dot' },
        ]}
      />
      {k > 0 && (
        <>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? "$\\ell(\\theta_k)$ at each iteration: never decreases" : "$\\ell(\\theta_k)$ en cada iteración: nunca baja"} />
          </div>
          <LineChart
            height={150}
            endDots
            hover={false}
            series={[{ name: 'ℓ(θ_k)', points: lls.map((v, i) => [i, v] as [number, number]), color: 'var(--viz-1)' }]}
            x={{ label: (en ? 'iteration k' : 'iteración k'), domain: [0, Math.max(4, k)] }}
            y={{ label: 'ℓ' }}
          />
        </>
      )}
    </Widget>
  );
}
