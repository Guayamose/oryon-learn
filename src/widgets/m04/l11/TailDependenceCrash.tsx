import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Button, Readout, Legend, Callout, RichText, ROLE, rng, type Vec2 } from '@/widgets/kit';
import { EdgeTicks, Phi, PhiInv, tCdf, tPpf, gammaSample, jointTailGauss, jointTailT, tailCoef, PointCloud, PlotRect, PlotText, panelTitle, cols, useNarrow, num } from './lib';

/**
 * Interactivo 3 de m04-l11: caídas conjuntas.
 * Pregunta: dos activos con la misma correlación ρ, uno con cópula gaussiana y otro con cópula t, ¿se hunden a la vez con
 * la misma frecuencia? Se simulan 100 000 días con cada modelo y se baja el umbral «peor q de los días» de cada activo.
 * La probabilidad condicionada Pr(B cae | A cae) tiende a 0 con la gaussiana y a λ > 0 con la t: el cociente entre
 * ambos crece sin parar en las colas. Las curvas exactas se calculan por cuadratura; los puntos son la simulación.
 */

const NS = 100000;
const KGRID = Array.from({ length: 29 }, (_, i) => 0.5 + i * 0.125); // k = −log10 q de 0.5 a 4
const DAYS10 = 2500; // días bursátiles en 10 años

