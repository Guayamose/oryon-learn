import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,
  Segment,
  PointMark,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { rng, num, useNarrow, PlotText } from './lib';

/*
  Interactivo 4 de m04-l12: varianza explicada y no explicada.
  Pregunta: ¿cómo se reparte Var(Y) entre lo que X explica y lo que no?
  Cuatro grupos X = 1..4 con probabilidades p_k; dentro del grupo k, Y = s·c_k + σ·h_k·ξ con ξ estandarizado (media 0
  y varianza 1 exactas en cada grupo), así que la nube es exactamente la ley de (X, Y) y las cuentas son exactas.
  El lector cambia el ruido dentro de los grupos (σ) y la separación entre ellos (s). La barra apilada muestra
  Var(Y) = E[Var(Y | X)] + Var(E[Y | X]); al pulsar un punto se ve su desviación partida en dos tramos ortogonales.
*/

const K = 4;
const C = [-1.1, 0.5, -0.3, 1.3];
const H_HETERO = [0.75, 1.15, 1.55, 0.35];
const P_EQUAL = [0.25, 0.25, 0.25, 0.25];
const P_UNEQUAL = [0.4, 0.3, 0.2, 0.1];
const N_TOTAL = 160;
const Y_MAX = 6.5;
const S_INIT = 1.5;
const SIG_INIT = 0.6;
const S_MAX = 2.5;
const SIG_MAX = 1.2;

const COL_WITHIN = 'var(--viz-3)';
const COL_BETWEEN = 'var(--viz-2)';

/** Ruido estandarizado: media 0 y varianza 1 exactas (con divisor n) para cada grupo. */
function standardNoise(n: number, seed: number): number[] {
  const r = rng(seed);
  const v = Array.from({ length: n }, () => r.normal());
  const m = v.reduce((s, a) => s + a, 0) / n;
  const sd = Math.sqrt(v.reduce((s, a) => s + (a - m) ** 2, 0) / n);
  return v.map((a) => (a - m) / sd);
}

