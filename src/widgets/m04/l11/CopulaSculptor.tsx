import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Slider, Segmented, Select, Button, Readout, Legend, Callout, RichText, ROLE, type Vec2 } from '@/widgets/kit';
import {
  MARGINALS,
  marginalOf,
  COPULAS,
  makeCopBase,
  sampleCopula,
  applyMarginals,
  paramFromTau,
  tailCoef,
  pearson,
  spearman,
  kendall,
  quantile,
  PointCloud,
  PlotRect,
  EdgeTicks,
  niceTicks,
  panelTitle,
  cols,
  useNarrow,
  num,
  type CopKey,
  type MargKey,
} from './lib';

/**
 * Interactivo 2 de m04-l11: escultor de cópulas.
 * Pregunta: si fijo las marginales y la correlación de Pearson, ¿queda fija la conjunta? No: se elige una cópula
 * (gaussiana, t, Clayton, Gumbel), se calibra su parámetro para que el Pearson de la muestra sea el mismo en las cuatro,
 * y se ve cómo la estructura de las esquinas del cuadrado unidad cambia por completo. Las marginales se eligen aparte:
 * Pearson cambia con ellas aunque la cópula no se toque, y su máximo alcanzable puede quedarse lejos de 1.
 */

const N = 800;
const C = 0.1; // lado de las esquinas resaltadas
const KINDS: CopKey[] = ['gauss', 't', 'clayton', 'gumbel'];

interface Built {
  u: Float64Array;
  v: Float64Array;
  x: Float64Array;
  y: Float64Array;
  tau: number;
  r: number;
  rs: number;
  kt: number;
  capped: boolean;
}

