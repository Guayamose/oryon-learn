import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Segmented, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, rng, panelTitle, twoCols, scaleOf, linearTicks, linePath, f2, pctf, boundaries, designStats, spend, PhiC, Z975, COL, type DesignKind, type SpendKind } from './lib';

/*
  Interactivo 4 de m05-l25: fronteras de parada de un diseño secuencial por grupos.
  Pregunta: ¿cómo se reparte el α = 0.05 entre K análisis intermedios y qué se gana o se pierde frente a un diseño fijo?
  Modelo canónico: Z_k = S(t_k)/√t_k con S(t) = B(t) + θ t, t la fracción de la información máxima. Las fronteras se calculan
  por integración numérica recursiva (lib.ts): constantes (Pocock), proporcionales a 1/√t (O'Brien-Fleming) o a partir de una
  función de gasto α(t) de Lan y DeMets. Con la potencia pedida se obtiene el factor de inflación R (tamaño máximo / tamaño
  del diseño fijo) y los tamaños esperados bajo H₁ y H₀. Un botón simula un ensayo y lo detiene en la primera frontera cruzada.
*/

const DESIGNS: { value: DesignKind; label: string }[] = [
  { value: 'sf-obf', label: 'Gasto tipo O’Brien-Fleming (Lan-DeMets)' },
  { value: 'sf-pocock', label: 'Gasto tipo Pocock (Lan-DeMets)' },
  { value: 'sf-lin', label: 'Gasto lineal α t' },
  { value: 'obf', label: 'O’Brien-Fleming clásico' },
  { value: 'pocock', label: 'Pocock clásico (frontera constante)' },
];
const DEFAULTS = { design: 'sf-obf' as DesignKind, K: 5, power: '80' as '80' | '90', truth: 'h1' as 'h0' | 'h1' };
const FINE = 400;

