import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, rng, f2, pctf, gammaSample, tQuantile, retrodesign, type Tick } from './lib';

/*
  Interactivo 2 de m05-l12: la maldición del ganador.
  Pregunta: si solo se «publican» los estudios significativos de un efecto real modesto, ¿qué efecto ve la literatura?
  Modelo: M = 2000 estudios de dos grupos de n observaciones N(·, 1), con diferencia real d (en unidades de σ). Cada estudio da
  una diferencia observada D̂ ~ N(d, 2/n) y una varianza muestral independiente s² ~ χ²_ν/ν, ν = 2n − 2; es significativo si
  |D̂|/(s√(2/n)) supera el cuantil t de nivel 0.05 bilateral (el mismo test t del resto de la lección).
  Panel izquierdo: histograma de D̂ apilado en no significativos (gris), significativos con el signo correcto (azul) y con el
  signo opuesto (rojo). La línea de «media publicada» es el promedio de los significativos.
  Panel derecho: la curva teórica (retrodiseño normal de Gelman y Carlin) del factor de exageración frente a la potencia,
  que solo depende de la potencia: el punto marca el estudio actual.
*/

const NS = [10, 20, 40, 80, 160, 320, 640];
const D_LIST = [0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.8];
const M = 2000;
const ALPHA = 0.05;
const NB = 56;
const C_POS = 'var(--viz-1)';
const C_NEG = 'var(--viz-8)';
const C_NS = 'var(--ink-3)';
const C_PUB = 'var(--viz-5)';

