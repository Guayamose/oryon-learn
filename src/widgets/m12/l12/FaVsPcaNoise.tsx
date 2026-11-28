import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, rng } from '@/widgets/kit';
import { ChartFrame, pathOf, useChart } from './chart';
import { eigSym, emFactorAnalysis, fx, num, panelTitle, r2, sampleCov, useNarrow, type Mat } from './lib';

/*
  Interactivo 2 de m12-l12: una variable ruidosa engaña a PCA.
  Modelo explícito (se describe en el texto): p = 5 variables, un factor, x_j = w_j z + sqrt(ψ_j) e_j,
  w = (0.9, 0.8, 0.7, 0.6, 0.35), ψ_j = 1 - w_j² para j = 1..4 y ψ_5 deslizable (la quinta variable es la ruidosa).
  Muestra de n = 500 con rng(21): las normales z_i, e_ij son siempre las mismas; al mover ψ_5 solo se reescala el ruido de X5.
  PCA: λ1^{1/2} v1 de la covarianza (o de la matriz de correlaciones). Análisis factorial: EM de un factor sobre la covarianza
  muestral (arranque con la solución de PPCA). En «correlación» ambos se expresan en variables estandarizadas con la desviación muestral.
*/

const P = 5;
const N = 500;
const W_TRUE = [0.9, 0.8, 0.7, 0.6, 0.35];
const PSI_FIXED = W_TRUE.map((w) => 1 - w * w);
const gen = rng(21);
const ZS = Array.from({ length: N }, () => gen.normal());
const ES = Array.from({ length: N }, () => Array.from({ length: P }, () => gen.normal()));

interface Fit {
  pca: number[];
  fa: number[];
  truth: number[];
  psiFa: number[];
}

function fit(psi5: number, standardize: boolean): Fit {
  const psi = [...PSI_FIXED.slice(0, 4), psi5];
  const data: number[][] = ZS.map((z, i) => W_TRUE.map((w, j) => w * z + Math.sqrt(psi[j]) * ES[i][j]));
  const { S } = sampleCov(data);
  const sd = S.map((r, j) => Math.sqrt(r[j]));
  const sdTrue = W_TRUE.map((w, j) => Math.sqrt(w * w + psi[j]));
  const base: Mat = standardize ? S.map((r, i) => r.map((v, j) => v / (sd[i] * sd[j]))) : S;
  const E = eigSym(base);
  const lam = E.values;
  const v1 = E.vectors[0];
  const tail = (lam[1] + lam[2] + lam[3] + lam[4]) / 4;
  const W0 = v1.map((v) => [v * Math.sqrt(Math.max(lam[0] - tail, 1e-6))]);
  const em = emFactorAnalysis(base, 1, W0, new Array(P).fill(Math.max(tail, 1e-3)), 200);
  const orient = (v: number[]) => (v.reduce((a, b) => a + b, 0) < 0 ? v.map((x) => -x) : v);
  return {
    pca: orient(v1.map((v) => v * Math.sqrt(lam[0]))),
    fa: orient(em.W.map((r) => r[0])),
    truth: standardize ? W_TRUE.map((w, j) => w / sdTrue[j]) : W_TRUE,
    psiFa: em.psi,
  };
}

const cosine = (a: number[], b: number[]) => {
  const d = a.reduce((s, v, i) => s + v * b[i], 0);
  return d / (Math.hypot(...a) * Math.hypot(...b));
};

const GRID = Array.from({ length: 33 }, (_, i) => (i === 0 ? 0.02 : (8 * i) / 32));