export default function GroupSequentialBoundaries({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [design, setDesign] = useState<DesignKind>(DEFAULTS.design);
  const [K, setK] = useState(DEFAULTS.K);
  const [power, setPower] = useState(DEFAULTS.power);
  const [truth, setTruth] = useState(DEFAULTS.truth);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(520, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 240);

  const bd = useMemo(() => boundaries(design, K), [design, K]);
  const st = useMemo(() => designStats(bd.ts, bd.cs, power === '80' ? 0.8 : 0.9), [bd, power]);
  const cum = st.alphaPer.reduce<number[]>((a, v) => [...a, (a.length ? a[a.length - 1] : 0) + v], []);

  /* un ensayo simulado sobre el browniano canónico */
  const trial = useMemo(() => {
    const r = rng(2500 + 13 * seed);
    const theta = truth === 'h1' ? st.drift : 0;
    const xs: number[] = [];
    const zs: number[] = [];
    let S = 0;
    for (let i = 1; i <= FINE; i++) {
      const dt = 1 / FINE;
      S += theta * dt + Math.sqrt(dt) * r.normal();
      xs.push(i / FINE);
      zs.push(S / Math.sqrt(i / FINE));
    }
    let stopK = -1;
    const zk = bd.ts.map((t) => zs[Math.round(t * FINE) - 1]);
    for (let k = 0; k < K; k++) {
      if (Math.abs(zk[k]) >= bd.cs[k]) {
        stopK = k;
        break;
      }
    }
    return { xs, zs, zk, stopK };
  }, [seed, truth, st.drift, bd, K]);

  const yMax = Math.max(4.2, Math.ceil((bd.cs[0] + 0.5) * 2) / 2);
  const mA = { l: 34, r: 12, t: 12, b: 34 };
  const hA = narrow ? 280 : 340;
  const sxA = scaleOf(0, 1.04, mA.l, wA - mA.r);
  const syA = scaleOf(-yMax, yMax, hA - mA.b, mA.t);
  const stopT = trial.stopK >= 0 ? bd.ts[trial.stopK] : 1;
  const nShow = Math.round(stopT * FINE);
  const pathPre = linePath(trial.xs.slice(0, nShow), trial.zs.slice(0, nShow), sxA, syA);
  const pathPost = linePath(trial.xs.slice(nShow - 1), trial.zs.slice(nShow - 1), sxA, syA);

  /* regiones de rechazo: escalones entre análisis */
  const regionUp = useMemo(() => {
    let d = `M${sxA(0)},${syA(yMax)}`;
    bd.ts.forEach((t, k) => {
      const t0 = k === 0 ? 0 : bd.ts[k - 1];
      const w = Math.min(0.018, (t - t0) / 3);
      d += `L${sxA(t - w)},${syA(yMax)}L${sxA(t - w)},${syA(bd.cs[k])}L${sxA(t + w)},${syA(bd.cs[k])}L${sxA(t + w)},${syA(yMax)}`;
    });
    return `${d}Z`;
  }, [bd, sxA, syA, yMax]);

  const mB = { l: 46, r: 12, t: 12, b: 34 };
  const hB = narrow ? 220 : 340;
  const sxB = scaleOf(0, 1.04, mB.l, wB - mB.r);
  const syB = scaleOf(0, 0.055, hB - mB.b, mB.t);
  const spendCurve = useMemo(() => {
    if (design === 'pocock' || design === 'obf') return '';
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= 120; i++) {
      xs.push(i / 120);
      ys.push(spend(design as SpendKind, i / 120));
    }
    return linePath(xs, ys, sxB, syB);
  }, [design, sxB, syB]);

  const lastNominal = 2 * PhiC(bd.cs[K - 1]);
  const bw = Math.max(4, Math.min(26, ((wB - mB.l - mB.r) / (K + 1)) * 0.5));

  const verdict = en
    ? K === 1
      ? { tone: 'info' as const, text: 'One analysis gives the fixed design: boundary 1.96, no inflation and no early stopping.' }
      : design === 'obf' || design === 'sf-obf'
        ? { tone: 'good' as const, text: `**Cautious early.** The first boundary is high (${f2(bd.cs[0], 2)}), spending almost no early α; the final boundary is ${f2(bd.cs[K - 1], 2)}, near 1.96. Maximum cost is small (×${f2(st.R, 3)}), and if an effect exists mean stopping size is ${pctf(st.EN1, 0)} of fixed.` }
        : design === 'sf-lin'
          ? { tone: 'info' as const, text: `**Intermediate.** Linear spending allocates α by information: first boundary ${f2(bd.cs[0], 2)}, last ${f2(bd.cs[K - 1], 2)}. Maximum size ×${f2(st.R, 3)}, and expected size under $H_1$ ${pctf(st.EN1, 0)} of fixed.` }
          : { tone: 'warn' as const, text: `**Aggressive early.** Large effects may stop sooner, but final analysis requires ${f2(bd.cs[K - 1], 2)} instead of 1.96 and maximum size grows to ×${f2(st.R, 3)}. Expected size under $H_1$: ${pctf(st.EN1, 0)} of fixed.` }
    :
    K === 1
      ? { tone: 'info' as const, text: 'Con un único análisis el diseño es el fijo: frontera 1.96, sin inflación y sin parada temprana.' }
      : design === 'obf' || design === 'sf-obf'
        ? { tone: 'good' as const, text: `**Prudente al principio.** Las primeras fronteras son altísimas (${f2(bd.cs[0], 2)}): casi no se gasta α pronto y el análisis final usa ${f2(bd.cs[K - 1], 2)}, cerca de 1.96. Coste máximo pequeño (×${f2(st.R, 3)}) y, si el efecto existe, se para de media con el ${pctf(st.EN1, 0)} del tamaño fijo.` }
        : design === 'sf-lin'
          ? { tone: 'info' as const, text: `**Intermedio.** El gasto lineal reparte α en proporción a la información: primera frontera ${f2(bd.cs[0], 2)}, última ${f2(bd.cs[K - 1], 2)}. Tamaño máximo ×${f2(st.R, 3)}, entre el de Pocock y el de O’Brien-Fleming, y tamaño esperado bajo $H_1$ del ${pctf(st.EN1, 0)} del fijo.` }
          : { tone: 'warn' as const, text: `**Agresivo al principio.** Pararía antes con efectos grandes, pero el análisis final exige ${f2(bd.cs[K - 1], 2)} en lugar de 1.96 y el tamaño máximo crece a ×${f2(st.R, 3)}. Tamaño esperado bajo $H_1$: ${pctf(st.EN1, 0)} del fijo.` };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setDesign(DEFAULTS.design);
        setK(DEFAULTS.K);
        setPower(DEFAULTS.power);
        setTruth(DEFAULTS.truth);
        setSeed(1);
      }}
      hint={en ? 'Switch between O’Brien–Fleming and Pocock with 5 analyses: compare first and last boundaries, α-spending bars and maximum size. Simulate trials under $H_1$ and $H_0$.' : 'Cambia entre O’Brien-Fleming y Pocock con 5 análisis: compara la primera y la última frontera, las barras de α gastado y el tamaño máximo. Simula varios ensayos bajo $H_1$ y bajo $H_0$.'}
      controls={
        <>
          <Select label={en ? 'Design' : 'Diseño'} value={design} options={en ? DESIGNS.map((d) => ({ ...d, label: ({ 'sf-obf': 'O’Brien–Fleming-type spending (Lan–DeMets)', 'sf-pocock': 'Pocock-type spending (Lan–DeMets)', 'sf-lin': 'Linear spending α t', obf: 'Classical O’Brien–Fleming', pocock: 'Classical Pocock (constant boundary)' } as Record<string, string>)[d.value] })) : DESIGNS} onChange={setDesign} />
          <Slider label={en ? 'Number of analyses $K$' : 'Número de análisis $K$'} value={K} min={1} max={10} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Segmented label={en ? 'Target power' : 'Potencia objetivo'} value={power} options={[{ value: '80', label: '80 %' }, { value: '90', label: '90 %' }]} onChange={setPower} />
          <Segmented label={en ? 'True effect in simulated trial' : 'Efecto real del ensayo simulado'} value={truth} options={[{ value: 'h0', label: en ? 'none ($H_0$)' : 'ninguno ($H_0$)' }, { value: 'h1', label: en ? 'design effect ($H_1$)' : 'el de diseño ($H_1$)' }]} onChange={setTruth} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Simulate another trial' : 'Simular otro ensayo'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Boundaries $c_1, \\dots, c_K$ on z scale' : 'Fronteras $c_1, \\dots, c_K$ en escala z'} value={bd.cs.map((c) => f2(c, 2)).join('  ')} />
          <Readout label={en ? 'Nominal level of final analysis' : 'Nivel nominal del último análisis'} value={f2(lastNominal, 4)} />
          <Readout label={en ? 'Maximum / fixed size' : 'Tamaño máximo / tamaño fijo'} value={`× ${f2(st.R, 3)}`} />
          <Readout label={en ? 'Expected / fixed size, under $H_1$ | under $H_0$' : 'Tamaño esperado / fijo, bajo $H_1$ | bajo $H_0$'} value={`${pctf(st.EN1, 0)} | ${pctf(st.EN0, 0)}`} emphasis />
          <Readout
            label={en ? 'Simulated trial' : 'Ensayo simulado'}
            value={trial.stopK >= 0 ? (en ? `stops at analysis ${trial.stopK + 1} (Z = ${f2(trial.zk[trial.stopK], 2)})` : `para en el análisis ${trial.stopK + 1} (Z = ${f2(trial.zk[trial.stopK], 2)})`) : (en ? 'reaches the end without rejection' : 'llega al final sin rechazar')}
          />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.45)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Rejection boundaries $\\pm c_k$ and a simulated trial $Z(t)$' : 'Fronteras de rechazo $\\pm c_k$ y un ensayo simulado $Z(t)$'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame
              width={wA}
              height={hA}
              m={mA}
              sx={sxA}
              sy={syA}
              xTicks={linearTicks(0, 1, 5)}
              yTicks={linearTicks(-yMax, yMax, 6)}
              xLabel={en ? 'fraction of maximum information t' : 'fracción de la información máxima t'}
              ariaLabel={en ? 'Sequential design boundaries on z scale and simulated path' : 'Fronteras del diseño secuencial en escala z y una trayectoria simulada'}
              overlay={
                <SvgText x={sxA(1) + 2} y={syA(Z975) + 14} anchor="end" color="var(--ink-2)" size={10}>
                  {en ? 'fixed 1.96' : 'fijo 1.96'}
                </SvgText>
              }
            >
              <path d={regionUp} fill={COL.bad} opacity={0.1} />
              <path d={regionUp} fill={COL.bad} opacity={0.1} transform={`translate(0 ${syA(-yMax) + syA(yMax)}) scale(1 -1)`} />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(Z975)} y2={syA(Z975)} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 4" />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(-Z975)} y2={syA(-Z975)} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 4" />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--viz-axis)" strokeWidth={0.8} />
              <path d={linePath(bd.ts, bd.cs, sxA, syA)} fill="none" stroke={COL.bad} strokeWidth={1.4} strokeDasharray="4 3" />
              <path d={linePath(bd.ts, bd.cs.map((c) => -c), sxA, syA)} fill="none" stroke={COL.bad} strokeWidth={1.4} strokeDasharray="4 3" />
              {bd.ts.map((t, k) => (
                <g key={k}>
                  <circle cx={sxA(t)} cy={syA(bd.cs[k])} r={4.2} fill={COL.bad} />
                  <circle cx={sxA(t)} cy={syA(-bd.cs[k])} r={4.2} fill={COL.bad} />
                </g>
              ))}
              <path d={pathPost} fill="none" stroke="var(--ink-3)" strokeWidth={1} opacity={0.5} strokeDasharray="2 2" />
              <path d={pathPre} fill="none" stroke={COL.path} strokeWidth={1.8} />
              {bd.ts.map((t, k) =>
                k <= (trial.stopK >= 0 ? trial.stopK : K - 1) ? (
                  <circle key={`z${k}`} cx={sxA(t)} cy={syA(Math.max(-yMax, Math.min(yMax, trial.zk[k])))} r={k === trial.stopK ? 6 : 3.4} fill={k === trial.stopK ? COL.path : 'var(--viz-surface)'} stroke={COL.path} strokeWidth={1.8} />
                ) : null,
              )}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'α spent at each analysis (bars) and cumulative' : 'α gastado en cada análisis (barras) y acumulado'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame
              width={wB}
              height={hB}
              m={mB}
              sx={sxB}
              sy={syB}
              xTicks={linearTicks(0, 1, 5)}
              yTicks={linearTicks(0, 0.05, 5)}
              xLabel={en ? 'information fraction t' : 'fracción de la información t'}
              ariaLabel={en ? 'Type-I error spent per analysis and cumulative' : 'Error de tipo I gastado en cada análisis y su acumulado'}
              overlay={
                <SvgText x={mB.l + 6} y={syB(0.05) - 5} size={10.5}>
                  α = 0.05
                </SvgText>
              }
            >
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0.05)} y2={syB(0.05)} stroke="var(--ink-2)" strokeWidth={1.1} strokeDasharray="5 3" />
              {spendCurve && <path d={spendCurve} fill="none" stroke={COL.bound} strokeWidth={2} />}
              {!spendCurve && <path d={linePath([0, ...bd.ts], [0, ...cum], sxB, syB)} fill="none" stroke={COL.bound} strokeWidth={1.2} strokeDasharray="4 3" />}
              {bd.ts.map((t, k) => (
                <g key={k}>
                  <rect x={sxB(t) - bw / 2} y={syB(st.alphaPer[k])} width={bw} height={Math.max(0.5, syB(0) - syB(st.alphaPer[k]))} fill={COL.fixed} opacity={0.85} />
                  <circle cx={sxB(t)} cy={syB(cum[k])} r={3.4} fill={COL.bound} />
                </g>
              ))}
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'boundary $\\pm c_k$' : 'frontera $\\pm c_k$', color: COL.bad, kind: 'dot' },
            { label: en ? 'fixed-design boundary, 1.96' : 'frontera del diseño fijo, 1.96', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'simulated trial (shown until stopping)' : 'ensayo simulado (se ve hasta que para)', color: COL.path, kind: 'line' },
            { label: en ? 'α spent at analysis' : 'α gastado en el análisis', color: COL.fixed, kind: 'area' },
            { label: en ? 'cumulative α / spending function' : 'α acumulado / función de gasto', color: COL.bound, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
