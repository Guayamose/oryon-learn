import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Segmented, Toggle, Button, Readout, Legend, RichText, Player, useStepper, clamp } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  pct,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  bandPath,
  linearTicks,
  CONT_DISTS,
  uniforms,
  ksFromSortedU,
  ksReplicas,
  dkwEps,
  type CKey,
} from './lib';

/*
  Interactivo 2 de m04-l17: la función de distribución empírica y su banda DKW.
  Pregunta: ¿a qué velocidad se acerca F_n a F en TODO el eje a la vez, y qué anchura de banda garantiza DKW?
  Izquierda: F, F_n, la banda F_n ± ε_n(δ) con ε_n = √(ln(2/δ)/(2n)) y la distancia D_n = sup|F_n − F| marcada.
  Derecha: la cola de D_n estimada con 300 muestras independientes frente a la cota 2e^{−2nt²}.
  La muestra se construye con uniformes U_i y X_i = Q(U_i): D_n depende solo de los U_i, así que al cambiar de ley la
  distancia no cambia (la propiedad «libre de distribución»).
*/

const NMAX = 2000;
const REPS = 300;
const NS: number[] = (() => {
  const s = new Set<number>();
  for (let k = 0; k < 60; k++) s.add(Math.round(5 * (NMAX / 5) ** (k / 59)));
  return [...s].sort((a, b) => a - b);
})();
const START = NS.findIndex((v) => v >= 40);
const DELTAS = ['0.5', '0.2', '0.1', '0.05', '0.01'] as const;
type DeltaKey = (typeof DELTAS)[number];

