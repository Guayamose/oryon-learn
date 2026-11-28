import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Slider, Segmented, Button, Readout, Legend, Callout, RichText, LineChart, usePlot, useNarrow, rng, r2, num, pct } from '@/widgets/kit';
import { pivotedCholesky, median, pow10, sampleWithoutReplacement, type PivotRule, useMounted } from './lib';

/*
  Interactivo 1 de m09-l26: pivotes voraces, uniformes y aleatorios.
  Pregunta: ¿dónde gasta cada regla de pivoteo su presupuesto de k columnas de una matriz kernel?
  Nube 2D (modelo explícito, semilla fija): un cúmulo grande (260 puntos), uno mediano (110), uno pequeño y
  compacto (12) y 10 puntos atípicos lejanos. Núcleo gaussiano con anchura h = 0.8, así que diag(A) = 1 y
  tr(A) = N. Para cada regla se ejecutan k pasos de Cholesky pivotado parcial (Nyström por columnas) y se
  colorea cada punto con su diagonal residual (la varianza que la aproximación aún no explica). A la derecha,
  la mediana de 15 semillas del error relativo en traza frente a k, calculada aquí mismo.
*/

const H = 0.8;
const KMAX = 60;
const SEEDS = 15;
const C_RULE: Record<PivotRule, string> = { greedy: 'var(--viz-8)', uniform: 'var(--viz-2)', rp: 'var(--viz-1)' };
const NAME: Record<PivotRule, string> = { greedy: 'voraz', uniform: 'uniforme', rp: 'RPCholesky' };

function cloud() {
  const r = rng(3);
  const pts: [number, number][] = [];
  const grp: number[] = [];
  const add = (cx: number, cy: number, s: number, n: number, g: number) => {
    for (let i = 0; i < n; i++) {
      pts.push([cx + s * r.normal(), cy + s * r.normal()]);
      grp.push(g);
    }
  };
  add(-2.0, 0.3, 0.75, 260, 0);
  add(2.2, 1.6, 0.45, 110, 1);
  add(2.4, -2.1, 0.18, 12, 2);
  for (let i = 0; i < 10; i++) {
    const a = 2 * Math.PI * r.uniform();
    const rad = 4.6 + r.uniform();
    pts.push([rad * Math.cos(a), 0.75 * rad * Math.sin(a)]);
    grp.push(3);
  }
  return { pts, grp };
}

function Points({ pts, d, piv, color }: { pts: [number, number][]; d: Float64Array; piv: number[]; color: string }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => (
        <circle key={i} cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={2.6} fill="var(--viz-3)" fillOpacity={r2(0.08 + 0.85 * d[i])} stroke="var(--ink-3)" strokeOpacity={0.35} strokeWidth={0.6} />
      ))}
      {piv.map((s, k) => (
        <circle key={`p${k}`} cx={r2(sx(pts[s][0]))} cy={r2(sy(pts[s][1]))} r={5.2} fill={color} stroke="var(--viz-surface)" strokeWidth={1.5} />
      ))}
    </g>
  );
}