export default function TotalVariance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [s, setS] = useState(S_INIT);
  const [sigma, setSigma] = useState(SIG_INIT);
  const [hetero, setHetero] = useState(false);
  const [unequal, setUnequal] = useState(false);
  const [sel, setSel] = useState<{ k: number; i: number } | null>({ k: 3, i: 2 });
  const narrow = useNarrow();

  const p = unequal ? P_UNEQUAL : P_EQUAL;
  const counts = p.map((pk) => Math.round(pk * N_TOTAL));
  // ruido fijo por grupo (no cambia al mover los deslizadores) y posiciones horizontales con dispersión
  const noise = useMemo(() => [0, 1, 2, 3].map((k) => standardNoise(counts[k], 100 + k + (unequal ? 10 : 0))), [unequal]); // eslint-disable-line react-hooks/exhaustive-deps
  const jitter = useMemo(() => [0, 1, 2, 3].map((k) => {
    const r = rng(300 + k + (unequal ? 10 : 0));
    return Array.from({ length: counts[k] }, () => (r.uniform() - 0.5) * 0.5);
  }), [unequal]); // eslint-disable-line react-hooks/exhaustive-deps

  const h = hetero ? H_HETERO : [1, 1, 1, 1];
  const mu = C.map((c) => s * c);
  const sd = h.map((hk) => sigma * hk);
  const meanY = mu.reduce((acc, m, k) => acc + p[k] * m, 0);
  const within = sd.reduce((acc, v, k) => acc + p[k] * v * v, 0); // E[Var(Y|X)]
  const between = mu.reduce((acc, m, k) => acc + p[k] * (m - meanY) ** 2, 0); // Var(E[Y|X])
  const total = within + between;
  const eta2 = total > 1e-12 ? between / total : 0;

  // cota para la escala de la barra: el máximo posible con los deslizadores al tope
  const maxTotal = useMemo(() => {
    let best = 0;
    for (const pp of [P_EQUAL, P_UNEQUAL]) {
      const m = C.reduce((a, c, k) => a + pp[k] * S_MAX * c, 0);
      const b = C.reduce((a, c, k) => a + pp[k] * (S_MAX * c - m) ** 2, 0);
      const w = pp.reduce((a, q, j) => a + q * (SIG_MAX * Math.max(1, H_HETERO[j])) ** 2, 0);
      best = Math.max(best, b + w);
    }
    return best;
  }, []);

  const points: { k: number; i: number; at: Vec2 }[] = [];
  for (let k = 0; k < K; k++) for (let i = 0; i < counts[k]; i++) points.push({ k, i, at: [k + 1 + jitter[k][i], mu[k] + sd[k] * noise[k][i]] });
  const selPt = sel && sel.i < counts[sel.k] ? points.find((q) => q.k === sel.k && q.i === sel.i) : undefined;

  const onClick = (q: Vec2) => {
    let best: (typeof points)[number] | undefined;
    let bd = Infinity;
    for (const pt of points) {
      const d = Math.hypot((pt.at[0] - q[0]) * 2.2, pt.at[1] - q[1]);
      if (d < bd) {
        bd = d;
        best = pt;
      }
    }
    if (best && bd < 0.6) setSel({ k: best.k, i: best.i });
  };

  const reset = () => {
    setS(S_INIT);
    setSigma(SIG_INIT);
    setHetero(false);
    setUnequal(false);
    setSel({ k: 3, i: 2 });
  };

  let status: { tone: 'info' | 'good' | 'warn'; text: string } | null = null;
  if (s < 0.05) status = { tone: 'info', text: tr("Sin separación, $\\E[Y \\given X]$ es constante: $X$ no explica nada y toda la varianza es interna, $\\eta^2 = 0$.", "Without separation, $\\E[Y \\given X]$ is constant: $X$ explains nothing and all variance is within groups, $\\eta^2 = 0$.") };
  else if (sigma < 0.05) status = { tone: 'good', text: tr("Sin ruido, $Y$ es función de $X$: $\\Var(Y \\given X) = 0$ y $\\E[Y \\given X] = Y$, $\\eta^2 = 1$.", "Without noise, $Y$ is a function of $X$: $\\Var(Y \\given X) = 0$ and $\\E[Y \\given X] = Y$, $\\eta^2 = 1$.") };
  else if (hetero) status = { tone: 'info', text: tr("Con ruido distinto en cada grupo, $\\Var(Y \\given X)$ es una variable aleatoria: el término no explicado es su media ponderada.", "With different noise in each group, $\\Var(Y \\given X)$ is a random variable: the unexplained term is its weighted mean.") };

  const bar = (w: number, color: string): CSSProperties => ({ width: `${(100 * w) / maxTotal}%`, background: color, height: '100%', transition: 'width 120ms linear' });

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={tr("Mueve el ruido y la separación; pulsa un punto para ver su desviación partida en dos tramos.", "Adjust noise and separation; click a point to see its deviation split in two.")}
      controls={
        <>
          <Slider label={tr("Ruido dentro de los grupos $\\sigma$", "Within-group noise $\\sigma$")} value={sigma} min={0} max={SIG_MAX} step={0.02} onChange={setSigma} color={COL_WITHIN} />
          <Slider label={tr("Separación entre grupos $s$", "Between-group separation $s$")} value={s} min={0} max={S_MAX} step={0.05} onChange={setS} color={COL_BETWEEN} />
          <ControlGroup>
            <Toggle label={tr("Ruido distinto en cada grupo", "Different noise in each group")} checked={hetero} onChange={setHetero} />
            <Toggle label={tr("Grupos de distinta probabilidad", "Unequal group probabilities")} checked={unequal} onChange={setUnequal} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\Var(Y)$" value={num(total, 3)} emphasis />
          <Readout label={tr("$\\E[\\Var(Y \\given X)]$, no explicada", "$\\E[\\Var(Y \\given X)]$, unexplained")} value={num(within, 3)} color={COL_WITHIN} />
          <Readout label={tr("$\\Var(\\E[Y \\given X])$, explicada", "$\\Var(\\E[Y \\given X])$, explained")} value={num(between, 3)} color={COL_BETWEEN} />
          <Readout label="$\eta^2 = \Var(\E[Y \given X]) / \Var(Y)$" value={num(eta2, 3)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[0.35, 4.65]} y={[-Y_MAX - 1.1, Y_MAX + 0.7]} equal={false} height={narrow ? 300 : 350} grid={false} axes={false} onClick={onClick} ariaLabel={tr("Nube de puntos agrupada por X, medias de grupo y media global", "Points grouped by X, group means and overall mean")}>
        {[-6, -3, 0, 3, 6].map((v) => (
          <g key={v}>
            <Segment from={[0.35, v]} to={[4.65, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[0.35, v]} anchor="start" offset={[2, -8]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--ink-3)' }}>
              {v < 0 ? `−${-v}` : String(v)}
            </PlotText>
          </g>
        ))}
        <Segment from={[0.35, meanY]} to={[4.65, meanY]} color="var(--ink-2)" width={1.6} dashed />
        {points.map((pt) => (
          <PointMark key={`${pt.k}-${pt.i}`} at={pt.at} r={3.2} color={ROLE.data} />
        ))}
        {mu.map((m, k) => (
          <Segment key={`m${k}`} from={[k + 1 - 0.36, m]} to={[k + 1 + 0.36, m]} color="var(--viz-5)" width={3.4} />
        ))}
        {selPt && (
          <g>
            <Segment from={[selPt.at[0] + 0.05, meanY]} to={[selPt.at[0] + 0.05, mu[selPt.k]]} color={COL_BETWEEN} width={3.4} />
            <Segment from={[selPt.at[0] - 0.05, mu[selPt.k]]} to={[selPt.at[0] - 0.05, selPt.at[1]]} color={COL_WITHIN} width={3.4} />
            <PointMark at={selPt.at} r={6} color="var(--ink)" hollow />
          </g>
        )}
        {[1, 2, 3, 4].map((k) => (
          <PlotText key={`x${k}`} at={[k, -Y_MAX - 0.55]} style={{ fontWeight: 500, fontSize: narrow ? 10.5 : 11.5 }}>
            {narrow ? `X = ${k}` : `X = ${k}  (p = ${p[k - 1]})`}
          </PlotText>
        ))}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr("media de grupo $\\E[Y \\given X = k]$", "group mean $\\E[Y \\given X = k]$"), color: 'var(--viz-5)', kind: 'line' },
            { label: tr("media global $\\E[Y]$", "overall mean $\\E[Y]$"), color: 'var(--ink-2)', kind: 'dash' },
            { label: tr("tramo explicado", "explained component"), color: COL_BETWEEN, kind: 'line' },
            { label: tr("tramo no explicado", "unexplained component"), color: COL_WITHIN, kind: 'line' },
          ]}
        />
      </div>
      <div style={{ margin: '0.6rem 0.25rem 0.2rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>
          <RichText text="$\Var(Y) = \E[\Var(Y \given X)] + \Var(\E[Y \given X])$" />
        </div>
        <div style={{ display: 'flex', height: 22, borderRadius: 4, overflow: 'hidden', background: 'var(--viz-grid)' }} role="img" aria-label={(locale === 'en' ? `Total variance ${num(total, 2)}: unexplained ${num(within, 2)}, explained ${num(between, 2)}` : `Varianza total ${num(total, 2)}: no explicada ${num(within, 2)}, explicada ${num(between, 2)}`)}>
          <div style={bar(within, COL_WITHIN)} />
          <div style={bar(between, COL_BETWEEN)} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', font: '500 0.74rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>
          <span>
            {tr("no explicada", "unexplained")}{num(total > 0 ? (100 * within) / total : 0, 0)} %
          </span>
          <span>
            {tr("explicada", "explained")}{num(100 * eta2, 0)} %
          </span>
        </div>
      </div>
    </Widget>
  );
}
