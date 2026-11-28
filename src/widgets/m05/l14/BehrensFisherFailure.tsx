import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, f2, pctf, rng, partialShuffle } from './lib';

/*
  Interactivo 3 de m05-l14: cuando permutar no basta.
  Pregunta: si las medias son iguales pero las varianzas y los tamaños no, ¿el test de permutación mantiene su nivel del 5 %?
  Modelo: grupo 1 (n1 datos, desviación σ1) y grupo 0 (n0 datos, desviación 1), los dos con media 0: la nula «medias iguales» es
  cierta, pero los grupos NO son intercambiables si σ1 ≠ 1. Se simulan R = 1500 estudios; en cada uno, B = 199 permutaciones
  de las etiquetas (barajado parcial de Fisher y Yates con sumas y sumas de cuadrados), con el estadístico D = media1 − media0
  y con el estudentizado T = D/√(s1²/n1 + s0²/n0). Valor p = (1 + #{|estadístico barajado| ≥ |observado|})/(B + 1).
  Teoría: Var(D) = σ1²/n1 + 1/n0, pero la distribución de permutación de D tiene varianza ≈ σ1²/n0 + 1/n1 (los tamaños se cruzan).
*/

const R_SIM = 1500;
const B_PERM = 199;
const ALPHA = 0.05;
const S1_LIST = [0.25, 0.33, 0.5, 0.7, 1, 1.4, 2, 3, 4];
const C_D = 'var(--viz-8)';
const C_T = 'var(--viz-1)';

type Shape = 'normal' | 'skew';

function simulate(n1: number, n0: number, s1: number, shape: Shape) {
  const g = rng(31337 + n1 * 101 + n0 * 7 + Math.round(s1 * 100));
  const N = n1 + n0;
  const z = new Float64Array(N);
  const idx = Int32Array.from({ length: N }, (_, i) => i);
  const pD = new Float32Array(R_SIM);
  const pT = new Float32Array(R_SIM);
  const draw = () => (shape === 'normal' ? g.normal() : -Math.log(Math.max(1e-300, g.uniform())) - 1);
  for (let r = 0; r < R_SIM; r++) {
    let tot = 0;
    let totQ = 0;
    for (let i = 0; i < N; i++) {
      const v = (i < n1 ? s1 : 1) * draw();
      z[i] = v;
      tot += v;
      totQ += v * v;
    }
    const stat = (S1: number, Q1: number) => {
      const S0 = tot - S1;
      const Q0 = totQ - Q1;
      const m1 = S1 / n1;
      const m0 = S0 / n0;
      const v1 = Math.max(1e-12, (Q1 - (S1 * S1) / n1) / (n1 - 1));
      const v0 = Math.max(1e-12, (Q0 - (S0 * S0) / n0) / (n0 - 1));
      const d = m1 - m0;
      return [Math.abs(d), Math.abs(d) / Math.sqrt(v1 / n1 + v0 / n0)] as const;
    };
    let S1 = 0;
    let Q1 = 0;
    for (let i = 0; i < n1; i++) {
      S1 += z[i];
      Q1 += z[i] * z[i];
    }
    const [dObs, tObs] = stat(S1, Q1);
    let cD = 0;
    let cT = 0;
    for (let b = 0; b < B_PERM; b++) {
      partialShuffle(idx, n1, g);
      let s = 0;
      let q = 0;
      for (let i = 0; i < n1; i++) {
        const v = z[idx[i]];
        s += v;
        q += v * v;
      }
      const [d, t] = stat(s, q);
      if (d >= dObs - 1e-12) cD++;
      if (t >= tObs - 1e-12) cT++;
    }
    pD[r] = (1 + cD) / (B_PERM + 1);
    pT[r] = (1 + cT) / (B_PERM + 1);
  }
  return { pD, pT };
}

const PRESETS = [
  { label: 'Equilibrado', n1: 25, n0: 25, s1: 3 },
  { label: 'Pequeño y ruidoso', n1: 10, n0: 40, s1: 3 },
  { label: 'Grande y ruidoso', n1: 40, n0: 10, s1: 3 },
  { label: 'Pequeño y silencioso', n1: 10, n0: 40, s1: 0.33 },
];