const upperBound = (sorted: Float64Array, x: number) => {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

export default function TailDependenceCrash({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [rho, setRho] = useState(0.5);
  const [nu, setNu] = useState(4);
  const [k, setK] = useState(3);
  const [seed, setSeed] = useState(5);

  const base = useMemo(() => {
    const g = rng(seed);
    const z1 = new Float64Array(NS);
    const z2 = new Float64Array(NS);
    for (let i = 0; i < NS; i++) {
      z1[i] = g.normal();
      z2[i] = g.normal();
    }
    return { z1, z2 };
  }, [seed]);

  const chi = useMemo(() => {
    const g = rng(seed + 77);
    const c = new Float64Array(NS);
    for (let i = 0; i < NS; i++) c[i] = 2 * gammaSample(nu / 2, g);
    return c;
  }, [seed, nu]);

  // las dos poblaciones: y = (y1, y2); el máximo de las dos coordenadas decide si hubo caída conjunta
  const sim = useMemo(() => {
    const s = Math.sqrt(1 - rho * rho);
    const gy1 = base.z1;
    const gy2 = new Float64Array(NS);
    const ty1 = new Float64Array(NS);
    const ty2 = new Float64Array(NS);
    const mG = new Float64Array(NS);
    const mT = new Float64Array(NS);
    for (let i = 0; i < NS; i++) {
      const w = rho * base.z1[i] + s * base.z2[i];
      gy2[i] = w;
      mG[i] = Math.max(base.z1[i], w);
      const kk = Math.sqrt(nu / chi[i]);
      ty1[i] = base.z1[i] * kk;
      ty2[i] = w * kk;
      mT[i] = Math.max(ty1[i], ty2[i]);
    }
    return { gy1, gy2, ty1, ty2, mG: mG.sort(), mT: mT.sort() };
  }, [base, chi, rho, nu]);

  // curvas exactas y puntos simulados en la malla de k
  const curves = useMemo(() => {
    const exactG: Vec2[] = [];
    const exactT: Vec2[] = [];
    const indep: Vec2[] = [];
    const dotG: Vec2[] = [];
    const dotT: Vec2[] = [];
    for (const kk of KGRID) {
      const q = Math.pow(10, -kk);
      exactG.push([kk, jointTailGauss(q, rho) / q]);
      exactT.push([kk, jointTailT(q, rho, nu) / q]);
      indep.push([kk, q]);
      const cg = upperBound(sim.mG, PhiInv(q));
      const ct = upperBound(sim.mT, tPpf(q, nu));
      if (cg >= 10) dotG.push([kk, cg / (q * NS)]);
      if (ct >= 10) dotT.push([kk, ct / (q * NS)]);
    }
    return { exactG, exactT, indep, dotG, dotT };
  }, [sim, rho, nu]);

  const q = Math.pow(10, -k);
  const here = useMemo(() => {
    const cG = jointTailGauss(q, rho);
    const cT = jointTailT(q, rho, nu);
    const nG = upperBound(sim.mG, PhiInv(q));
    const nT = upperBound(sim.mT, tPpf(q, nu));
    return { cG, cT, nG, nT };
  }, [q, rho, nu, sim]);

  const lam = tailCoef('t', rho, nu).lower;

  // puntos de la esquina inferior en coordenadas de cópula (para dibujar)
  const win = Math.min(0.2, Math.max(0.01, 8 * q));
  const corner = useMemo(() => {
    const gather = (y1: Float64Array, y2: Float64Array, thr: number, cdf: (v: number) => number) => {
      const pts: Vec2[] = [];
      const cs: string[] = [];
      for (let i = 0; i < NS && pts.length < 1400; i++) {
        if (y1[i] <= thr && y2[i] <= thr) {
          const u = cdf(y1[i]);
          const v = cdf(y2[i]);
          pts.push([u, v]);
          cs.push(u <= q && v <= q ? ROLE.v : ROLE.u);
        }
      }
      return { pts, cs };
    };
    return {
      g: gather(sim.gy1, sim.gy2, PhiInv(win), Phi),
      t: gather(sim.ty1, sim.ty2, tPpf(win, nu), (v) => tCdf(v, nu)),
    };
  }, [sim, win, q, nu]);

  const ratio = here.cG > 0 ? here.cT / here.cG : Infinity;
  const H = narrow ? 240 : 290;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setRho(0.5);
        setNu(4);
        setK(3);
        setSeed(5);
      }}
      hint={en ? "Lower the threshold (farther right, more extreme) and watch both curves: the Gaussian approaches zero; the $t$ stays at $\\lambda$. With large $\\nu$, the $t$ increasingly resembles the Gaussian." : "Baja el umbral (más a la derecha, más extremo) y mira las dos curvas: la gaussiana se va a cero; la $t$ se queda en $\\lambda$. Con $\\nu$ grande, la $t$ se parece cada vez más a la gaussiana."}
      controls={
        <>
          <Slider label={en ? "Correlation $\\rho$ (same in both models)" : "Correlación $\\rho$ (igual en los dos modelos)"} value={rho} min={0} max={0.9} step={0.05} onChange={setRho} />
          <Slider label={en ? "Degrees of freedom $\\nu$ of the $t$ copula" : "Grados de libertad $\\nu$ de la cópula $t$"} value={nu} min={2.5} max={30} step={0.5} onChange={setNu} />
          <Slider
            label={en ? "Threshold $k$, with $q = 10^{-k}$" : "Umbral $k$, con $q = 10^{-k}$"}
            value={k}
            min={0.5}
            max={4}
            step={0.125}
            onChange={setK}
            format={(v) => `${num(v, 2)}  (q = ${num(100 * Math.pow(10, -v), v > 2.5 ? 3 : 2)} %)`}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New simulation" : "Nueva simulación"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\Pr(B \\text{ falls} \\given A \\text{ falls})$, Gaussian" : "$\\Pr(B \\text{ cae} \\given A \\text{ cae})$, gaussiana"} value={num(here.cG / q, 4)} color={ROLE.u} />
          <Readout label={en ? "$\\Pr(B \\text{ falls} \\given A \\text{ falls})$, $t$" : "$\\Pr(B \\text{ cae} \\given A \\text{ cae})$, $t$"} value={num(here.cT / q, 4)} color={ROLE.e1} emphasis />
          <Readout label={en ? "Ratio $t$ / Gaussian" : "Cociente $t$ / gaussiana"} value={Number.isFinite(ratio) ? `${num(ratio, 2)}×` : '∞'} />
          <Readout label={en ? "Joint-crash days per 100,000 simulated (Gaussian / $t$)" : "Días de caída conjunta por 100 000 simulados (gaussiana / $t$)"} value={`${here.nG} / ${here.nT}`} />
          <Readout label={en ? "Expected joint crashes in 10 years (2,500 days)" : "En 10 años (2 500 días), caídas conjuntas esperadas"} value={`${num(DAYS10 * here.cG, 3)} / ${num(DAYS10 * here.cT, 3)}`} />
          <Readout label={en ? "$t$ limit $\\lambda$ (Gaussian: $0$)" : "Límite $\\lambda$ de la $t$ (gaussiana: $0$)"} value={num(lam, 3)} />
          <Callout tone={ratio > 3 ? 'warn' : 'info'}>
            <RichText
              text={
                ratio > 3
                  ? en ? `The Gaussian copula underestimates joint risk by a factor of ${num(ratio, 1)}: with the same correlation $\\rho$ and marginals, the models disagree on what matters in a crisis.` : `La cópula gaussiana subestima el riesgo conjunto por un factor ${num(ratio, 1)}: con la misma correlación $\\rho$ y las mismas marginales, los modelos no coinciden en lo único que importa en una crisis.`
                  : (en ? "At the center of the distribution the two models are nearly indistinguishable. Lower the threshold: the difference is in the tails." : 'En el centro de la distribución los dos modelos apenas se distinguen. Baja el umbral: la diferencia está en las colas.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={cols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Gaussian copula: corner $[0, ${num(win, 2)}]^2$` : `Cópula gaussiana: esquina $[0, ${num(win, 2)}]^2$`} />
          </div>
          <Plot x={[0, win]} y={[0, win]} equal={false} height={H} grid="major" axes={false} ticks={false} ariaLabel={en ? "Lower corner of the Gaussian copula" : "Esquina inferior de la cópula gaussiana"}>
            <EdgeTicks xTicks={[win / 2]} yTicks={[win / 2]} fmt={(v) => `${num(100 * v, 1)} %`} />
            <PlotRect x0={0} x1={q} y0={0} y1={q} fill={ROLE.v} fillOpacity={0.14} stroke={ROLE.v} width={1.3} dashed />
            <PointCloud points={corner.g.pts} colors={corner.g.cs} r={2.2} opacity={0.7} />
            <PlotText at={[win * 0.97, win * 0.95]} anchor="end">{`${here.nG} ${en ? "joint crashes" : "caídas conjuntas"}`}</PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `$t$ copula with $\\nu = ${num(nu, 1)}$: the same corner` : `Cópula $t$ con $\\nu = ${num(nu, 1)}$: la misma esquina`} />
          </div>
          <Plot x={[0, win]} y={[0, win]} equal={false} height={H} grid="major" axes={false} ticks={false} ariaLabel={en ? "Lower corner of the t copula" : "Esquina inferior de la cópula t"}>
            <EdgeTicks xTicks={[win / 2]} yTicks={[win / 2]} fmt={(v) => `${num(100 * v, 1)} %`} />
            <PlotRect x0={0} x1={q} y0={0} y1={q} fill={ROLE.v} fillOpacity={0.14} stroke={ROLE.v} width={1.3} dashed />
            <PointCloud points={corner.t.pts} colors={corner.t.cs} r={2.2} opacity={0.7} />
            <PlotText at={[win * 0.97, win * 0.95]} anchor="end">{`${here.nT} ${en ? "joint crashes" : "caídas conjuntas"}`}</PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.7rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "Probability that $B$ falls given $A$ falls in its worst $10^{-k}$, versus threshold $k = -\\log_{10} q$ (horizontal axis)" : "Probabilidad de que $B$ caiga dado que $A$ cae en su peor $10^{-k}$, según el umbral $k = -\\log_{10} q$ (eje horizontal)"} />
        </div>
        <Plot x={[0.5, 4]} y={[-0.07, 1]} equal={false} height={narrow ? 230 : 250} grid="major" axes={false} ticks={false} xStep={0.5} yStep={0.2} ariaLabel={en ? "Conditional joint-crash probability versus threshold" : "Probabilidad condicional de caída conjunta frente al umbral"}>
          <EdgeTicks xTicks={[1, 1.5, 2, 2.5, 3, 3.5]} yTicks={[0.2, 0.4, 0.6, 0.8, 1]} fmt={(v) => num(v, v % 1 === 0 && v >= 1 ? 0 : 1)} />
          <Curve points={curves.indep} color={ROLE.truth} width={1.5} dashed />
          <Curve points={curves.exactG} color={ROLE.u} width={2.5} />
          <Curve points={curves.exactT} color={ROLE.e1} width={2.5} />
          <Segment from={[0.5, lam]} to={[4, lam]} color={ROLE.e1} width={1.2} dashed opacity={0.7} />
          <PointCloud points={curves.dotG} color={ROLE.u} r={3.4} opacity={0.95} />
          <PointCloud points={curves.dotT} color={ROLE.e1} r={3.4} opacity={0.95} />
          <Segment from={[k, -0.07]} to={[k, 1]} color={ROLE.w} width={2} />
          {!narrow && (
          <PlotText at={[4, lam]} anchor="end" offset={[-4, -10]}>{en ? "λ of the t copula" : "\n            λ de la cópula t\n          "}</PlotText>
          )}
        </Plot>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: (en ? "Gaussian (exact)" : 'gaussiana (exacta)'), color: ROLE.u, kind: 'line' },
              { label: (en ? "$t$ (exact)" : '$t$ (exacta)'), color: ROLE.e1, kind: 'line' },
              { label: (en ? "independence ($q$)" : 'independencia ($q$)'), color: ROLE.truth, kind: 'dash' },
              { label: (en ? "simulation (at least 10 events)" : 'simulación (al menos 10 sucesos)'), color: ROLE.truth, kind: 'dot' },
              { label: (en ? "current threshold" : 'umbral actual'), color: ROLE.w, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
