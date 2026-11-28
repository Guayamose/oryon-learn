import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, Plot, PointMark, InfiniteLine, Arrow, rng } from '@/widgets/kit';
import { ChartFrame, useChart, pathOf } from './chart';
import { fx, num, panelTitle, r2, useNarrow } from './lib';

/*
  Interactivo 5 de m12-l10: las unidades mandan en PCA.
  Modelo explícito: 80 personas, estatura h = 170 + 8 z1 (cm) y masa m = 68 + 0.85 (h − 170) + 7 z2 (kg), con z1, z2 ~ N(0, 1) de rng(3).
  Correlación poblacional del modelo: 0.85 · 8 / √((0.85 · 8)² + 7²) ≈ 0.70. La nube se centra exactamente.
  Cambiar de kg a g multiplica la segunda coordenada por 10^e. PC1 se calcula en cada caso con la fórmula 2x2:
  θ = ½ atan2(2 c12, c11 − c22) para la covarianza, y 45° para la correlación (matriz [[1, r], [r, 1]] con r > 0).
*/

const N = 80;
const RAW: [number, number][] = (() => {
  const g = rng(3);
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const h = 170 + 8 * g.normal();
    const m = 68 + 0.85 * (h - 170) + 7 * g.normal();
    pts.push([h, m]);
  }
  const mh = pts.reduce((s, p) => s + p[0], 0) / N;
  const mm = pts.reduce((s, p) => s + p[1], 0) / N;
  return pts.map((p) => [p[0] - mh, p[1] - mm] as [number, number]);
})();
const VH = RAW.reduce((s, p) => s + p[0] * p[0], 0) / N;
const VM = RAW.reduce((s, p) => s + p[1] * p[1], 0) / N;
const CHM = RAW.reduce((s, p) => s + p[0] * p[1], 0) / N;
const RHO = CHM / Math.sqrt(VH * VM);

function pc1(c11: number, c22: number, c12: number) {
  const th = 0.5 * Math.atan2(2 * c12, c11 - c22);
  const tr = c11 + c22;
  const d = Math.sqrt(((c11 - c22) / 2) ** 2 + c12 * c12);
  return { th, l1: tr / 2 + d, l2: tr / 2 - d };
}

const unitName = (e: number) => {
  if (Math.abs(e + 3) < 0.15) return 'toneladas';
  if (Math.abs(e) < 0.05) return 'kilogramos';
  if (Math.abs(e - 3) < 0.15) return 'gramos';
  return `kg × ${num(10 ** e, e < 0 ? 3 : 1)}`;
};

type Mode = 'cov' | 'corr';

