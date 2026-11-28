import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, Polygon, PointMark, Slider, Segmented, Toggle, Button, Readout, Legend, Callout, RichText, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { diabetes, svdJacobi, projections, ridgeFit, logspace, fmtLam, pow10 } from './lib';
import { PlotText, PanelTitle } from './ui';

/*
  Interactivo 3 de m11-l04: camino de ridge y error de validación.
  Pregunta: ¿cómo se mueven los coeficientes al subir λ y qué λ elige la validación cruzada dejando uno fuera?
  Datos: diabetes de scikit-learn (load_diabetes(scaled=False)), estandarizada con media y desviación típica
  poblacionales y con el término independiente sin penalizar, igual que en la celda del laboratorio. Para cada λ de la
  rejilla logspace(−2, 5, 141) se calculan con una sola SVD los coeficientes estandarizados, df(λ), la LOOCV cerrada
  (1/n) Σ (e_i / (1 − h_ii))² con h_ii = 1/n + Σ_j f_j u_ij², su error típico y la GCV. El λ de la regla de una
  desviación típica es el mayor de la rejilla con LOOCV ≤ LOOCV(λ_min) + ET(λ_min).
*/

type Key = 'd40' | 'd442';
const CFG: Record<Key, { label: string; m?: number }> = {
  d40: { label: '40 primeros pacientes', m: 40 },
  d442: { label: 'los 442 pacientes' },
};
const GRID = logspace(-2, 5, 141);
const HL: Record<string, string> = { bmi: 'var(--viz-1)', s5: 'var(--viz-5)', s1: ROLE.e1, s2: ROLE.e2 };

