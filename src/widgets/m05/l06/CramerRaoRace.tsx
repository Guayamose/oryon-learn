import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, linearTicks, rng, f2, FAMILIES, pow10Label, medianSorted, trimmedSorted, meanOf, logisticMle, type FamKey, type Tick, type Scale } from './lib';

/*
  Interactivo 4 de m05-l06: la carrera hacia la cota de Cramér-Rao.
  Pregunta: ¿qué estimador de localización insesgado alcanza la cota 1/(n·I) y cuánto pierde cada uno de los demás según la familia?
  Familias de localización con escala 1: normal (I = 1), Laplace (I = 1) y logística (I = 1/3).
  Estimadores: media, mediana, media recortada al 20 % y EMV (normal: la media; Laplace: la mediana; logística: Newton).
  Mismas muestras para todos (números aleatorios comunes), R = 2000 réplicas por n.
  Izquierda: varianza simulada frente a n en escala log-log junto a la cota. Derecha: eficiencia = cota / varianza, con su límite asintótico.
*/

const NS = [5, 10, 20, 40, 80, 160, 320];
const R = 2000;

type Est = 'mean' | 'median' | 'trim' | 'mle';
const EST_KEYS: Est[] = ['mean', 'median', 'trim', 'mle'];
const EST_LABEL: Record<Est, string> = { mean: 'media', median: 'mediana', trim: 'recortada 20 %', mle: 'EMV' };
const EST_OF: Record<Est, string> = { mean: 'de la media', median: 'de la mediana', trim: 'de la media recortada 20 %', mle: 'del EMV' };
const EST_COLOR: Record<Est, string> = { mean: 'var(--viz-2)', median: 'var(--viz-3)', trim: 'var(--viz-7)', mle: 'var(--viz-1)' };

function simulate(fam: FamKey, seed: number): Record<Est, number[]> {
  const F = FAMILIES[fam];
  const out: Record<Est, number[]> = { mean: [], median: [], trim: [], mle: [] };
  NS.forEach((n, ni) => {
    const g = rng(seed * 9973 + ni * 131 + (fam === 'normal' ? 1 : fam === 'laplace' ? 2 : 3));
    const sums = { mean: 0, median: 0, trim: 0, mle: 0 };
    const x = new Float64Array(n);
    for (let r = 0; r < R; r++) {
      for (let i = 0; i < n; i++) x[i] = F.draw(g);
      const m = meanOf(x);
      const sorted = Float64Array.from(x).sort();
      const med = medianSorted(sorted);
      const tr = trimmedSorted(sorted, 0.2);
      const mle = fam === 'normal' ? m : fam === 'laplace' ? med : logisticMle(x, med);
      sums.mean += m * m;
      sums.median += med * med;
      sums.trim += tr * tr;
      sums.mle += mle * mle;
    }
    for (const k of EST_KEYS) out[k].push(sums[k] / R);
  });
  return out;
}