export default function FaVsPcaNoise({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [psi5, setPsi5] = useState(3);
  const [mode, setMode] = useState<'cov' | 'corr'>('cov');
  const narrow = useNarrow();

  const curves = useMemo(() => {
    const out = { cov: [] as Fit[], corr: [] as Fit[] };
    for (const g of GRID) {
      out.cov.push(fit(g, false));
      out.corr.push(fit(g, true));
    }
    return out;
  }, []);
  const cur = useMemo(() => fit(psi5, mode === 'corr'), [psi5, mode]);
  const std = mode === 'corr';
  const sets = std ? curves.corr : curves.cov;
  const cosPca = sets.map((f, i) => [GRID[i], cosine(f.pca, f.truth)] as [number, number]);
  const cosFa = sets.map((f, i) => [GRID[i], cosine(f.fa, f.truth)] as [number, number]);

  // gráfico de barras agrupadas
  const H1 = 280;
  const c1 = useChart([0.5, 5.5], std ? [0, 1.05] : [0, 3], H1, { l: 38, r: 8, t: 10, b: 34 });
  const bw = Math.max(6, Math.min(16, (c1.W - 50) / 5 / 4));
  const series: { vals: number[]; color: string; dx: number }[] = [
    { vals: cur.truth, color: 'var(--ink-2)', dx: -bw },
    { vals: cur.pca, color: 'var(--viz-2)', dx: 0 },
    { vals: cur.fa, color: 'var(--viz-1)', dx: bw },
  ];
  const c2 = useChart([0, 8], [0, 1.02], 250, { l: 38, r: 10, t: 10, b: 34 });

  const wPca = cur.pca[4];
  const wFa = cur.fa[4];
  const cp = cosine(cur.pca, cur.truth);
  const cf = cosine(cur.fa, cur.truth);

  return (
    <Widget locale={locale}
      onReset={() => {
        setPsi5(3);
        setMode('cov');
      }}
      hint={en ? "Variable five depends only weakly on the factor ($w_5 = 0.35$), but its own noise increases. Raise $\\psi_5$. PCA follows variance and promotes it to the first component. Factor analysis separates common from unique variation." : "La quinta variable casi no depende del factor ($w_5 = 0.35$), pero su ruido propio crece. Sube $\\psi_5$: PCA se la lleva a la primera componente porque sigue la varianza; el análisis factorial separa lo común de lo propio."}
      controls={
        <>
          <Slider label={en ? "Unique variance of variable five $\\psi_5$" : "Varianza propia de la quinta variable $\\psi_5$"} value={psi5} min={0.02} max={8} step={0.02} onChange={setPsi5} format={(v) => num(v, 2)} color="var(--viz-8)" />
          <Segmented<'cov' | 'corr'>
            label={en ? "Variable scale" : "Escala de las variables"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'cov', label: (en ? "Unstandardized" : 'Sin estandarizar') },
              { value: 'corr', label: (en ? "Standardized" : 'Estandarizadas') },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$X_5$ loading in the first principal component" : "Carga de $X_5$ en la 1.ª componente de PCA"} value={fx(wPca, 2)} tex color="var(--viz-2)" />
          <Readout label={en ? "$X_5$ loading in factor analysis" : "Carga de $X_5$ en el análisis factorial"} value={fx(wFa, 2)} tex color="var(--viz-1)" />
          <Readout label={(en ? `True value (${std ? "standardized" : "unstandardized"})` : `Valor verdadero (${std ? 'estandarizado' : 'sin estandarizar'})`)} value={fx(cur.truth[4], 2)} />
          <Readout label={en ? "Cosine with true loadings: PCA" : "Coseno con las cargas verdaderas: PCA"} value={fx(cp, 3)} color="var(--viz-2)" />
          <Readout label={en ? "Cosine with true loadings: factor analysis" : "Coseno con las cargas verdaderas: AF"} value={fx(cf, 3)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Estimated uniqueness $\\hat\\psi_5$" : "Unicidad estimada $\\hat\\psi_5$"} value={fx(cur.psiFa[4], 2)} tex />
          <Callout tone={cp < 0.85 ? 'warn' : 'info'}>
            <RichText
              text={
                cp < 0.85
                  ? (en ? `PCA makes variable five dominate the first component (loading ${num(wPca, 2)} versus true ${num(cur.truth[4], 2)}). Factor analysis estimates ${num(wFa, 2)}, treating its unique variance as noise.` : `PCA ha convertido la quinta variable en la protagonista de la primera componente (carga ${num(wPca, 2)} frente a ${num(cur.truth[4], 2)} verdadero). El análisis factorial la estima en ${num(wFa, 2)}: atribuye su varianza al ruido propio.`)
                  : std && wPca > cur.truth[4] + 0.03
                    ? (en ? `Standardizing gives the noisy variable the same scale as the others, and PCA recovers loadings closer to the truth (cosine ${num(cp, 3)}). PCA still overestimates the loading (${num(wPca, 2)} versus ${num(cur.truth[4], 2)}) because it also fits the diagonal. Factor analysis gives ${num(wFa, 2)}.` : `Estandarizadas, la variable ruidosa pesa como las demás y PCA vuelve a parecerse a la verdad (coseno ${num(cp, 3)}). Pero sigue sobrestimando su carga (${num(wPca, 2)} frente a ${num(cur.truth[4], 2)}), porque intenta explicar también la diagonal; el AF da ${num(wFa, 2)}.`)
                    : (en ? `At $\\psi_5 = ${num(psi5, 2)}$, both solutions are close to the true loadings. Increase $\\psi_5$ and see when PCA diverges.` : `Con $\\psi_5 = ${num(psi5, 2)}$ las dos soluciones siguen cerca de las cargas verdaderas. Sube $\\psi_5$ y observa cuándo se separa PCA.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Loadings of each variable on one factor" : "Cargas de cada variable en un solo factor"} />
          </div>
          <ChartFrame c={c1} xTicks={[1, 2, 3, 4, 5]} yTicks={std ? [0, 0.25, 0.5, 0.75, 1] : [0, 1, 2, 3]} ariaLabel={en ? "True, PCA and factor analysis loadings for each variable" : "Cargas verdaderas, de PCA y del análisis factorial para cada variable"} xLabel={en ? "variable (X1 to X5)" : "variable (X1 a X5)"}>
            {series.map((s) =>
              s.vals.map((v, j) => (
                <rect key={`${s.color}${j}`} x={r2(c1.sx(j + 1) + s.dx - bw / 2)} y={r2(Math.min(c1.sy(v), c1.sy(0)))} width={r2(bw)} height={r2(Math.abs(c1.sy(0) - c1.sy(v)))} fill={s.color} opacity={s.color === 'var(--ink-2)' ? 0.55 : 0.95} />
              )),
            )}
          </ChartFrame>
          <Legend
            items={[
              { label: (en ? "truth ($w_j$)" : 'verdad ($w_j$)'), color: 'var(--ink-2)' },
              { label: 'PCA ($\\sqrt{\\lambda_1}\\,\\mathbf{v}_1$)', color: 'var(--viz-2)' },
              { label: (en ? "factor analysis ($\\hat w_j$)" : 'análisis factorial ($\\hat w_j$)'), color: 'var(--viz-1)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Cosine similarity to true loadings as $\\psi_5$ increases" : "Parecido con las cargas verdaderas al subir $\\psi_5$ (coseno)"} />
          </div>
          <ChartFrame c={c2} xTicks={[0, 2, 4, 6, 8]} yTicks={[0, 0.25, 0.5, 0.75, 1]} ariaLabel={en ? "Cosine similarity of estimated and true loadings versus unique variance of variable five" : "Coseno entre las cargas estimadas y las verdaderas en función de la varianza propia de la quinta variable"} xLabel={en ? "ψ5 (unique variance of X5)" : "ψ5 (varianza propia de X5)"}>
            <path d={pathOf(cosPca, c2.sx, c2.sy)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
            <path d={pathOf(cosFa, c2.sx, c2.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
            <line x1={c2.sx(psi5)} x2={c2.sx(psi5)} y1={c2.sy(0)} y2={c2.sy(1.02)} stroke="var(--viz-8)" strokeWidth={1.4} strokeDasharray="4 3" />
            <circle cx={c2.sx(psi5)} cy={c2.sy(cp)} r={4.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <circle cx={c2.sx(psi5)} cy={c2.sy(cf)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <Legend
            items={[
              { label: 'PCA', color: 'var(--viz-2)' },
              { label: (en ? "factor analysis" : 'análisis factorial'), color: 'var(--viz-1)' },
              { label: (en ? "current $\\psi_5$" : '$\\psi_5$ actual'), color: 'var(--viz-8)' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
