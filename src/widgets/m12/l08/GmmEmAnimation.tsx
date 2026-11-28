import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, PointMark, Polygon, Curve, Segment, usePlot, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useWidth, num, clamp, r2, rng, Chart, SvgText, panelTitle, COMP, extent } from './lib';
import { bestOfRuns, ellipse, emRun, initFromKmeans, initFromMeans, mixColor, type Gmm, type P2 } from './core';
import { emData, EM_N } from './data';

/*
  Interactivo 1 de m12-l08: EM en acción.
  Pregunta: ¿qué hace cada mitad de una iteración de EM sobre elipses y colores, y qué pasa con una mala inicialización?
  Modelo explícito: 180 puntos de una mezcla de tres gaussianas con covarianzas completas (data.ts, semilla 7); K = 3 y covarianza completa.
  Todo sale de emRun (core.ts): paso E con responsabilidades en log-espacio y paso M con las fórmulas de la lección; se detiene cuando la
  log-verosimilitud media sube menos de 1e-6 entre dos iteraciones. La referencia es el mejor resultado de 30 siembras k-means++ + Lloyd
  (semillas 100 a 129) sobre los mismos datos.
*/

const BOX: [number, number, number, number] = [-7, 7, -3.8, 4.2];
const K = 3;
type Preset = 'center' | 'right' | 'kmeans' | 'own';
const PRESETS: Record<'center' | 'right', P2[]> = {
  center: [
    [0, 0],
    [0.5, 0],
    [-0.5, 0.3],
  ],
  right: [
    [3, 1],
    [3.5, -1],
    [-3, 0],
  ],
};
const TOL = 1e-7;

function Cloud({ X, n, resp, step0 }: { X: Float64Array; n: number; resp: Float64Array | null; step0: boolean }) {
  const { sx, sy } = usePlot();
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(
      <circle
        key={i}
        cx={r2(sx(X[2 * i]))}
        cy={r2(sy(X[2 * i + 1]))}
        r={3.6}
        fill={resp && !step0 ? mixColor(resp, i * K, K, COMP) : 'var(--ink-3)'}
        stroke="var(--viz-surface)"
        strokeWidth={0.9}
        opacity={0.96}
      />,
    );
  }
  return <g>{out}</g>;
}