export default function GlivenkoCantelliBand({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Exponencial(1)":"Exponential(1)","Mezcla bimodal":"Bimodal mixture"};
  const narrow = useNarrow();
  const [dist, setDist] = useState<CKey>('normal');
  const [dkey, setDkey] = useState<DeltaKey>('0.05');
  const [seed, setSeed] = useState(5);
  const [showBand, setShowBand] = useState(true);
  const [showD, setShowD] = useState(true);
  const stepper = useStepper(NS.length, { interval: 260 });
  useEffect(() => stepper.setStep(START), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const n = NS[Math.min(stepper.step, NS.length - 1)];
  const delta = Number(dkey);
  const eps = dkwEps(n, delta);
  const F = CONT_DISTS[dist];
  const [xa, xb] = F.xDomain;

  const U = useMemo(() => uniforms(NMAX, seed), [seed]);
  const sample = useMemo(() => {
    const u = Float64Array.from(U.subarray(0, n)).sort();
    const x = Array.from(u, (v) => F.Q(v));
    return { u, x, ks: ksFromSortedU(u) };
  }, [U, n, F]);
  const reps = useMemo(() => ksReplicas(n, REPS, seed), [n, seed]);
  const coverage = useMemo(() => {
    let k = 0;
    while (k < reps.length && reps[k] <= eps) k++;
    return k / reps.length;
  }, [reps, eps]);

  /* ---------- panel A ---------- */
  const hA = narrow ? 280 : 330;
  const mA = { l: 40, r: 10, t: 22, b: 36 };
  const sxA = scaleOf(xa, xb, mA.l, wA - mA.r);
  const syA = scaleOf(0, 1, hA - mA.b, mA.t);
  const xTicksA = linearTicks(xa, xb, narrow ? 4 : 6);
  const yTicksA = linearTicks(0, 1, 4);
  const step = useMemo(() => {
    const xs: number[] = [xa - 1];
    const ys: number[] = [0];
    for (let i = 0; i < sample.x.length; i++) {
      const x = clamp(sample.x[i], xa - 1, xb + 1);
      xs.push(x, x);
      ys.push(i / n, (i + 1) / n);
    }
    xs.push(xb + 1);
    ys.push(1);
    return { xs, ys };
  }, [sample, n, xa, xb]);
  const band = useMemo(() => ({ lo: step.ys.map((y) => Math.max(0, y - eps)), hi: step.ys.map((y) => Math.min(1, y + eps)) }), [step, eps]);
  const curve = useMemo(() => {
    const xs = Array.from({ length: 321 }, (_, i) => xa + ((xb - xa) * i) / 320);
    return { xs, ys: xs.map((x) => F.F(x)) };
  }, [F, xa, xb]);

  const { d: Dn, at, above } = sample.ks;
  const xStar = clamp(sample.x[at], xa - 1, xb + 1);
  const Fstar = sample.u[at];
  const Fnstar = above ? (at + 1) / n : at / n;
  const inside = Dn <= eps;

  /* ---------- panel B: cola de D_n frente a la cota ---------- */
  const hB = narrow ? 250 : 330;
  const mB = { l: 40, r: 10, t: 22, b: 36 };
  const tmax = 2.1 / Math.sqrt(n);
  const sxB = scaleOf(0, tmax, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);
  const xTicksB = linearTicks(0, tmax, narrow ? 3 : 4);
  const emp = useMemo(() => {
    const xs: number[] = [0];
    const ys: number[] = [1];
    for (let k = 0; k < reps.length; k++) {
      xs.push(reps[k], reps[k]);
      ys.push(1 - k / reps.length, 1 - (k + 1) / reps.length);
    }
    xs.push(tmax * 1.1);
    ys.push(0);
    return { xs, ys };
  }, [reps, tmax]);
  const bound = useMemo(() => {
    const xs = Array.from({ length: 161 }, (_, i) => (tmax * i) / 160);
    return { xs, ys: xs.map((t) => Math.min(1, 2 * Math.exp(-2 * n * t * t))) };
  }, [n, tmax]);

  const reset = () => {
    setDist('normal');
    setDkey('0.05');
    setSeed(5);
    setShowBand(true);
    setShowD(true);
    stepper.setPlaying(false);
    stepper.setStep(START);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Pulsa reproducir (o arrastra la línea de tiempo) para añadir observaciones. Cambia la ley: la muestra cambia, pero la distancia $D_n$ no. Cambia $\\delta$ y mira la cobertura de la banda.", "Press play (or drag the timeline) to add observations. Change the law: the sample changes but distance $D_n$ does not. Change $\\delta$ and inspect band coverage.")}
      controls={
        <>
          <Select label={tr("Ley de $X_i$", "Law of $X_i$")} value={dist} options={Object.values(CONT_DISTS).map((d) => ({ value: d.key, label: tr(d.label, globalsEn[d.label] ?? d.label) }))} onChange={setDist} />
          <Segmented label={tr("Nivel $\\delta$ de la banda", "Band level $\\delta$")} value={dkey} options={DELTAS.map((v) => ({ value: v, label: v }))} onChange={setDkey} />
          <Toggle label="Banda DKW" checked={showBand} onChange={setShowBand} />
          <Toggle label={tr("Marcar $D_n$", "Mark $D_n$")} checked={showD} onChange={setShowD} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otra muestra", "Another sample")}</Button>
          <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Player locale={locale} stepper={stepper} label={(s) => `n = ${NS[s]}`} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$n$" value={String(n)} />
          <Readout label={tr("Semianchura $\\varepsilon_n = \\sqrt{\\ln(2/\\delta)/(2n)}$", "Half-width $\\varepsilon_n = \\sqrt{\\ln(2/\\delta)/(2n)}$")} value={num(eps, 4)} />
          <Readout label={tr("$D_n = \\sup_x |F_n(x) - F(x)|$ de esta muestra", "$D_n = \\sup_x |F_n(x) - F(x)|$ for this sample")} value={num(Dn, 4)} emphasis />
          <Readout label={tr("¿$F$ cabe en la banda?", "Does $F$ fit in the band?")} value={inside ? tr("sí", "yes") : 'no'} color={inside ? undefined : 'var(--viz-8)'} />
          <Readout label={(locale === 'en' ? `Coverage across ${REPS} samples (guarantee $\\ge ${num(1 - delta, 2)}$)` : `Cobertura en ${REPS} muestras (garantía $\\ge ${num(1 - delta, 2)}$)`)} value={pct(coverage, 1)} emphasis />
          <Readout label="$\sqrt{n}\,D_n$" value={num(Math.sqrt(n) * Dn, 3)} />
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("$F_n$ frente a $F$, con la banda DKW y la distancia de supremo", "$F_n$ versus $F$, with the DKW band and supremum distance")} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicksA} yTicks={yTicksA} xLabel="x" yLabel="F(x)" ariaLabel={(locale === 'en' ? `Empirical distribution function of ${n} observations from ${tr(F.label, globalsEn[F.label] ?? F.label)} with DKW band` : `Función de distribución empírica de ${n} observaciones de ${tr(F.label, globalsEn[F.label] ?? F.label)} con la banda DKW`)}>
              {showBand && <path d={bandPath(step.xs, band.lo, band.hi, sxA, syA)} fill="var(--viz-1)" fillOpacity={0.16} />}
              <path d={linePath(curve.xs, curve.ys, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
              <path d={linePath(step.xs, step.ys, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={1.9} strokeLinejoin="round" />
              {sample.x.length <= 120 &&
                sample.x.map((x, i) => <line key={i} x1={sxA(clamp(x, xa - 1, xb + 1))} x2={sxA(clamp(x, xa - 1, xb + 1))} y1={hA - mA.b} y2={hA - mA.b - 6} stroke="var(--viz-1)" strokeWidth={1.2} strokeOpacity={0.7} />)}
              {showD && (
                <>
                  <line x1={sxA(xStar)} x2={sxA(xStar)} y1={syA(Fstar)} y2={syA(Fnstar)} stroke="var(--viz-8)" strokeWidth={3.5} strokeLinecap="round" />
                  <circle cx={sxA(xStar)} cy={syA(Fstar)} r={3.5} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1.2} />
                  <circle cx={sxA(xStar)} cy={syA(Fnstar)} r={3.5} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1.2} />
                </>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("$F$ verdadera", "true $F$"), color: 'var(--ink)', kind: 'line' },
                { label: tr("$F_n$ empírica", "empirical $F_n$"), color: 'var(--viz-1)', kind: 'line' },
                { label: tr("banda $F_n \\pm \\varepsilon_n$", "band $F_n \\pm \\varepsilon_n$"), color: 'var(--viz-1)', kind: 'area' },
                { label: '$D_n$', color: 'var(--viz-8)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Tail of $D_n$: $\\Pr(D_n > t)$ in ${REPS} samples versus bound $2e^{-2nt^2}$` : `Cola de $D_n$: $\\Pr(D_n > t)$ en ${REPS} muestras frente a la cota $2e^{-2nt^2}$`)} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={linearTicks(0, 1, 4)} xLabel="t" ariaLabel={(locale === 'en' ? `Empirical tail of the Kolmogorov-Smirnov distance with n = ${n} versus DKW bound` : `Cola empírica de la distancia de Kolmogorov-Smirnov con n = ${n} frente a la cota DKW`)}>
              <line x1={mB.l} x2={wB - mB.r} y1={syB(delta)} y2={syB(delta)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
              <line x1={sxB(eps)} x2={sxB(eps)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
              <path d={linePath(bound.xs, bound.ys, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
              <path d={linePath(emp.xs, emp.ys, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} strokeLinejoin="round" />
              <circle cx={sxB(clamp(Dn, 0, tmax))} cy={syB(0)} r={5} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxB(eps) + 5} y={mB.t + 12} color="var(--ink-2)" size={10.5}>
                {`ε = ${num(eps, 3)}`}
              </SvgText>
              <SvgText x={wB - mB.r - 4} y={syB(delta) - 6} anchor="end" color="var(--ink-2)" size={10.5}>
                {`δ = ${dkey}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("$\\Pr(D_n > t)$ simulada", "simulated $\\Pr(D_n > t)$"), color: 'var(--viz-1)', kind: 'line' },
                { label: tr("cota DKW", "DKW bound"), color: 'var(--viz-2)', kind: 'line' },
                { label: tr("$D_n$ de la muestra", "sample $D_n$"), color: 'var(--viz-8)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