export default function WinnersCurseSim({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [dIdx, setDIdx] = useState(3);
  const [nIdx, setNIdx] = useState(2);
  const [seed, setSeed] = useState(1);
  const [mode, setMode] = useState<'all' | 'pub'>('all');
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const d = D_LIST[dIdx];
  const n = NS[nIdx];
  const nu = 2 * n - 2;
  const se = Math.sqrt(2 / n);

  const sim = useMemo(() => {
    const g = rng(seed * 7919 + 13);
    const crit = tQuantile(1 - ALPHA / 2, nu);
    const est = new Float64Array(M);
    const sig = new Uint8Array(M);
    for (let i = 0; i < M; i++) {
      const D = d + se * g.normal();
      const s = Math.sqrt((2 * gammaSample(nu / 2, g)) / nu);
      est[i] = D;
      sig[i] = Math.abs(D / (s * se)) > crit ? 1 : 0;
    }
    return { est, sig };
  }, [d, n, nu, se, seed]);

  const lim = Math.max(0.8, Math.ceil((d + 4 * se) * 10) / 10);
  const stats = useMemo(() => {
    const bw = (2 * lim) / NB;
    const ns = new Float64Array(NB);
    const pos = new Float64Array(NB);
    const neg = new Float64Array(NB);
    let nSig = 0;
    let sumSig = 0;
    let sumAbs = 0;
    let wrong = 0;
    let sumAll = 0;
    for (let i = 0; i < M; i++) {
      const D = sim.est[i];
      sumAll += D;
      const b = Math.min(NB - 1, Math.max(0, Math.floor((D + lim) / bw)));
      if (sim.sig[i]) {
        nSig++;
        sumSig += D;
        sumAbs += Math.abs(D);
        if (D < 0) {
          wrong++;
          neg[b]++;
        } else pos[b]++;
      } else ns[b]++;
    }
    return { bw, ns, pos, neg, nSig, meanSig: nSig ? sumSig / nSig : NaN, exag: nSig ? sumAbs / nSig / d : NaN, wrong: nSig ? wrong / nSig : NaN, meanAll: sumAll / M };
  }, [sim, lim, d]);

  const th = retrodesign(d, se, ALPHA);
  const powerEmp = stats.nSig / M;

  /* panel izquierdo */
  const hA = narrow ? 250 : 300;
  const mA = { l: 34, r: 12, t: 16, b: 38 };
  const sxA = scaleOf(-lim, lim, mA.l, wA - mA.r);
  let ymax = 1;
  for (let b = 0; b < NB; b++) ymax = Math.max(ymax, stats.ns[b] + stats.pos[b] + stats.neg[b]);
  const yMax = ymax * 1.1;
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);

  /* panel derecho: factor de exageración frente a potencia (teórico) */
  const curve = useMemo(() => {
    const lams = Array.from({ length: 200 }, (_, i) => 0.03 + (4.6 * i) / 199);
    const pts = lams.map((l) => retrodesign(l, 1, ALPHA));
    return { px: pts.map((p) => p.power), py: pts.map((p) => p.exaggeration) };
  }, []);
  const hB = narrow ? 250 : 300;
  const mB = { l: 40, r: 14, t: 16, b: 38 };
  const YB_MAX = 12;
  const lg = scaleOf(0, Math.log(YB_MAX), hB - mB.b, mB.t);
  const syB = (v: number) => lg(Math.log(Math.min(YB_MAX, Math.max(1, v))));
  const sxB = scaleOf(0, 1, mB.l, wB - mB.r);
  const yTicksB: Tick[] = [1, 2, 3, 5, 8, 12].map((v) => ({ v, label: `×${v}` }));

  const reset = () => {
    setDIdx(3);
    setNIdx(2);
    setSeed(1);
    setMode('all');
  };

  const barX = (b: number) => sxA(-lim + b * stats.bw);
  const barW = (sxA(-lim + stats.bw) - sxA(-lim)) * 0.94;
  const bars: ReactNode[] = [];
  for (let b = 0; b < NB; b++) {
    const x = barX(b) + (sxA(-lim + stats.bw) - sxA(-lim)) * 0.03;
    let acc = 0;
    const seg = (cnt: number, fill: string, op: number, key: string) => {
      if (!cnt) return;
      const y1 = syA(acc + cnt);
      const y0 = syA(acc);
      acc += cnt;
      bars.push(<rect key={`${key}${b}`} x={x} y={y1} width={Math.max(0.5, barW)} height={Math.max(0, y0 - y1)} fill={fill} fillOpacity={op} />);
    };
    seg(stats.ns[b], C_NS, mode === 'pub' ? 0.12 : 0.5, 'n');
    seg(stats.pos[b], C_POS, 0.9, 'p');
    seg(stats.neg[b], C_NEG, 0.95, 'q');
  }

  const crit = tQuantile(1 - ALPHA / 2, nu);
  const message =
    th.power < 0.5
      ? (en ? `At ${pctf(th.power, 0)} power, significant studies exaggerate the effect by a factor of ${f2(th.exaggeration, 1)} and ${pctf(th.typeS, 1)} have the opposite sign. The estimator is unbiased (mean of all: ${f2(stats.meanAll, 3)}); the filter introduces bias.` : `Con potencia ${pctf(th.power, 0)}, los estudios significativos exageran el efecto un factor ${f2(th.exaggeration, 1)} y ${pctf(th.typeS, 1)} de ellos tienen el signo opuesto. El estimador es insesgado (media de todos: ${f2(stats.meanAll, 3)}); lo que sesga es el filtro.`)
      : th.power < 0.9
        ? (en ? `At ${pctf(th.power, 0)} power exaggeration is modest (×${f2(th.exaggeration, 2)}). Increase $n$ or the effect and it disappears.` : `Con potencia ${pctf(th.power, 0)} la exageración ya es modesta (×${f2(th.exaggeration, 2)}). Sube $n$ o el efecto y desaparece.`)
        : (en ? `At ${pctf(th.power, 0)} power almost all studies are significant: the filter hardly filters and exaggeration is ×${f2(th.exaggeration, 2)}.` : `Con potencia ${pctf(th.power, 0)} los estudios significativos son casi todos los estudios: el filtro apenas filtra y la exageración es ×${f2(th.exaggeration, 2)}.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Start with a modest effect and $n = 40$: the mean of significant results lies far above the truth. Increase $n$ until the blue histogram blends with that of all studies. Choose Only published to see what a reader of the literature would see." : "Empieza con un efecto modesto y $n = 40$: la media de los significativos queda muy por encima de la verdad. Sube $n$ hasta que el histograma azul se confunda con el de todos los estudios. Con «Solo publicados» ves lo que vería quien lee la literatura."}
      controls={
        <>
          <Slider label={en ? "True effect $d$ (in units of $\\sigma$)" : "Efecto real $d$ (en unidades de $\\sigma$)"} value={dIdx} min={0} max={D_LIST.length - 1} step={1} onChange={(v) => setDIdx(Math.round(v))} format={(v) => f2(D_LIST[Math.round(v)], 2)} />
          <Slider label={en ? "Size per group $n$" : "Tamaño por grupo $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Segmented label={en ? "What to show" : "Qué se ve"} value={mode} options={[{ value: 'all', label: en ? 'All studies' : 'Todos los estudios' }, { value: 'pub', label: en ? 'Only published' : 'Solo publicados' }]} onChange={(v) => setMode(v as 'all' | 'pub')} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? `Another ${M} replicates` : `Otras ${M} réplicas`}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Power (simulated | normal theory)" : "Potencia (simulada | teoría normal)"} value={`${pctf(powerEmp, 0)} | ${pctf(th.power, 0)}`} emphasis color={C_POS} />
          <Readout label={en ? "Mean of all $\\hat d$ (true $d$)" : "Media de todos los $\\hat d$ (verdad $d$)"} value={`${f2(stats.meanAll, 3)} (${f2(d, 2)})`} />
          <Readout label={en ? "Mean of significant results" : "Media de los significativos"} value={f2(stats.meanSig, 3)} emphasis color={C_PUB} />
          <Readout label={en ? "Exaggeration $\\E[\\,|\\hat d| \\mid \\text{sig.}]/d$ (sim | theory)" : "Exageración $\\E[\\,|\\hat d| \\mid \\text{sig.}]/d$ (sim | teoría)"} value={`×${f2(stats.exag, 2)} | ×${f2(th.exaggeration, 2)}`} />
          <Readout label={en ? "Opposite sign among significant results (sim | theory)" : "Signo opuesto entre significativos (sim | teoría)"} value={`${pctf(stats.wrong, 1)} | ${pctf(th.typeS, 1)}`} />
          <Callout tone={th.power < 0.5 ? 'warn' : 'good'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `${M} studies with $d = ${f2(d, 2)}$ and $n = ${n}$ per group (significant if $|t| > ${f2(crit, 2)}$)` : `${M} estudios con $d = ${f2(d, 2)}$ y $n = ${n}$ por grupo (significativo si $|t| > ${f2(crit, 2)}$)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-lim, lim, 6)} yTicks={linearTicks(0, yMax, 4)} xLabel={en ? "estimated effect d̂ (difference in means in units of σ)" : "efecto estimado d̂ (diferencia de medias en unidades de σ)"} ariaLabel={en ? "Histogram of estimated effects in two thousand simulated studies, distinguishing significant results with correct or opposite sign and nonsignificant results" : "Histograma de los efectos estimados en dos mil estudios simulados, distinguiendo los significativos con signo correcto, los de signo opuesto y los no significativos"}>
              {bars}
              <line x1={sxA(d)} x2={sxA(d)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="5 3" />
              {Number.isFinite(stats.meanSig) && <line x1={sxA(stats.meanSig)} x2={sxA(stats.meanSig)} y1={mA.t} y2={hA - mA.b} stroke={C_PUB} strokeWidth={2.4} />}
              <SvgText x={sxA(d) - 4} y={mA.t + 11} anchor="end" color="var(--ink)" size={10.5}>
                {en ? 'truth' : 'verdad'}
              </SvgText>
              {Number.isFinite(stats.meanSig) && (
                <SvgText x={sxA(stats.meanSig) + (sxA(stats.meanSig) > wA - mA.r - 96 ? -4 : 4)} y={mA.t + 26} anchor={sxA(stats.meanSig) > wA - mA.r - 96 ? 'end' : 'start'} color={C_PUB} size={10.5}>
                  {en ? 'published mean' : 'media publicada'}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'significant, correct sign' : 'significativo, signo correcto', color: C_POS, kind: 'area' },
                { label: en ? 'significant, opposite sign' : 'significativo, signo opuesto', color: C_NEG, kind: 'area' },
                { label: en ? (mode === 'pub' ? 'not significant (unpublished)' : 'not significant') : (mode === 'pub' ? 'no significativo (no publicado)' : 'no significativo'), color: C_NS, kind: 'area' },
                { label: en ? 'truth' : 'verdad', color: 'var(--ink)', kind: 'dash' },
                { label: en ? 'published mean' : 'media publicada', color: C_PUB, kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Exaggeration factor versus power (retrodesign, $\\alpha = 0.05$)" : "Factor de exageración frente a potencia (retrodiseño, $\\alpha = 0.05$)"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: `${Math.round(v * 100)} %` }))} yTicks={yTicksB} xLabel={en ? "study power" : "potencia del estudio"} ariaLabel={en ? "Exaggeration factor of significant results versus power" : "Factor de exageración de los resultados significativos en función de la potencia"}>
              <line x1={sxB(0)} x2={sxB(1)} y1={syB(1)} y2={syB(1)} stroke="var(--ink-2)" strokeDasharray="4 3" />
              <line x1={sxB(0.8)} x2={sxB(0.8)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-6)" strokeDasharray="4 3" />
              <path d={linePath(curve.px, curve.py, sxB, syB)} fill="none" stroke={C_PUB} strokeWidth={2.4} />
              <circle cx={sxB(th.power)} cy={syB(th.exaggeration)} r={6} fill={C_POS} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxB(0.8) + 4} y={mB.t + 11} color="var(--viz-6)" size={10.5}>
                80 %
              </SvgText>
              <SvgText x={sxB(th.power) + (th.power > 0.6 ? -9 : 9)} y={syB(th.exaggeration) - 9} anchor={th.power > 0.6 ? 'end' : 'start'} color={C_POS} size={10.5}>
                {`×${f2(th.exaggeration, 1)}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'theoretical exaggeration' : 'exageración teórica', color: C_PUB, kind: 'line' },
                { label: en ? 'this study' : 'este estudio', color: C_POS, kind: 'line' },
                { label: en ? 'no exaggeration (×1)' : 'sin exageración (×1)', color: 'var(--ink-2)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