function LlChart({ ll, upto, best, T, locale }: { ll: number[]; upto: number; best: number; T: number; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [rf, w] = useWidth<HTMLDivElement>(560, 240);
  const H = 160;
  const [lo, hi] = extent(ll);
  const top = Math.max(hi, best);
  const pad = Math.max(0.01, (top - lo) * 0.12);
  const xmax = Math.max(T, 6);
  const pts = ll.slice(0, upto + 1);
  return (
    <div ref={rf} style={{ minWidth: 0 }}>
      <Chart
        width={Math.max(240, w)}
        height={H}
        x={{ domain: [0, xmax], label: (en ? 'iteration t' : 'iteración t') }}
        y={{ domain: [lo - pad, top + pad], label: 'ℓ(θ_t) / n' }}
        ariaLabel={en ? "Mean log-likelihood at each EM iteration" : "Log-verosimilitud media en cada iteración de EM"}
      >
        {(c) => (
          <g>
            <line x1={c.x0} x2={c.x1} y1={c.sy(best)} y2={c.sy(best)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 3" />
            <SvgText x={c.x1 - 4} y={c.sy(best) - 5} anchor="end" size={10.5}>
              {en ? "best of 30 seeds" : "mejor de 30 siembras"}
            </SvgText>
            <path d={pts.map((v, t) => `${t ? 'L' : 'M'}${c.sx(t)},${c.sy(v)}`).join('')} fill="none" stroke="var(--viz-1)" strokeWidth={1.8} />
            {pts.map((v, t) => (
              <circle key={t} cx={c.sx(t)} cy={c.sy(v)} r={t === upto ? 5.5 : 2.6} fill="var(--viz-1)" stroke={t === upto ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={t === upto ? 2 : 1} />
            ))}
          </g>
        )}
      </Chart>
    </div>
  );
}

export default function GmmEmAnimation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const { X } = emData();
  const n = EM_N;
  const [preset, setPreset] = useState<Preset>('center');
  const [c0, setC0] = useState<P2[]>(PRESETS.center);

  const ref = useMemo(() => {
    const { best, all } = bestOfRuns(X, n, K, 'full', rng(100), 30, { maxIter: 300, tol: 1e-9 });
    const b = best.frames[best.frames.length - 1].ll;
    const hits = all.filter((r) => r.frames[r.frames.length - 1].ll > b - 1e-3).length;
    return { ll: b, hits, runs: all.length };
  }, [X, n]);

  const g0: Gmm = useMemo(() => (preset === 'kmeans' ? initFromKmeans(X, n, K, 'full', rng(101)) : initFromMeans(c0, 1)), [preset, c0, X, n]);
  const run = useMemo(() => emRun(X, n, g0, 'full', { maxIter: 400, tol: TOL }), [g0, X, n]);
  const T = run.frames.length - 1;
  const total = 2 * T + 2;
  const st = useStepper(total, { interval: 420 });
  const step = Math.min(st.step, total - 1);

  const phase: 'init' | 'E' | 'M' = step === 0 ? 'init' : step % 2 === 1 ? 'E' : 'M';
  const t = step === 0 ? 0 : phase === 'E' ? (step - 1) / 2 : step / 2;
  const f = run.frames[t];
  const colors = phase === 'M' ? run.frames[t - 1].resp : f.resp;
  const prevMu = phase === 'M' ? run.frames[t - 1].g.mu : null;
  const final = phase === 'E' && t === T;
  const lls = run.frames.map((fr) => fr.ll);
  const monotone = lls.every((v, i) => i === 0 || v >= lls[i - 1] - 1e-9);
  const llEnd = lls[T];
  const stuck = final && llEnd < ref.ll - 1e-3;

  const ambiguous = useMemo(() => {
    if (phase === 'init') return null;
    let c = 0;
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let k = 0; k < K; k++) m = Math.max(m, colors[i * K + k]);
      if (m < 0.9) c++;
    }
    return c;
  }, [colors, phase, n]);

  const choose = (p: Preset) => {
    if (p === 'own') return;
    setPreset(p);
    if (p !== 'kmeans') setC0(PRESETS[p]);
    st.reset();
  };
  const onDrag = (k: number, v: P2) => {
    setPreset('own');
    setC0(c0.map((q, i) => (i === k ? ([clamp(v[0], BOX[0] + 0.3, BOX[1] - 0.3), clamp(v[1], BOX[2] + 0.3, BOX[3] - 0.3)] as P2) : q)));
    st.reset();
  };

  const phaseLabel = phase === 'init' ? (en ? 'initial parameters' : 'parámetros iniciales') : phase === 'E' ? (final ? (en ? 'final E-step' : 'paso E, final') : (en ? 'E-step' : 'paso E')) : (en ? 'M-step' : 'paso M');
  let msg: string;
  if (phase === 'init') {
    msg = 'Solo hay parámetros iniciales: tres elipses con la misma forma redonda. Pulsa avanzar. El paso E colorea cada punto con sus responsabilidades; el paso M mueve las elipses.';
  } else if (phase === 'E') {
    msg = final
      ? stuck
        ? `Convergió, pero con ℓ/n = ${num(llEnd, 4)}, por debajo del mejor valor conocido (${num(ref.ll, 4)}): un óptimo local. EM no puede salir de él por sí mismo.`
        : `Convergió con ℓ/n = ${num(llEnd, 4)}, el mejor valor que conocemos para estos datos. Los colores mezclados marcan los puntos que ninguna componente se queda del todo.`
      : `Cada punto reparte su color entre las tres componentes según $r_{ik}$, con los parámetros quietos. ${ambiguous} puntos tienen $\\max_k r_{ik} < 0.9$.`;
  } else {
    msg = `Cada componente pasa a la media y a la covarianza de los puntos ponderados por sus responsabilidades. Las líneas discontinuas son lo que se mueven las medias; ℓ/n sube a ${num(f.ll, 4)} sin tocar los colores.`;
  }

  if (en) {
    if (phase === 'init') msg = 'There are only initial parameters: three equally round ellipses. Advance. The E-step colors each point by its responsibilities; the M-step moves the ellipses.';
    else if (phase === 'E') msg = final ? (stuck ? 'Converged, but ℓ/n = ' + num(llEnd, 4) + ' is below the best known value (' + num(ref.ll, 4) + '): a local optimum EM cannot escape on its own.' : 'Converged with ℓ/n = ' + num(llEnd, 4) + ', the best known value for these data. Mixed colors mark points no component fully claims.') : 'Each point shares its color across three components according to r_ik, keeping parameters fixed. ' + ambiguous + ' points have max_k r_ik < 0.9.';
    else msg = 'Each component moves to the responsibility-weighted mean and covariance. Dashed lines show mean movement; ℓ/n rises to ' + num(f.ll, 4) + ' without changing colors.';
  }

  return (
    <Widget
      onReset={() => {
        setPreset('center');
        setC0(PRESETS.center);
        st.reset();
      }}
      hint={en ? "In the initial state drag the three means. Play or advance half an iteration with the arrows. Try “Two on the right”." : "En el estado inicial arrastra las tres medias. Reproduce o avanza media iteración con las flechas. Prueba «Dos a la derecha»."}
      controls={
        <Segmented<Preset>
          label={en ? "Initialization" : "Inicialización"}
          value={preset}
          onChange={choose}
          options={[
            { value: 'center', label: (en ? 'All in the center' : 'Todas en el centro') },
            { value: 'right', label: (en ? 'Two on the right' : 'Dos a la derecha') },
            { value: 'kmeans', label: (en ? 'From k-means' : 'Desde k-means') },
            ...(preset === 'own' ? [{ value: 'own' as Preset, label: (en ? 'Your own' : 'La tuya') }] : []),
          ]}
        />
      }
      readouts={
        <>
          <Readout label={en ? "Iteration" : "Iteración"} value={`${t} ${en ? "of" : "de"} ${T}`} />
          <Readout label={en ? "Step" : "Paso"} value={phaseLabel} />
          <Readout label="$\ell(\theta_t)/n$" value={num(f.ll, 4)} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Best of 30 k-means seeds" : "Mejor de 30 siembras k-means"} value={num(ref.ll, 4)} />
          <Readout label={en ? "k-means seeds reaching it" : "Siembras k-means que lo alcanzan"} value={`${ref.hits} ${en ? "of" : "de"} ${ref.runs}`} />
          <Readout label={en ? "Weights $\\pi_k$" : "Pesos $\\pi_k$"} value={f.g.pi.map((v) => num(v, 2)).join(' · ')} />
          <Readout label={en ? "Points with $\\max_k r_{ik} < 0.9$" : "Puntos con $\\max_k r_{ik} < 0.9$"} value={ambiguous === null ? (en ? 'n/a' : 'n/d') : String(ambiguous)} />
          <Callout tone={final ? (stuck ? 'warn' : 'good') : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Data, means and Mahalanobis ellipses (radii 1 and 2) of the three components" : "Datos, medias y elipses de Mahalanobis (radios 1 y 2) de las tres componentes"} />
      </div>
      <Plot x={[BOX[0], BOX[1]]} y={[BOX[2], BOX[3]]} grid={false} ticks={false} axes={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} ariaLabel={en ? "Points colored by responsibilities and component ellipses" : "Puntos coloreados por sus responsabilidades y elipses de las componentes"}>
        {f.g.mu.map((m, k) => (
          <g key={k}>
            <Polygon points={ellipse(m, f.g.cov[k], 2)} fill={COMP[k]} fillOpacity={0.1} stroke={COMP[k]} width={1.6} />
            <Curve points={ellipse(m, f.g.cov[k], 1)} color={COMP[k]} width={1.1} dashed opacity={0.7} />
          </g>
        ))}
        <Cloud X={X} n={n} resp={colors} step0={phase === 'init'} />
        {prevMu && f.g.mu.map((m, k) => <Segment key={`s${k}`} from={prevMu[k]} to={m} color={COMP[k]} width={2.2} dashed />)}
        {step === 0
          ? f.g.mu.map((m, k) => <Draggable key={k} value={m} onChange={(v) => onDrag(k, v)} color={COMP[k]} r={8} name={`${en ? "Initial mean" : "Media inicial"} ${k + 1}`} snap={0.1} />)
          : f.g.mu.map((m, k) => <PointMark key={k} at={m} color={COMP[k]} r={7} />)}
      </Plot>
      <div style={{ margin: '0.45rem 0' }}>
        <Player stepper={st} label={(s) => (s === 0 ? (en ? 'start, θ0' : 'inicio, θ0') : s % 2 === 1 ? `${en ? "E-step with" : "paso E con"} θ${(s - 1) / 2}` : `${en ? "M-step" : "paso M"}: θ${s / 2 - 1} ${en ? "to" : "a"} θ${s / 2}`)} />
      </div>
      <div style={panelTitle}>
        <RichText text={`${en ? "Mean log-likelihood per point" : "Log-verosimilitud media por punto"}: ${monotone ? (en ? 'never decreases' : 'no baja nunca') : (en ? 'decreases at some iteration' : 'baja en alguna iteración')} (${T} ${en ? "iterations to tolerance" : "iteraciones hasta la tolerancia"} $10^{-7}$)`} />
      </div>
      <LlChart ll={lls} upto={t} best={ref.ll} T={T} locale={locale} />
      <Legend
        items={[
          { label: (en ? 'component 1' : 'componente 1'), color: COMP[0], kind: 'dot' },
          { label: (en ? 'component 2' : 'componente 2'), color: COMP[1], kind: 'dot' },
          { label: (en ? 'component 3' : 'componente 3'), color: COMP[2], kind: 'dot' },
          { label: (en ? 'point with shared responsibility: mixed color' : 'punto con responsabilidad repartida: color mezclado'), color: 'var(--ink-3)', kind: 'dot' },
          { label: (en ? 'best known value' : 'mejor valor conocido'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
