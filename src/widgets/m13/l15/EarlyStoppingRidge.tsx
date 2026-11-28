import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Contours,
  PointMark,
  InfiniteLine,
  Slider,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  useNarrow,
  num,
  r2,
  type Vec2,
} from '@/widgets/kit';

/*
  Interactivo 2 de m13-l15: parada temprana frente a ridge.
  Pregunta: ¿por qué parar GD en la iteración t se parece tanto a resolver ridge con λ = 1/(ηt), y dónde difieren?
  Modelo explícito: R̂(w) = ½(w − ŵ_MC)ᵀ Σ̂ (w − ŵ_MC) + cte. en R², con Σ̂ de autovalores μ₁ = 1 y μ₂ = 0.02
  (autovectores girados 25°) y ŵ_MC = (1.6, 1.2), la solución de mínimos cuadrados. GD desde 0:
  w_t = Σ (1 − (1 − ημᵢ)ᵗ) ⟨vᵢ, ŵ_MC⟩ vᵢ; ridge: w_λ = Σ μᵢ/(μᵢ + λ) ⟨vᵢ, ŵ_MC⟩ vᵢ. Arriba, los dos filtros como
  funciones de μ; abajo, los dos caminos en el plano de pesos.
*/

const MU: [number, number] = [1, 0.02];
const TH = (25 * Math.PI) / 180;
const V1: Vec2 = [Math.cos(TH), Math.sin(TH)];
const V2v: Vec2 = [-Math.sin(TH), Math.cos(TH)];
const WLS: Vec2 = [1.6, 1.2];
const C = [V1[0] * WLS[0] + V1[1] * WLS[1], V2v[0] * WLS[0] + V2v[1] * WLS[1]];

const C_GD = 'var(--viz-1)';
const C_RIDGE = 'var(--viz-2)';
const C_GF = 'var(--ink-3)';

const gGD = (mu: number, eta: number, t: number) => 1 - (1 - eta * mu) ** t;
const gGF = (mu: number, eta: number, t: number) => 1 - Math.exp(-eta * mu * t);
const gR = (mu: number, lam: number) => mu / (mu + lam);

function point(g1: number, g2: number): Vec2 {
  return [g1 * C[0] * V1[0] + g2 * C[1] * V2v[0], g1 * C[0] * V1[1] + g2 * C[1] * V2v[1]];
}

const loss = (x: number, y: number) => {
  const dx = x - WLS[0];
  const dy = y - WLS[1];
  const a = dx * V1[0] + dy * V1[1];
  const b = dx * V2v[0] + dy * V2v[1];
  return 0.5 * (MU[0] * a * a + MU[1] * b * b);
};