export default function RidgePath({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('d40');
  const [logLam, setLogLam] = useState(0);
  const [showGcv, setShowGcv] = useState(false);
  const narrow = useNarrow();

  const model = useMemo(() => {
    const D = diabetes(CFG[key].m);
    const svd = svdJacobi(D.Z);
    const uy = projections(svd, D.yc);
    const fits = GRID.map((l) => ridgeFit(svd, D.yc, uy, l));
    const iMin = fits.reduce((bi, f, i) => (f.cv < fits[bi].cv ? i : bi), 0);
    const thr = fits[iMin].cv + fits[iMin].se;
    let i1 = iMin;
    fits.forEach((f, i) => {
      if (f.cv <= thr) i1 = Math.max(i1, i);
    });
    const p = D.names.length;
    let cmin = 0;
    let cmax = 0;
    fits.forEach((f) => f.coef.forEach((c) => ((cmin = Math.min(cmin, c)), (cmax = Math.max(cmax, c)))));
    let vmin = Infinity;
    let vmax = 0;
    fits.forEach((f) => ((vmin = Math.min(vmin, f.cv - f.se, f.gcv)), (vmax = Math.max(vmax, f.cv + f.se, f.gcv))));
    return { D, svd, uy, fits, iMin, i1, p, cmin, cmax, vmin, vmax };
  }, [key]);

  const lam = 10 ** logLam;
  const cur = ridgeFit(model.svd, model.D.yc, model.uy, lam);
  const { fits, iMin, i1 } = model;
  const lx = GRID.map((l) => Math.log10(l));
  const names = model.D.names;

  const reset = () => {
    setKey('d40');
    setLogLam(0);
    setShowGcv(false);
  };

  const cPad = 0.08 * (model.cmax - model.cmin);
  const cy: [number, number] = [model.cmin - cPad, model.cmax + cPad];
  const vPad = 0.06 * (model.vmax - model.vmin);
  const vy: [number, number] = [model.vmin - vPad, model.vmax + vPad];
  const xr: [number, number] = [-2, 5];
  const xTicks = [-2, -1, 0, 1, 2, 3, 4, 5];
  const niceStep = (span: number) => {
    const raw = span / 4;
    const m = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map((k) => k * m).find((s) => s >= raw) ?? raw;
  };
  const yTicks = (dom: [number, number]) => {
    const s = niceStep(dom[1] - dom[0]);
    const out: number[] = [];
    for (let t = Math.ceil(dom[0] / s) * s; t <= dom[1]; t += s) out.push(Math.round(t / s) * s);
    return out;
  };
  const margin = { left: 4, right: 10, top: 6, bottom: 4 };
  const hA = narrow ? 210 : 250;
  const hB = narrow ? 170 : 200;
  const xPad = narrow ? 1.6 : 0.85;
  const xd: [number, number] = [xr[0] - xPad, xr[1] + (narrow ? 0.45 : 0.25)];
  const withPad = (dom: [number, number], h: number): [number, number] => [dom[0] - ((dom[1] - dom[0]) * 20) / h, dom[1]];

  const band: Vec2[] = [...fits.map((f, i): Vec2 => [lx[i], f.cv + f.se]), ...fits.map((f, i): Vec2 => [lx[i], f.cv - f.se]).reverse()];
  const signFlips = names.filter((_, j) => Math.sign(fits[0].coef[j]) !== Math.sign(cur.coef[j]) && Math.abs(fits[0].coef[j]) > 0.5);

  const msg = (() => {
    if (signFlips.length)
      return {
        tone: 'info' as const,
        text: en ? `Between $\\lambda = 0.01$ and the current $\\lambda$, the following changed sign: ${signFlips.join(', ')}. Ridge shrinks the norm, not each coefficient separately.` : `Entre $\\lambda = 0.01$ y el $\\lambda$ actual han cambiado de signo: ${signFlips.join(', ')}. Ridge encoge la norma, no cada coeficiente por separado.`,
      };
    return null;
  })();

  const axisX = (dom: [number, number]) =>
    xTicks.map((t) => (
      <g key={t}>
        <Segment from={[t, dom[0]]} to={[t, dom[1]]} color="var(--viz-grid)" width={1} />
        <PlotText at={[t, dom[0]]} offset={[0, 11]} style={{ fontWeight: 400, fontSize: 10, fill: 'var(--viz-text)' }}>
          {pow10(t)}
        </PlotText>
      </g>
    ));
  const axisY = (dom: [number, number]) =>
    yTicks(dom).map((t) => (
      <g key={`y${t}`}>
        <Segment from={[xr[0], t]} to={[xr[1], t]} color="var(--viz-grid)" width={1} />
        <PlotText at={[xr[0], t]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 400, fontSize: 10, fill: 'var(--viz-text)' }}>
          {num(t, Math.abs(t) < 10 && t !== 0 ? 1 : 0)}
        </PlotText>
      </g>
    ));
  const onPick = (pt: Vec2) => setLogLam(Math.max(-2, Math.min(5, Math.round(pt[0] * 20) / 20)));
  const marks = (dom: [number, number]) => (
    <>
      <Segment from={[lx[iMin], dom[0]]} to={[lx[iMin], dom[1]]} color="var(--viz-7)" width={1.75} opacity={0.9} />
      <Segment from={[lx[i1], dom[0]]} to={[lx[i1], dom[1]]} color="var(--viz-7)" width={1.75} dashed opacity={0.9} />
      <Segment from={[logLam, dom[0]]} to={[logLam, dom[1]]} color="var(--ink)" width={2} opacity={0.9} />
    </>
  );

  return (
    <Widget
      onReset={reset}
      hint={en ? "Move the cursor (slider or click either panel). The solid violet line is the LOOCV minimum; the dashed line is the one-standard-error rule." : "Mueve el cursor (deslizador o clic en cualquiera de los dos paneles). La vertical violeta continua es el mínimo de la LOOCV; la discontinua, la regla de una desviación típica."}
      controls={
        <>
          <Segmented value={key} options={(Object.keys(CFG) as Key[]).map((kk) => ({ value: kk, label: en ? (kk === 'd40' ? 'First 40 patients' : 'All 442 patients') : CFG[kk].label }))} onChange={setKey} />
          <Slider label="$\log_{10}\lambda$" value={logLam} min={-2} max={5} step={0.05} onChange={setLogLam} format={(v) => `${num(v, 2)} (λ = ${fmtLam(10 ** v)})`} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setLogLam(lx[iMin])}>{en ? 'Go to minimum' : 'Ir al mínimo'}</Button>
            <Button onClick={() => setLogLam(lx[i1])}>{en ? 'Go to 1 SE rule' : 'Ir a la regla de 1 ET'}</Button>
          </div>
          <Toggle label={en ? "Show GCV" : "Mostrar la GCV"} checked={showGcv} onChange={setShowGcv} />
        </>
      }
      readouts={
        <>
          <Readout label="$\mathrm{df}(\lambda)$" value={`${num(cur.df, 2)} ${en ? 'of' : 'de'} ${model.p}`} emphasis />
          <Readout label={en ? "LOOCV ± SE" : "LOOCV ± ET"} value={`${num(cur.cv, 0)} ± ${num(cur.se, 0)}`} />
          {showGcv && <Readout label="GCV" value={num(cur.gcv, 0)} />}
          <Readout label="$\norm{\hat{\vb{\beta}}_\lambda}$" value={num(cur.norm, 2)} />
          {Object.keys(HL).map((nm) => (
            <Readout key={nm} label={`${en ? 'Coefficient of' : 'Coeficiente de'} ${nm}`} value={num(cur.coef[names.indexOf(nm)], 2)} color={HL[nm]} />
          ))}
          <Readout label="$\lambda_{\min}$ (df)" value={`${fmtLam(GRID[iMin])} (${num(fits[iMin].df, 2)})`} color="var(--viz-7)" />
          <Readout label={en ? "1 SE rule (df)" : "Regla de 1 ET (df)"} value={`${fmtLam(GRID[i1])} (${num(fits[i1].df, 2)})`} color="var(--viz-7)" />
          {msg && (
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          )}
        </>
      }
    >
      <PanelTitle text={en ? "Standardized coefficients versus $\\lambda$" : "Coeficientes estandarizados frente a $\\lambda$"} />
      <Plot x={xd} y={withPad(cy, hA)} equal={false} height={hA} grid={false} axes={false} ticks={false} margin={margin} onClick={onPick} ariaLabel={en ? "Ridge coefficient paths versus log lambda" : "Camino de los coeficientes de ridge frente a log lambda"}>
        {axisX(cy)}
        {axisY(cy)}
        <Segment from={[xr[0], 0]} to={[xr[1], 0]} color="var(--viz-axis)" width={1.25} />
        {marks(cy)}
        {names.map((nm, j) => {
          const col = HL[nm];
          if (col) return null;
          return <Curve key={nm} points={fits.map((f, i): Vec2 => [lx[i], f.coef[j]])} color="var(--ink-3)" width={1.1} opacity={0.75} />;
        })}
        {names.map((nm, j) => {
          const col = HL[nm];
          if (!col) return null;
          return <Curve key={nm} points={fits.map((f, i): Vec2 => [lx[i], f.coef[j]])} color={col} width={2.25} />;
        })}
        {names.map((nm, j) => (
          <PointMark key={`c${nm}`} at={[logLam, cur.coef[j]]} color={HL[nm] ?? 'var(--ink-3)'} r={HL[nm] ? 4.5 : 3} />
        ))}
      </Plot>
      <PanelTitle text={en ? "Leave-one-out mean squared error (closed form) ± one standard error" : "Error cuadrático medio dejando uno fuera (fórmula cerrada) ± un error típico"} />
      <Plot x={xd} y={withPad(vy, hB)} equal={false} height={hB} grid={false} axes={false} ticks={false} margin={margin} onClick={onPick} ariaLabel={en ? "LOOCV curve versus log lambda" : "Curva LOOCV frente a log lambda"}>
        {axisX(vy)}
        {axisY(vy)}
        <Polygon points={band} fill="var(--viz-1)" fillOpacity={0.13} stroke="none" width={0} />
        {marks(vy)}
        <Curve points={fits.map((f, i): Vec2 => [lx[i], f.cv])} color="var(--viz-1)" width={2.25} />
        {showGcv && <Curve points={fits.map((f, i): Vec2 => [lx[i], f.gcv])} color="var(--ink-2)" width={1.5} dashed />}
        <PointMark at={[logLam, cur.cv]} color="var(--ink)" r={4.5} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            ...Object.keys(HL).map((nm) => ({ label: nm, color: HL[nm], kind: 'line' as const })),
            { label: en ? 'other variables' : 'resto de variables', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? 'LOOCV and ±1 SE band' : 'LOOCV y banda de ±1 ET', color: 'var(--viz-1)', kind: 'line' },
            ...(showGcv ? [{ label: 'GCV', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