export default function CramerRaoRace({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const namesEn: Record<Est, string> = { mean: 'of mean', median: 'of median', trim: 'of 20 % trimmed mean', mle: 'of MLE' };
  const narrow = useNarrow();
  const [fam, setFam] = useState<FamKey>('laplace');
  const [ni, setNi] = useState(3);
  const [seed, setSeed] = useState(1);
  const [refL, wL] = useWidth<HTMLDivElement>(420, 270);
  const [refR, wR] = useWidth<HTMLDivElement>(340, 250);

  const F = FAMILIES[fam];
  const vars = useMemo(() => simulate(fam, seed), [fam, seed]);
  const crlb = NS.map((n) => 1 / (n * F.info));
  const eff: Record<Est, number[]> = { mean: [], median: [], trim: [], mle: [] };
  for (const k of EST_KEYS) eff[k] = vars[k].map((v, i) => crlb[i] / v);
  const ee = Math.sqrt(2 / (R - 1)); // error Monte Carlo relativo de una varianza (aprox. normal)

  const lx = NS.map((n) => Math.log10(n));
  const logs = (a: number[]) => a.map((v) => Math.log10(v));

  /* ---------- panel izquierdo: varianza ---------- */
  const hP = narrow ? 290 : 330;
  const mL = { l: 46, r: 12, t: 14, b: 38 };
  let vlo = Infinity;
  let vhi = -Infinity;
  for (const k of EST_KEYS) for (const v of logs(vars[k])) {
    vlo = Math.min(vlo, v);
    vhi = Math.max(vhi, v);
  }
  for (const v of logs(crlb)) {
    vlo = Math.min(vlo, v);
    vhi = Math.max(vhi, v);
  }
  const padV = 0.1;
  const sxL: Scale = scaleOf(lx[0] - 0.05, lx[lx.length - 1] + 0.05, mL.l, wL - mL.r);
  const syL: Scale = scaleOf(vlo - padV, vhi + padV, hP - mL.b, mL.t);
  const nTicks: Tick[] = NS.map((n) => ({ v: Math.log10(n), label: String(n) }));
  const yTicksL: Tick[] = [];
  for (let k = Math.ceil(vlo - padV - 1e-9); k <= Math.floor(vhi + padV + 1e-9); k++) yTicksL.push({ v: k, label: pow10Label(k) });
  for (let k = Math.floor(vlo - padV); k <= Math.ceil(vhi + padV); k++)
    for (const m of [2, 3, 5]) {
      const v = k + Math.log10(m);
      if (v > vlo - padV && v < vhi + padV) yTicksL.push({ v, minor: true });
    }

  /* ---------- panel derecho: eficiencia ---------- */
  const mR = { l: 40, r: 12, t: 14, b: 38 };
  const sxR: Scale = scaleOf(lx[0] - 0.05, lx[lx.length - 1] + 0.05, mR.l, wR - mR.r);
  const syR: Scale = scaleOf(0, 1.2, hP - mR.b, mR.t);
  const asy: Record<Est, number> = { mean: F.asympEff.mean, median: F.asympEff.median, trim: F.asympEff.trim, mle: 1 };

  const n = NS[ni];
  const reset = () => {
    setFam('laplace');
    setNi(3);
    setSeed(1);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'All estimators are unbiased by symmetry. The bound is the floor: vertical distance to it is lost efficiency. Change family: which estimator reaches it?' : 'Todos los estimadores son insesgados por simetría. La cota es el suelo: la distancia vertical hasta ella es la pérdida de eficiencia. Cambia de familia: ¿quién la alcanza en cada una?'}
      controls={
        <>
          <Segmented label={en ? 'Location family' : 'Familia de localización'} value={fam} options={[{ value: 'normal', label: 'Normal' }, { value: 'laplace', label: 'Laplace' }, { value: 'logistic', label: en ? 'Logistic' : 'Logística' }]} onChange={setFam} />
          <Slider label={en ? 'Sample size $n$ (marker)' : 'Tamaño muestral $n$ (marcador)'} value={ni} min={0} max={NS.length - 1} step={1} onChange={setNi} format={(i) => String(NS[Math.round(i)])} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another' : 'Otras'} {R} {en ? 'replicates' : 'réplicas'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Bound' : 'Cota'} $1/(nI)$ ${en ? 'with' : 'con'} $n=${n}$, $I=${fam === 'logistic' ? '1/3' : '1'}$`} value={f2(crlb[ni], 4)} emphasis color="var(--ink-2)" />
          {EST_KEYS.map((k) => (
            <Readout
              key={k}
              label={en ? `Efficiency ${namesEn[k]} (limit ${f2(asy[k], 2)})` : `Eficiencia ${EST_OF[k]} (límite ${f2(asy[k], 2)})`}
              value={`${f2(eff[k][ni], 2)} ± ${f2(eff[k][ni] * ee, 2)}`}
              color={EST_COLOR[k]}
            />
          ))}
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Variance of each estimator versus $n$ (log-log)' : 'Varianza de cada estimador frente a $n$ (log-log)'} />
          </div>
          <div ref={refL} style={{ minWidth: 0 }}>
            <Frame width={wL} height={hP} m={mL} sx={sxL} sy={syL} xTicks={nTicks} yTicks={yTicksL} xLabel="n" yLabel={en ? 'variance' : 'varianza'} ariaLabel={en ? 'Simulated estimator variance versus n and Cramér–Rao bound' : 'Varianza simulada de los estimadores frente a n y cota de Cramér-Rao'}>
              {EST_KEYS.map((k) => (
                <path key={k} d={linePath(lx, logs(vars[k]), sxL, syL)} fill="none" stroke={EST_COLOR[k]} strokeWidth={k === 'mle' ? 3.2 : 2.2} strokeLinejoin="round" strokeOpacity={k === 'mle' ? 0.55 : 1} />
              ))}
              <path d={linePath(lx, logs(crlb), sxL, syL)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="7 4" />
              {EST_KEYS.map((k) => (
                <circle key={k} cx={sxL(lx[ni])} cy={syL(Math.log10(vars[k][ni]))} r={4} fill={EST_COLOR[k]} stroke="var(--viz-surface)" strokeWidth={1.2} />
              ))}
              <line x1={sxL(lx[ni])} x2={sxL(lx[ni])} y1={mL.t} y2={hP - mL.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 4" />
              <SvgText x={sxL(lx[1])} y={syL(Math.log10(crlb[1])) + 26} color="var(--ink)" size={10.5}>
                {en ? 'bound 1/(nI)' : 'cota 1/(nI)'}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Efficiency (bound / variance)' : 'Eficiencia (cota / varianza)'} />
          </div>
          <div ref={refR} style={{ minWidth: 0 }}>
            <Frame width={wR} height={hP} m={mR} sx={sxR} sy={syR} xTicks={nTicks} yTicks={linearTicks(0, 1.2, 6)} xLabel="n" ariaLabel={en ? 'Estimator efficiency versus n' : 'Eficiencia de los estimadores frente a n'}>
              <line x1={mR.l} x2={wR - mR.r} y1={syR(1)} y2={syR(1)} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="7 4" />
              {EST_KEYS.filter((k) => k !== 'mle' || fam === 'logistic').map((k) => (
                <line key={`a${k}`} x1={mR.l} x2={wR - mR.r} y1={syR(asy[k])} y2={syR(asy[k])} stroke={EST_COLOR[k]} strokeWidth={1} strokeDasharray="1 4" strokeOpacity={0.9} />
              ))}
              {EST_KEYS.map((k) => (
                <path key={k} d={linePath(lx, eff[k], sxR, syR)} fill="none" stroke={EST_COLOR[k]} strokeWidth={k === 'mle' ? 3.2 : 2.2} strokeLinejoin="round" strokeOpacity={k === 'mle' ? 0.55 : 1} />
              ))}
              <line x1={sxR(lx[ni])} x2={sxR(lx[ni])} y1={mR.t} y2={hP - mR.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 4" />
              {EST_KEYS.map((k) => (
                <g key={`e${k}`}>
                  <line x1={sxR(lx[ni])} x2={sxR(lx[ni])} y1={syR(eff[k][ni] * (1 - ee))} y2={syR(eff[k][ni] * (1 + ee))} stroke={EST_COLOR[k]} strokeWidth={2.2} />
                  <circle cx={sxR(lx[ni])} cy={syR(eff[k][ni])} r={3.6} fill={EST_COLOR[k]} stroke="var(--viz-surface)" strokeWidth={1.2} />
                </g>
              ))}
              <SvgText x={mR.l + 6} y={syR(1) - 6} color="var(--ink)" size={10.5}>
                {en ? 'efficiency 1 (reaches bound)' : 'eficiencia 1 (alcanza la cota)'}
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'mean' : 'media', color: EST_COLOR.mean, kind: 'line' },
            { label: en ? 'median' : 'mediana', color: EST_COLOR.median, kind: 'line' },
            { label: en ? '20 % trimmed' : 'recortada 20 %', color: EST_COLOR.trim, kind: 'line' },
            { label: en ? (fam === 'normal' ? 'MLE (= mean)' : fam === 'laplace' ? 'MLE (= median)' : 'MLE (Newton)') : (fam === 'normal' ? 'EMV (= media)' : fam === 'laplace' ? 'EMV (= mediana)' : 'EMV (Newton)'), color: EST_COLOR.mle, kind: 'line' },
            { label: en ? 'Cramér–Rao bound' : 'cota de Cramér-Rao', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