function RPCholeskyPivotsInner({ locale }: { locale: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [rule, setRule] = useState<PivotRule>('greedy');
  const [k, setK] = useState(20);
  const [seed, setSeed] = useState(1);
  const narrow = useNarrow();

  const data = useMemo(() => {
    const { pts, grp } = cloud();
    const N = pts.length;
    const diag = new Float64Array(N).fill(1);
    const col = (j: number) => {
      const c = new Float64Array(N);
      const [xj, yj] = pts[j];
      for (let i = 0; i < N; i++) c[i] = Math.exp(-((pts[i][0] - xj) ** 2 + (pts[i][1] - yj) ** 2) / (2 * H * H));
      return c;
    };
    // barajado fijo para deshacer los empates del pivoteo voraz (como hacen Chen y coautores)
    const order = sampleWithoutReplacement(N, N, rng(99));
    const curves: Record<PivotRule, [number, number][]> = { greedy: [], uniform: [], rp: [] };
    for (const ru of ['greedy', 'uniform', 'rp'] as PivotRule[]) {
      const runs = Array.from({ length: ru === 'greedy' ? 1 : SEEDS }, (_, s) => pivotedCholesky(N, diag, col, KMAX, ru, rng(1000 + s), order).trace);
      for (let i = 1; i <= KMAX; i++) curves[ru].push([i, median(runs.map((t) => t[i] / N))]);
    }
    return { pts, grp, N, diag, col, order, curves };
  }, []);

  const run = useMemo(() => pivotedCholesky(data.N, data.diag, data.col, k, rule, rng(seed), data.order), [data, k, rule, seed]);
  const err = run.trace[k] / data.N;
  const nOut = run.piv.filter((s) => data.grp[s] === 3).length;
  const nSmall = run.piv.filter((s) => data.grp[s] === 2).length;
  const med = (ru: PivotRule) => data.curves[ru][k - 1][1];

  const status =
    rule === 'greedy' && nOut >= 4
      ? { tone: 'warn' as const, text: t(`El voraz ha gastado ${nOut} de sus ${k} pivotes en los atípicos: cada uno solo explica su propio punto.`, `Greedy spent ${nOut} of its ${k} pivots on outliers: each explains only its own point.`) }
      : rule === 'uniform' && nSmall === 0
        ? { tone: 'warn' as const, text: t("El muestreo uniforme no ha elegido ningún punto del cúmulo pequeño: su varianza sigue entera (puntos de color intenso).", "Uniform sampling has selected no point from the small cluster: its variance remains unexplained (bright points).") }
        : rule === 'rp'
          ? { tone: 'good' as const, text: t("RPCholesky elige en proporción a la diagonal residual: los pivotes van a donde queda varianza.", "RPCholesky samples proportional to the residual diagonal: pivots go where variance remains.") }
          : null;

  return (
    <Widget locale={locale}
      onReset={() => {
        setRule('greedy');
        setK(20);
        setSeed(1);
      }}
      hint={t("Cambia la regla y el número de pivotes $k$. Cuanto más intenso el color de un punto, más varianza le queda sin explicar.", "Change the rule and number of pivots $k$. Brighter points have more unexplained variance.")}
      controls={
        <>
          <Segmented
            label={t("Regla de pivoteo", "Pivot rule")}
            value={rule}
            options={(['greedy', 'uniform', 'rp'] as PivotRule[]).map((v) => ({ value: v, label: locale === 'en' ? ({greedy:'greedy', uniform:'uniform', rp:'RPCholesky'} as const)[v] : NAME[v] }))}
            onChange={setRule}
          />
          <Slider label={t("Pivotes $k$", "Pivots $k$")} value={k} min={1} max={KMAX} step={1} onChange={setK} format={(v) => String(v)} color={C_RULE[rule]} />
          <Button onClick={() => setSeed((s) => s + 1)} disabled={rule === 'greedy'} title={t("El voraz es determinista", "Greedy is deterministic")}>
            Otra semilla
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={t("Error en traza, esta ejecución", "Trace error, this run")} value={pct(err, 1)} emphasis color={C_RULE[rule]} />
          {(['greedy', 'uniform', 'rp'] as PivotRule[]).map((ru) => (
            <Readout key={ru} label={ru === 'greedy' ? t("Voraz (determinista)", "Greedy (deterministic)") : t(`Mediana de ${SEEDS} semillas, ${NAME[ru]}`, `Median of ${SEEDS} seeds, ${ru === 'uniform' ? 'uniform' : 'RPCholesky'}`)} value={pct(med(ru), 1)} color={C_RULE[ru]} />
          ))}
          <Readout label={t("Entradas evaluadas, $(k + 1)N$", "Entries evaluated, $(k + 1)N$")} value={`${(k + 1) * data.N} ${t('de', 'of')} ${data.N * data.N}`} />
          <Readout label={t("Pivotes en los 10 atípicos", "Pivots among 10 outliers")} value={String(nOut)} />
          <Readout label={t("Pivotes en el cúmulo pequeño", "Pivots in small cluster")} value={String(nSmall)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-6, 6]} y={[-4.6, 4.6]} ticks={false} grid={false} axes={false} height={narrow ? 280 : 330} ariaLabel={t("Nube de puntos coloreada por la diagonal residual, con los pivotes elegidos", "Point cloud colored by residual diagonal, with selected pivots")}>
            <Points pts={data.pts} d={run.d} piv={run.piv} color={C_RULE[rule]} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 280}
            marker={k}
            series={(['greedy', 'uniform', 'rp'] as PivotRule[]).map((ru) => ({ name: locale === 'en' ? ({greedy:'greedy', uniform:'uniform', rp:'RPCholesky'} as const)[ru] : NAME[ru], points: data.curves[ru], color: C_RULE[ru], dashed: ru === 'uniform' }))}
            x={{ label: t("pivotes k", "pivots k"), domain: [1, KMAX] }}
            y={{ label: t("tr(A − Â) / tr(A), mediana", "tr(A − Â) / tr(A), median"), log: true, format: pow10, domain: [1e-3, 1] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: t("punto, más intenso cuanto mayor su diagonal residual", "point, brighter for larger residual diagonal"), color: 'var(--viz-3)', kind: 'dot' },
            { label: t(`pivote elegido (${NAME[rule]})`, `selected pivot (${({greedy:'greedy', uniform:'uniform', rp:'RPCholesky'} as const)[rule]})`), color: C_RULE[rule], kind: 'dot' },
          ]}
        />
      </div>
      <p style={{ margin: '0.3rem 0 0', font: '400 0.78rem var(--font-sans)', color: 'var(--ink-3)' }}>
        <RichText text={t(`$N = ${data.N}$ puntos, núcleo gaussiano con $h = ${num(H, 1)}$: $\\operatorname{diag}(\\mat{A}) = 1$ y $\\tr(\\mat{A}) = N$.`, `$N = ${data.N}$ points, Gaussian kernel with $h = ${num(H, 1)}$: $\\operatorname{diag}(\\mat{A}) = 1$ and $\\tr(\\mat{A}) = N$.`)} />
      </p>
    </Widget>
  );
}

export default function RPCholeskyPivots({ locale = 'es' }: { locale?: Locale }) {
  const mounted = useMounted();
  return mounted ? <RPCholeskyPivotsInner locale={locale} /> : <div style={{ minHeight: 620 }} aria-busy="true" />;
}