export default function CopulaSculptor({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [mx, setMx] = useState<MargKey>('normal');
  const [my, setMy] = useState<MargKey>('normal');
  const [cop, setCop] = useState<CopKey>('clayton');
  const [mode, setMode] = useState<'pearson' | 'tau'>('pearson');
  const [target, setTarget] = useState(0.6);
  const [nu, setNu] = useState(3);
  const [seed, setSeed] = useState(11);

  const base = useMemo(() => makeCopBase(seed, N), [seed]);

  const built = useMemo(() => {
    const MX = marginalOf(mx);
    const MY = marginalOf(my);
    const out: Partial<Record<CopKey, Built>> = {};
    const finish = (kind: CopKey, tau: number, capped: boolean): Built => {
      const { u, v } = sampleCopula(kind, tau, nu, base);
      const { x, y } = applyMarginals(u, v, MX, MY);
      return { u, v, x, y, tau, r: pearson(x, y), rs: spearman(x, y), kt: kendall(x, y), capped };
    };
    out.indep = finish('indep', 0, false);
    for (const kind of KINDS) {
      if (mode === 'tau') {
        out[kind] = finish(kind, target, false);
        continue;
      }
      // calibrar τ para que el Pearson muestral valga `target` (mismos números aleatorios, así la función es continua y creciente)
      const rAt = (tau: number) => {
        const { u, v } = sampleCopula(kind, tau, nu, base);
        const { x, y } = applyMarginals(u, v, MX, MY);
        return pearson(x, y);
      };
      if (rAt(0.95) < target) {
        out[kind] = finish(kind, 0.95, true);
        continue;
      }
      let lo = 0;
      let hi = 0.95;
      for (let i = 0; i < 16; i++) {
        const mid = 0.5 * (lo + hi);
        if (rAt(mid) < target) lo = mid;
        else hi = mid;
      }
      out[kind] = finish(kind, 0.5 * (lo + hi), false);
    }
    return out as Record<CopKey, Built>;
  }, [mx, my, mode, target, nu, base]);

  const cur = built[cop];
  const par = paramFromTau(cop, cur.tau);
  const tc = tailCoef(cop, par, nu);

  // colores por esquina
  const colors = (b: Built) => {
    const cs: string[] = new Array(b.u.length);
    for (let i = 0; i < b.u.length; i++) cs[i] = b.u[i] < C && b.v[i] < C ? ROLE.e1 : b.u[i] > 1 - C && b.v[i] > 1 - C ? ROLE.e2 : ROLE.u;
    return cs;
  };
  const curColors = useMemo(() => colors(cur), [cur]); // eslint-disable-line react-hooks/exhaustive-deps
  let lowN = 0;
  let upN = 0;
  for (let i = 0; i < N; i++) {
    if (cur.u[i] < C && cur.v[i] < C) lowN++;
    if (cur.u[i] > 1 - C && cur.v[i] > 1 - C) upN++;
  }

  const uvPts = useMemo(() => Array.from(cur.u, (u, i) => [u, cur.v[i]] as Vec2), [cur]);
  const xyPts = useMemo(() => Array.from(cur.x, (x, i) => [x, cur.y[i]] as Vec2), [cur]);
  const dom = useMemo(() => {
    const d = (a: Float64Array): [number, number] => {
      const lo = quantile(a, 0.005);
      const hi = quantile(a, 0.995);
      const pad = 0.08 * (hi - lo || 1);
      return [lo - pad, hi + pad];
    };
    return { x: d(cur.x), y: d(cur.y) };
  }, [cur]);

  const H = narrow ? 260 : 330;
  const thumbs = useMemo(() => KINDS.map((k) => ({ k, pts: Array.from(built[k].u, (u, i) => [u, built[k].v[i]] as Vec2), cs: colors(built[k]) })), [built]); // eslint-disable-line react-hooks/exhaustive-deps
  const cappedKinds = mode === 'pearson' ? KINDS.filter((k) => built[k].capped) : [];
  const capped = cappedKinds.length > 0;
  const rMaxHint = capped ? Math.max(...cappedKinds.map((k) => built[k].r)) : 0;
  const NAME: Record<string, string> = { gauss: en ? 'Gaussian' : 'gaussiana', t: '$t$', clayton: 'Clayton', gumbel: 'Gumbel' };
  const cappedNames = cappedKinds.map((k) => NAME[k]).join(', ');
  const cappedTextEs =
    cappedKinds.length === KINDS.length
      ? `Con estas marginales ninguna de las cuatro cópulas llega a $r = ${num(target, 2)}$: incluso con dependencia casi perfecta (τ = 0.95) el Pearson se queda en $r \\approx ${num(rMaxHint, 2)}$. Es el segundo defecto de $r$: su rango depende de las marginales.`
      : `Con estas marginales, ${cappedKinds.length === 1 ? `la cópula ${cappedNames} no llega` : `las cópulas ${cappedNames} no llegan`} a $r = ${num(target, 2)}$ ni con τ = 0.95 (con ese τ, que es el que se muestra, el Pearson no pasa de $r \\approx ${num(rMaxHint, 2)}$). El Pearson alcanzable depende de las marginales y también de la cópula.`;
  const cappedText = en ? (cappedKinds.length === KINDS.length
    ? `With these marginals none of the four copulas reaches $r = ${num(target, 2)}$: even with nearly perfect dependence (τ = 0.95), Pearson reaches only $r \\approx ${num(rMaxHint, 2)}$. Its range depends on the marginals.`
    : `With these marginals, ${cappedNames} cannot reach $r = ${num(target, 2)}$ even with τ = 0.95 (the displayed value; Pearson stays below $r \\approx ${num(rMaxHint, 2)}$). Attainable Pearson correlation depends on the marginals and the copula.`) : cappedTextEs;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setMx('normal');
        setMy('normal');
        setCop('clayton');
        setMode('pearson');
        setTarget(0.6);
        setNu(3);
        setSeed(11);
      }}
      hint={en ? "Fix Pearson correlation and explore the four copulas (also by clicking thumbnails): correlation stays the same but the corners do not. Then parameterize by $\\tau$ (fixing the copula), change a marginal and observe Pearson and Spearman." : "Fija el Pearson y recorre las cuatro cópulas (también tocando las miniaturas): la correlación es la misma y las esquinas del cuadrado, no. Después parametriza por $\\tau$ (la cópula queda fija), cambia una marginal y mira qué le pasa a Pearson y qué no le pasa a Spearman."}
      controls={
        <>
          <Select label={en ? "Marginal of $X$" : "Marginal de $X$"} value={mx} options={MARGINALS.map((m) => ({ value: m.key, label: en ? ({ normal: "Normal", lognormal: "Lognormal (σ = 1)", exp: "Exponential", t3: "Student’s t (3 df)", unif: "Uniform" } as Record<MargKey, string>)[m.key] : m.label }))} onChange={setMx} />
          <Select label={en ? "Marginal of $Y$" : "Marginal de $Y$"} value={my} options={MARGINALS.map((m) => ({ value: m.key, label: m.label }))} onChange={setMy} />
          <Select label={en ? "Copula" : "Cópula"} value={cop} options={COPULAS.map((c) => ({ value: c.key, label: en ? ({ gauss: "Gaussian", t: "Student’s t", clayton: "Clayton", gumbel: "Gumbel", indep: "Independence" } as Record<CopKey, string>)[c.key] : c.label }))} onChange={setCop} />
          <Segmented
            label={en ? "Parameterize by" : "Parametrizar por"}
            value={mode}
            options={[
              { value: 'pearson', label: (en ? "Data Pearson" : 'Pearson de los datos') },
              { value: 'tau', label: (en ? "Kendall's τ" : 'τ de Kendall') },
            ]}
            onChange={setMode}
          />
          <Slider label={mode === 'pearson' ? (en ? "Target Pearson $r$" : 'Pearson objetivo $r$') : 'Kendall $\\tau$'} value={target} min={0.05} max={0.9} step={0.01} onChange={setTarget} />
          <Slider label={en ? "Degrees of freedom $\\nu$ ($t$ copula)" : "Grados de libertad $\\nu$ (cópula $t$)"} value={nu} min={2.5} max={30} step={0.5} onChange={setNu} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New sample" : "Nueva muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Pearson $r$ (data)" : "Pearson $r$ (datos)"} value={num(cur.r, 3)} color={ROLE.u} emphasis />
          <Readout label="Spearman $\rho_S$" value={num(cur.rs, 3)} />
          <Readout label="Kendall $\tau$" value={num(cur.kt, 3)} />
          <Readout label={en ? "Copula $\\lambda_L$ / $\\lambda_U$" : "$\\lambda_L$ / $\\lambda_U$ de la cópula"} value={`${num(tc.lower, 2)} / ${num(tc.upper, 2)}`} />
          <Readout label={`${en ? "Lower corner" : "Esquina inferior"} (${num(N * C * C, 0)} ${en ? "expected under independence" : "esperados con independencia"})`} value={String(lowN)} color={ROLE.e1} />
          <Readout label={en ? "Upper corner" : "Esquina superior"} value={String(upN)} color={ROLE.e2} />
          {capped && (
            <Callout tone="warn">
              <RichText text={cappedText} />
            </Callout>
          )}
          {!capped && mode === 'pearson' && (
            <Callout tone="info">
              <RichText text={en ? `The four copulas give the same $r$ with τ of ${KINDS.map((k) => num(built[k].tau, 2)).join(', ')}: equal linear correlation, different structures.` : `Las cuatro cópulas dan el mismo $r$ con τ de ${KINDS.map((k) => num(built[k].tau, 2)).join(', ')}: igual correlación lineal, estructuras distintas.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={cols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Copula space: $(U, V) = (F(X), G(Y))$" : "Espacio de la cópula: $(U, V) = (F(X), G(Y))$"} />
          </div>
          <Plot x={[0, 1]} y={[0, 1]} equal height={H} grid="major" xStep={0.25} yStep={0.25} ariaLabel={en ? "Samples in the unit square" : "Muestras en el cuadrado unidad"}>
            <PlotRect x0={0} x1={C} y0={0} y1={C} fill={ROLE.e1} fillOpacity={0.14} stroke={ROLE.e1} width={1.2} dashed />
            <PlotRect x0={1 - C} x1={1} y0={1 - C} y1={1} fill={ROLE.e2} fillOpacity={0.14} stroke={ROLE.e2} width={1.2} dashed />
            <PointCloud points={uvPts} colors={curColors} r={narrow ? 2.1 : 2.5} opacity={0.7} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Data space $(X, Y)$ with selected marginals" : "Espacio de los datos $(X, Y)$ con las marginales elegidas"} />
          </div>
          <Plot x={dom.x} y={dom.y} equal={false} height={H} grid="major" axes={false} ticks={false} ariaLabel={en ? "Samples in data space" : "Muestras en el espacio de los datos"}>
            <EdgeTicks xTicks={niceTicks(dom.x)} yTicks={niceTicks(dom.y)} fmt={(v) => num(v, Math.abs(v) >= 10 ? 0 : 1)} />
            <PointCloud points={xyPts} colors={curColors} r={narrow ? 2.1 : 2.5} opacity={0.7} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "Same calibration criterion in all four copulas (click one to select it)" : "Mismo criterio de calibración en las cuatro cópulas (toca una para elegirla)"} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: '0.5rem' }}>
          {thumbs.map((t) => {
            const b = built[t.k];
            const sel = t.k === cop;
            return (
              <button
                key={t.k}
                type="button"
                aria-pressed={sel}
                onClick={() => setCop(t.k)}
                style={{
                  minWidth: 0,
                  padding: '0.25rem',
                  borderStyle: 'solid',
                  borderWidth: sel ? 2 : 1,
                  borderColor: sel ? 'var(--accent)' : 'var(--line)',
                  borderRadius: 8,
                  background: 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
                  {en && t.k === "gauss" ? "Gaussian" : COPULAS.find((c) => c.key === t.k)!.short} · τ {num(b.tau, 2)} · r {num(b.r, 2)}
                </div>
                <div style={{ pointerEvents: 'none' }}>
                  <Plot x={[0, 1]} y={[0, 1]} equal height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} ariaLabel={`${en ? "Copula thumbnail" : "Miniatura de la cópula"} ${t.k}`}>
                    <PlotRect x0={0} x1={1} y0={0} y1={1} stroke="var(--line)" width={1} />
                    <PointCloud points={t.pts} colors={t.cs} r={1.5} opacity={0.65} stroke="none" />
                  </Plot>
                </div>
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "lower corner $[0, 0.1]^2$ (joint crashes)" : 'esquina inferior $[0, 0.1]^2$ (caídas conjuntas)'), color: ROLE.e1, kind: 'dot' },
            { label: (en ? "upper corner (joint rises)" : 'esquina superior (subidas conjuntas)'), color: ROLE.e2, kind: 'dot' },
            { label: (en ? "other points" : 'resto'), color: ROLE.u, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