export default function EarlyStoppingRidge({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [logt, setLogt] = useState(1.5);
  const [eta, setEta] = useState(0.5);
  const narrow = useNarrow();
  const t = Math.round(10 ** logt);
  const lam = 1 / (eta * t);

  const filters = useMemo(() => {
    const gd: [number, number][] = [];
    const gf: [number, number][] = [];
    const rd: [number, number][] = [];
    for (let k = 0; k <= 200; k++) {
      const mu = 10 ** (-3 + (3 * k) / 200);
      gd.push([mu, gGD(mu, eta, t)]);
      gf.push([mu, gGF(mu, eta, t)]);
      rd.push([mu, gR(mu, lam)]);
    }
    return { gd, gf, rd };
  }, [eta, t, lam]);

  const paths = useMemo(() => {
    const gd: Vec2[] = [[0, 0]];
    for (let k = 1; k <= 10000; k = k < 20 ? k + 1 : Math.ceil(k * 1.05)) gd.push(point(gGD(MU[0], eta, k), gGD(MU[1], eta, k)));
    const rd: Vec2[] = [];
    for (let s = 4; s >= -5; s -= 0.02) {
      const l = 10 ** s;
      rd.push(point(gR(MU[0], l), gR(MU[1], l)));
    }
    return { gd: gd.map((p) => [r2(p[0]), r2(p[1])] as Vec2), rd: rd.map((p) => [r2(p[0]), r2(p[1])] as Vec2) };
  }, [eta]);

  const wt = point(gGD(MU[0], eta, t), gGD(MU[1], eta, t));
  const wl = point(gR(MU[0], lam), gR(MU[1], lam));
  const gap = Math.hypot(wt[0] - wl[0], wt[1] - wl[1]);
  let maxRatio = 0;
  for (const [mu, g] of filters.gd) maxRatio = Math.max(maxRatio, g / gR(mu, lam));
  const overshoot = eta * MU[0] > 1;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setLogt(1.5);
        setEta(0.5);
      }}
      hint={tr("Mueve $t$ y compara los dos puntos y las dos curvas de filtro. Después sube $\\eta$ por encima de 1.", "Move $t$ and compare both points and the two filter curves. Then increase $\\eta$ above 1.")}
      controls={
        <>
          <Slider label={tr("Iteraciones $t$ (escala log.)", "Iterations $t$ (log scale)")} value={logt} min={0} max={4} step={0.02} onChange={setLogt} format={() => String(t)} />
          <Slider label={tr("Paso $\\eta$ (con $\\mu_1 = 1$)", "Step $\\eta$ (with $\\mu_1 = 1$)")} value={eta} min={0.05} max={1.95} step={0.05} onChange={setEta} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda = 1/(\eta t)$" value={lam < 0.01 ? lam.toExponential(2).replace('-', '−') : num(lam, 3)} />
          <Readout label={tr("Filtro en $\\mu_1 = 1$: GD / ridge", "Filter at $\\mu_1 = 1$: GD / ridge")} value={`${num(gGD(MU[0], eta, t), 3)} / ${num(gR(MU[0], lam), 3)}`} />
          <Readout label={tr("Filtro en $\\mu_2 = 0.02$: GD / ridge", "Filter at $\\mu_2 = 0.02$: GD / ridge")} value={`${num(gGD(MU[1], eta, t), 3)} / ${num(gR(MU[1], lam), 3)}`} />
          <Readout label={tr("$\\|\\vb{w}_t - \\vb{w}_\\lambda\\|$ (con $\\|\\hat{\\vb{w}}_{\\mathrm{MC}}\\| = 2$)", "$\\|\\vb{w}_t - \\vb{w}_\\lambda\\|$ (with $\\|\\hat{\\vb{w}}_{\\mathrm{MC}}\\| = 2$)")} value={num(gap, 3)} emphasis />
          <Readout label={tr("$\\max_\\mu$ filtro GD / filtro ridge", "$\\max_\\mu$ GD filter / ridge filter")} value={num(maxRatio, 3)} />
          {overshoot && (
            <Callout tone="warn">
              <RichText text={tr("Con $\\eta\\mu_1 > 1$ el factor $1 - \\eta\\mu_1$ es negativo: en esa dirección GD oscila alrededor de la solución y su filtro pasa de 1. Ridge nunca lo hace.", "With $\\eta\\mu_1 > 1$ the factor $1 - \\eta\\mu_1$ is negative: in that direction GD oscillates around the solution and its filter exceeds 1. Ridge never does.")} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 260}
            hover={false}
            endDots={false}
            series={[
              { name: `GD: $1 - (1 - \\eta\\mu)^{t}$`, points: filters.gd, color: C_GD },
              { name: `ridge: $\\mu/(\\mu + \\lambda)$`, points: filters.rd, color: C_RIDGE },
              { name: `flujo: $1 - e^{-\\eta\\mu t}$`, points: filters.gf, color: C_GF, dashed: true },
            ]}
            x={{ label: tr("autovalor μ de Σ̂", "eigenvalue μ of Σ̂"), log: true, domain: [1e-3, 1] }}
            y={{ label: tr("filtro", "filter"), domain: [0, eta * MU[0] > 1 ? 1.6 : 1.05] }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-0.4, 2.2]} y={[-0.4, 1.8]} ariaLabel={tr("Caminos de GD y de ridge en el plano de pesos", "GD and ridge paths in the weight plane")}>
            <Contours f={loss} levels={[0.002, 0.008, 0.02, 0.05, 0.12, 0.3, 0.6]} color="var(--ink-3)" width={0.8} />
            <InfiniteLine point={WLS} direction={V2v} color="var(--ink-3)" width={0.8} dashed opacity={0.5} />
            <Curve points={paths.rd} color={C_RIDGE} width={2.25} />
            <Curve points={paths.gd} color={C_GD} width={2} dashed />
            <PointMark at={WLS} color="var(--ink-2)" r={4} label="\hat{\vb{w}}_{\mathrm{MC}}" labelOffset={[8, -22]} />
            <PointMark at={[r2(wl[0]), r2(wl[1])]} color={C_RIDGE} r={6} hollow />
            <PointMark at={[r2(wt[0]), r2(wt[1])]} color={C_GD} r={4.5} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr("camino de GD y $\\vb{w}_t$", "GD path and $\\vb{w}_t$"), color: C_GD, kind: 'dash' },
            { label: tr("camino de ridge y $\\vb{w}_{\\lambda}$, $\\lambda = 1/(\\eta t)$", "ridge path and $\\vb{w}_{\\lambda}$, $\\lambda = 1/(\\eta t)$"), color: C_RIDGE, kind: 'line' },
            { label: tr("curvas de nivel de $\\hat{R}$", "level curves of $\\hat{R}$"), color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