export default function UnitsFlipPc1({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [e, setE] = useState(0);
  const [mode, setMode] = useState<Mode>('cov');
  const narrow = useNarrow();
  const s = 10 ** e;

  const R = useMemo(() => {
    const cov = mode === 'cov';
    const sh = cov ? 1 : 1 / Math.sqrt(VH);
    const sm = cov ? s : 1 / Math.sqrt(VM);
    const pts = RAW.map((p) => [p[0] * sh, p[1] * sm] as [number, number]);
    const c11 = VH * sh * sh;
    const c22 = VM * sm * sm;
    const c12 = CHM * sh * sm;
    const { th, l1, l2 } = pc1(c11, c22, c12);
    const L = Math.max(...pts.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])))) * 1.15;
    return { pts, th, l1, l2, L, sh, sm };
  }, [e, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const deg = ((R.th * 180) / Math.PI + 180) % 180;
  const u: [number, number] = [Math.cos(R.th), Math.sin(R.th)];
  const curveCov = useMemo(
    () =>
      Array.from({ length: 121 }, (_, i) => {
        const ee = -3 + i * 0.05;
        const { th } = pc1(VH, VM * 100 ** ee, CHM * 10 ** ee);
        return [ee, (((th * 180) / Math.PI) + 180) % 180] as [number, number];
      }),
    [],
  );
  const c1 = useChart([-3, 3], [0, 90], narrow ? 180 : 200, { l: 40, r: 10, t: 10, b: 30 });
  const asp = 0.7;
  const armLen = Math.min(2 * Math.sqrt(R.l1), 0.85 * Math.min(R.L / Math.max(Math.abs(u[0]), 1e-9), (R.L * asp) / Math.max(Math.abs(u[1]), 1e-9)));
  const heightOnly = Math.abs(deg) < 5;
  const massOnly = Math.abs(deg - 90) < 5;

  return (
    <Widget
      onReset={() => {
        setE(0);
        setMode('cov');
      }}
      hint={en ? "Change the mass unit from tonnes to grams with covariance and watch where the first component points. Then switch to correlation." : "Mueve la unidad de la masa de toneladas a gramos con la covarianza y mira hacia dónde apunta la primera componente. Después pasa a la correlación."}
      controls={
        <>
          <Segmented<Mode>
            label={en ? "Matrix diagonalized by PCA" : "Matriz que diagonaliza PCA"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'cov', label: (en ? 'Covariance' : 'Covarianza') },
              { value: 'corr', label: (en ? 'Correlation' : 'Correlación') },
            ]}
          />
          <Slider label={en ? "Mass unit: $\\log_{10}$ of factor on kg" : "Unidad de la masa: $\\log_{10}$ del factor sobre los kg"} value={e} min={-3} max={3} step={0.05} onChange={setE} format={(v) => num(v, 2)} color="var(--viz-3)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mass measured in" : "Masa medida en"} value={mode === 'cov' ? (en ? unitName(e).replace('toneladas', 'tonnes').replace('kilogramos', 'kilograms').replace('gramos', 'grams') : unitName(e)) : (en ? 'irrelevant: standardized' : 'da igual: se estandariza')} />
          <Readout label={en ? "Angle of first component to height axis" : "Ángulo de la 1.ª componente con el eje de la estatura"} value={`${num(deg, 1)}°`} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Weight of mass in first component $|v_{1,2}|$" : "Peso de la masa en la 1.ª componente $|v_{1,2}|$"} value={num(Math.abs(u[1]), 3)} />
          <Readout label={en ? "Variance explained by first component" : "Varianza explicada por la 1.ª"} value={`${num((R.l1 / (R.l1 + R.l2)) * 100, 1)} %`} />
          <Readout label={en ? "Correlation of both variables" : "Correlación de las dos variables"} value={fx(RHO, 3)} />
          <Callout tone={mode === 'cov' && (heightOnly || massOnly) ? 'warn' : 'info'}>
            <RichText
              text={
                mode === 'corr'
                  ? (en ? 'With correlation, every variable has variance 1 regardless of units: the first component is always the bisector and depends only on $\\rho$.' : 'Con la correlación, cada variable tiene varianza 1 sea cual sea su unidad: la primera componente es siempre la bisectriz y solo depende de $\\rho$.')
                  : heightOnly
                    ? (en ? 'With mass in tonnes its variance is tiny: the first component is nearly the height axis. PCA merely reports which variable has larger numbers.' : 'Con la masa en toneladas su varianza es minúscula: la primera componente es casi el eje de la estatura. PCA se limita a decir cuál es la variable de números más grandes.')
                    : massOnly
                      ? (en ? 'With mass in grams its variance dominates: the first component is nearly the mass axis, regardless of the relation between variables.' : 'Con la masa en gramos su varianza domina: la primera componente es casi el eje de la masa, explique lo que explique la relación entre las variables.')
                      : (en ? 'With these units the first component combines both variables, but that combination depends on the chosen units rather than a property of the data.' : 'Con estas unidades la primera componente mezcla las dos variables; pero esa mezcla no es una propiedad de los datos, sino de las unidades elegidas.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={mode === 'cov' ? (en ? 'Centered data in chosen units (same scale on both axes)' : 'Datos centrados en las unidades elegidas (misma escala en los dos ejes)') : (en ? 'Standardized data (same scale on both axes)' : 'Datos estandarizados (misma escala en los dos ejes)')} />
          </div>
          <Plot x={[-R.L, R.L]} y={[-R.L * asp, R.L * asp]} grid axes ticks={false} margin={{ top: 4, bottom: 4, left: 4, right: 4 }} ariaLabel={en ? "Height and mass cloud with first principal component" : "Nube de estatura y masa con la primera componente principal"}>
            {R.pts.map((p, i) => (
              <PointMark key={i} at={[r2(p[0]), r2(p[1])]} color="var(--viz-1)" r={3} />
            ))}
            <InfiniteLine point={[0, 0]} direction={u} color="var(--viz-2)" width={2.4} />
            <Arrow to={[r2(u[0] * armLen), r2(u[1] * armLen)]} color="var(--viz-2)" width={3} />
          </Plot>
          <Legend
            items={[
              { label: (en ? 'person' : 'persona'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? '1st component' : '1.ª componente'), color: 'var(--viz-2)' },
            ]}
          />
          <div style={{ ...panelTitle, fontWeight: 400 }}>
            <RichText text={en ? "Horizontal axis: height. Vertical axis: mass." : "Eje horizontal: estatura. Eje vertical: masa."} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "First component angle versus mass unit" : "Ángulo de la 1.ª componente frente a la unidad de la masa"} />
          </div>
          <ChartFrame c={c1} xLabel={en ? "log₁₀ of mass factor" : "log₁₀ del factor de la masa"} yLabel={en ? "degrees" : "grados"} xTicks={[-3, -2, -1, 0, 1, 2, 3]} yTicks={[0, 30, 45, 60, 90]} ariaLabel={en ? "First component angle versus mass unit, using covariance and correlation" : "Ángulo de la primera componente frente a la unidad de la masa, con covarianza y con correlación"}>
            <path d={pathOf(curveCov, c1.sx, c1.sy)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
            <line x1={c1.sx(-3)} x2={c1.sx(3)} y1={c1.sy(45)} y2={c1.sy(45)} stroke="var(--viz-3)" strokeWidth={2.2} strokeDasharray="6 4" />
            <line x1={c1.sx(e)} x2={c1.sx(e)} y1={c1.sy(0)} y2={c1.sy(90)} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="3 4" />
            <circle cx={c1.sx(e)} cy={c1.sy(mode === 'cov' ? deg : 45)} r={5.5} fill={mode === 'cov' ? 'var(--viz-2)' : 'var(--viz-3)'} stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <Legend
            items={[
              { label: (en ? 'covariance' : 'covarianza'), color: 'var(--viz-2)' },
              { label: (en ? 'correlation' : 'correlación'), color: 'var(--viz-3)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