export default function BehrensFisherFailure({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [n1, setN1] = useState(10);
  const [n0, setN0] = useState(40);
  const [s1i, setS1i] = useState(7);
  const [shape, setShape] = useState<Shape>('normal');
  const [refA, wA] = useWidth<HTMLDivElement>(300, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(400, 260);

  const s1 = S1_LIST[s1i];
  const key = `${n1}|${n0}|${s1}|${shape}`;
  const deferredKey = useDeferredValue(key);
  const stale = deferredKey !== key;
  const [dn1, dn0, ds1, dshape] = deferredKey.split('|');
  const sim = useMemo(() => simulate(Number(dn1), Number(dn0), Number(ds1), dshape as Shape), [dn1, dn0, ds1, dshape]);

  const stats = useMemo(() => {
    let rD = 0;
    let rT = 0;
    const hD = new Float64Array(10);
    const hT = new Float64Array(10);
    for (let r = 0; r < R_SIM; r++) {
      if (sim.pD[r] <= ALPHA + 1e-9) rD++;
      if (sim.pT[r] <= ALPHA + 1e-9) rT++;
      hD[Math.min(9, Math.floor(sim.pD[r] * 10))]++;
      hT[Math.min(9, Math.floor(sim.pT[r] * 10))]++;
    }
    return { rD: rD / R_SIM, rT: rT / R_SIM, hD: Array.from(hD, (v) => v / R_SIM), hT: Array.from(hT, (v) => v / R_SIM) };
  }, [sim]);

  const nn1 = Number(dn1);
  const nn0 = Number(dn0);
  const ss1 = Number(ds1);
  const trueVar = (ss1 * ss1) / nn1 + 1 / nn0;
  const permVar = (ss1 * ss1) / nn0 + 1 / nn1;
  const ratio = trueVar / permVar;
  const mcErr = 1.96 * Math.sqrt((ALPHA * (1 - ALPHA)) / R_SIM);

  const reset = () => {
    setN1(10);
    setN0(40);
    setS1i(7);
    setShape('normal');
  };

  /* panel izquierdo: tasas de rechazo */
  const hA = narrow ? 240 : 280;
  const mA = { l: 40, r: 10, t: 16, b: 52 };
  const ytop = Math.max(0.12, Math.ceil(Math.max(stats.rD, stats.rT) * 1.25 * 20) / 20);
  const sxA = scaleOf(0, 2, mA.l, wA - mA.r);
  const syA = scaleOf(0, ytop, hA - mA.b, mA.t);
  const ticksA = Array.from({ length: Math.round(ytop / 0.05) + 1 }, (_, i) => ({ v: i * 0.05, label: `${Math.round(i * 5)} %` })).filter((_, i, a) => a.length <= 7 || i % 2 === 0);
  const bw = Math.min(70, (wA - mA.l - mA.r) * 0.3);

  /* panel derecho: histogramas de p */
  const hB = narrow ? 240 : 280;
  const mB = { l: 40, r: 10, t: 16, b: 40 };
  const sxB = scaleOf(0, 1, mB.l, wB - mB.r);
  const ymaxB = Math.max(0.2, Math.ceil(Math.max(...stats.hD, ...stats.hT) * 1.1 * 10) / 10);
  const syB = scaleOf(0, ymaxB, hB - mB.b, mB.t);
  const ticksB = Array.from({ length: Math.round(ymaxB / 0.1) + 1 }, (_, i) => ({ v: i * 0.1, label: `${Math.round(i * 10)} %` })).filter((_, i, a) => a.length <= 6 || i % 2 === 0);

  const verdict =
    ratio > 1.25
      ? en ? `The smaller group is more dispersed: the true variance of $D$ is ${f2(ratio, 2)} times the permutation variance. It over-rejects (${pctf(stats.rD, 1)} instead of 5%).` : `El grupo pequeño es el más disperso: la verdadera varianza de $D$ es ${f2(ratio, 2)} veces la que supone la permutación. Rechaza de más (${pctf(stats.rD, 1)} en lugar de 5 %).`
      : ratio < 0.8
        ? en ? `The larger group is more dispersed: permutation overestimates variance (ratio ${f2(ratio, 2)}) and the test becomes overly conservative (${pctf(stats.rD, 1)}).` : `El grupo grande es el más disperso: la permutación sobrestima la varianza (razón ${f2(ratio, 2)}) y el test se vuelve demasiado conservador (${pctf(stats.rD, 1)}).`
        : (en ? "With equal sizes or similar variances, permutation variance nearly matches the true variance: although groups are not exchangeable, both tests stay near 5% with normal data." : 'Con tamaños iguales, o varianzas parecidas, la varianza de permutación coincide (casi) con la real: aunque los grupos no sean intercambiables, los dos tests quedan cerca del 5 % con datos normales.');

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Try the presets: “Small and noisy” breaks the level of the $D$ permutation test; the studentized version holds up. Equal sizes avoid the problem. Try skewed data: studentization fixes variance, not shape." : "Prueba los ajustes: «Pequeño y ruidoso» destroza el nivel de la permutación de $D$; la versión estudentizada lo aguanta. Con tamaños iguales no hay problema. Pasa a datos asimétricos: estudentizar arregla la varianza, no la forma."}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {PRESETS.map((p) => (
              <Button key={p.label} onClick={() => { setN1(p.n1); setN0(p.n0); setS1i(S1_LIST.indexOf(p.s1)); }}>
                {en ? ({ "Equilibrado": "Balanced", "Pequeño y ruidoso": "Small and noisy", "Grande y ruidoso": "Large and noisy", "Pequeño y silencioso": "Small and quiet" } as Record<string, string>)[p.label] : p.label}
              </Button>
            ))}
          </div>
          <Slider label={en ? "Group 1 size $n_1$" : "Tamaño del grupo 1 $n_1$"} value={n1} min={5} max={60} step={1} onChange={(v) => setN1(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? "Group 0 size $n_0$" : "Tamaño del grupo 0 $n_0$"} value={n0} min={5} max={60} step={1} onChange={(v) => setN0(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? "Group 1 standard deviation $\\sigma_1$ (group 0 has $\\sigma_0 = 1$)" : "Desviación del grupo 1, $\\sigma_1$ (el grupo 0 tiene $\\sigma_0 = 1$)"} value={s1i} min={0} max={S1_LIST.length - 1} step={1} onChange={(v) => setS1i(Math.round(v))} format={(v) => f2(S1_LIST[Math.round(v)], 2)} />
          <Segmented label={en ? "Data shape" : "Forma de los datos"} value={shape} options={[{ value: 'normal', label: 'Normal' }, { value: 'skew', label: (en ? "Skewed" : 'Asimétrica') }]} onChange={(v) => setShape(v as Shape)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "True variance of $D$: $\\sigma_1^2/n_1 + \\sigma_0^2/n_0$" : "Varianza real de $D$: $\\sigma_1^2/n_1 + \\sigma_0^2/n_0$"} value={f2(trueVar, 3)} />
          <Readout label={en ? "Permutation distribution variance $\\approx \\sigma_1^2/n_0 + \\sigma_0^2/n_1$" : "Varianza de la distribución de permutación $\\approx \\sigma_1^2/n_0 + \\sigma_0^2/n_1$"} value={f2(permVar, 3)} />
          <Readout label={en ? "True / permutation ratio" : "Cociente real / permutación"} value={`×${f2(ratio, 2)}`} emphasis color={ratio > 1.25 || ratio < 0.8 ? C_D : undefined} />
          <Readout label={`${en ? "Actual size, permutation of" : "Tamaño real, permutación de"} $D$ (${R_SIM} ${en ? "studies" : "estudios"})`} value={stale ? '…' : pctf(stats.rD, 1)} emphasis color={C_D} />
          <Readout label={en ? "Actual size, permutation of studentized $T$" : "Tamaño real, permutación de $T$ estudentizado"} value={stale ? '…' : pctf(stats.rT, 1)} emphasis color={C_T} />
          <Readout label={en ? "Monte Carlo margin (95%) around 5%" : "Margen de Monte Carlo (95 %) en torno al 5 %"} value={`±${f2(100 * mcErr, 1)} ${en ? "points" : "puntos"}`} />
          <Callout tone={ratio > 1.25 || ratio < 0.8 ? 'warn' : 'good'}>
            <RichText text={verdict} />
          </Callout>
        </>
      }
    >
      <div style={{ opacity: stale ? 0.55 : 1, transition: 'opacity 0.15s' }}>
        <div style={twoCols(narrow, 1)}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? "Rejection rate under the true null (nominal 5%)" : "Tasa de rechazo con la nula cierta (nominal 5 %)"} />
            </div>
            <div ref={refA} style={{ minWidth: 0 }}>
              <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={[]} yTicks={ticksA} ariaLabel={en ? "Rejection rates of the two permutation tests versus nominal 5 percent level" : "Tasa de rechazo de los dos tests de permutación frente al nivel nominal del 5 por ciento"} overlay={<g><SvgText x={sxA(0.5)} y={hA - mA.b + 18} anchor="middle" color={C_D} size={11}>{en ? "Mean difference" : "Dif. de medias"}</SvgText><SvgText x={sxA(1.5)} y={hA - mA.b + 18} anchor="middle" color={C_T} size={11}>{en ? "Studentized" : "Estudentizado"}</SvgText><SvgText x={sxA(1)} y={hA - 6} anchor="middle" color="var(--ink-2)" size={11} weight={500}>{en ? "permuted statistic" : "estadístico permutado"}</SvgText></g>}>
                <rect x={mA.l} y={syA(ALPHA + mcErr)} width={wA - mA.l - mA.r} height={Math.max(0, syA(ALPHA - mcErr) - syA(ALPHA + mcErr))} fill="var(--viz-6)" fillOpacity={0.14} />
                <line x1={mA.l} x2={wA - mA.r} y1={syA(ALPHA)} y2={syA(ALPHA)} stroke="var(--viz-6)" strokeWidth={1.8} strokeDasharray="5 3" />
                {[
                  [0.5, stats.rD, C_D],
                  [1.5, stats.rT, C_T],
                ].map(([c, v, col], i) => (
                  <g key={i}>
                    <rect x={sxA(c as number) - bw / 2} y={syA(v as number)} width={bw} height={Math.max(0, syA(0) - syA(v as number))} fill={col as string} fillOpacity={0.85} />
                    <SvgText x={sxA(c as number)} y={syA(v as number) - 6} anchor="middle" color="var(--ink)" size={12}>
                      {stale ? '…' : pctf(v as number, 1)}
                    </SvgText>
                  </g>
                ))}
              </Frame>
            </div>
            <div style={{ marginTop: '0.3rem' }}>
              <Legend items={[{ label: (en ? "nominal 5% level" : 'nivel nominal 5 %'), color: 'var(--viz-6)', kind: 'dash' }, { label: (en ? "Monte Carlo margin" : 'margen de Monte Carlo'), color: 'var(--viz-6)', kind: 'area' }]} />
</div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? "P-value histogram: if the test is valid, it is flat (10% per bar)" : "Histograma del valor p: si el test es válido, es plano (10 % por barra)"} />
            </div>
            <div ref={refB} style={{ minWidth: 0 }}>
              <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: String(v) }))} yTicks={ticksB} xLabel={en ? "permutation p-value" : "valor p de permutación"} ariaLabel={en ? "P-value histograms for both permutation tests under the null" : "Histogramas de los valores p de los dos tests de permutación bajo la nula"}>
                {stats.hD.map((v, k) => {
                  const x0 = sxB(k / 10);
                  const w = (sxB(1) - sxB(0)) / 10;
                  return (
                    <g key={k}>
                      <rect x={x0 + w * 0.06} y={syB(v)} width={w * 0.43} height={Math.max(0, syB(0) - syB(v))} fill={C_D} fillOpacity={0.85} />
                      <rect x={x0 + w * 0.51} y={syB(stats.hT[k])} width={w * 0.43} height={Math.max(0, syB(0) - syB(stats.hT[k]))} fill={C_T} fillOpacity={0.85} />
                    </g>
                  );
                })}
                <line x1={mB.l} x2={wB - mB.r} y1={syB(0.1)} y2={syB(0.1)} stroke="var(--viz-6)" strokeWidth={1.6} strokeDasharray="5 3" />
              </Frame>
            </div>
            <div style={{ marginTop: '0.3rem' }}>
              <Legend items={[{ label: (en ? "permutation of $D$ (mean difference)" : 'permutación de $D$ (diferencia de medias)'), color: C_D, kind: 'area' }, { label: (en ? "permutation of $T$ (studentized)" : 'permutación de $T$ (estudentizada)'), color: C_T, kind: 'area' }, { label: (en ? "uniform (exact test)" : 'uniforme (test exacto)'), color: 'var(--viz-6)', kind: 'dash' }]} />
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
