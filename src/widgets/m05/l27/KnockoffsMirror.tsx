import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Button, Callout, RichText, Legend } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, f2, pctf, simulateKnockoffs, fdpHat, knockoffThreshold, type KnockoffData } from './lib';

/*
  Interactivo 3 de m05-l27: el espejo de los knockoffs.
  Pregunta: ¿cómo puede el filtro de knockoffs estimar cuántos falsos descubrimientos hay sin saber cuáles son?
  Modelo: n = 300, p = 60 variables gaussianas equicorrelacionadas (ρ), k = 15 señales de amplitud ±A, knockoffs
  model-X equicorrelacionados y lasso sobre [X, X~] con λ fijo. Cada variable es un punto (|β̂_j|, |β̂_j~|).
  Para una nula, el punto es igual de probable a cada lado de la diagonal; por eso los puntos de la región espejo
  {W ≤ −t} estiman los nulos que hay en la región seleccionada {W ≥ t}.
  Panel derecho: FDP estimado (1 + #{W ≤ −t})/#{W ≥ t} y FDP real frente a t, con q y el umbral de knockoff+.
*/

const N = 300;
const P = 60;
const K = 15;
const REPS = 100;
const C_SIG = 'var(--viz-1)';
const C_NULL = 'var(--ink-3)';
const C_SELR = 'var(--viz-3)';
const C_MIR = 'var(--viz-8)';
const C_EST = 'var(--viz-7)';
const C_REAL = 'var(--viz-2)';
const r5 = (x: number) => Math.round(x * 1e5) / 1e5;

function stats(d: KnockoffData, t: number) {
  let sel = 0;
  let fd = 0;
  let mir = 0;
  for (let j = 0; j < d.p; j++) {
    if (d.W[j] >= t && t > 0) {
      sel++;
      if (!d.signal[j]) fd++;
    } else if (d.W[j] <= -t && t > 0) mir++;
  }
  return { sel, fd, mir, fdp: fd / Math.max(1, sel), power: (sel - fd) / K };
}

export default function KnockoffsMirror({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [amp, setAmp] = useState(0.22);
  const [rho, setRho] = useState(0.3);
  const [q, setQ] = useState(0.2);
  const [seed, setSeed] = useState(4);
  const [truth, setTruth] = useState(true);
  const [tManual, setTManual] = useState<number | null>(null);
  const [batch, setBatch] = useState<{ done: number; fdp: number[]; pow: number[]; key: string } | null>(null);
  const running = useRef(false);
  const [refA, wA] = useWidth<HTMLDivElement>(380, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 260);

  const d = useMemo(() => simulateKnockoffs(seed * 104729 + 11, N, P, K, amp, rho), [seed, amp, rho]);
  const T = useMemo(() => knockoffThreshold(d.W, q, 1), [d, q]);
  const wmax = useMemo(() => Math.max(0.05, ...Array.from(d.W).map(Math.abs)), [d]);
  const t = tManual ?? (Number.isFinite(T) ? T : wmax);
  // atributos del deslizador redondeados: el lasso da diferencias en la última cifra entre servidor y navegador
  const wmaxS = Math.ceil(wmax * 1e4) / 1e4;
  const stepS = Math.round((wmaxS / 400) * 1e6) / 1e6;
  const st = stats(d, t);
  const est = fdpHat(d.W, t, 1);
  const zeros = Array.from(d.W).filter((w) => w === 0).length;

  const key = `${amp}|${rho}|${q}`;
  useEffect(() => {
    setTManual(null);
  }, [seed, amp, rho, q]);

  /* estimación del FDR por repetición, en tandas para no bloquear la página */
  useEffect(() => {
    if (!batch || batch.done >= REPS || batch.key !== key) {
      running.current = false;
      return;
    }
    running.current = true;
    const id = window.setTimeout(() => {
      const fdp = [...batch.fdp];
      const pow = [...batch.pow];
      for (let r = batch.done; r < Math.min(REPS, batch.done + 10); r++) {
        const dd = simulateKnockoffs(900001 + r * 7907, N, P, K, amp, rho);
        const TT = knockoffThreshold(dd.W, q, 1);
        const s = stats(dd, Number.isFinite(TT) ? TT : Infinity);
        fdp.push(Number.isFinite(TT) ? s.fdp : 0);
        pow.push(Number.isFinite(TT) ? s.power : 0);
      }
      setBatch({ done: Math.min(REPS, batch.done + 10), fdp, pow, key });
    }, 0);
    return () => window.clearTimeout(id);
  }, [batch, key, amp, rho, q]);

  const batchOk = batch && batch.key === key;
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  const sdErr = (a: number[]) => {
    const m = mean(a);
    return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, a.length - 1) / Math.max(1, a.length));
  };

  const reset = () => {
    setAmp(0.22);
    setRho(0.3);
    setQ(0.2);
    setSeed(4);
    setTruth(true);
    setTManual(null);
    setBatch(null);
  };

  /* panel izquierdo: espejo */
  const zmax = useMemo(() => Math.ceil(Math.max(0.05, ...Array.from(d.Z), ...Array.from(d.Zk)) * 1.08 * 1e4) / 1e4, [d]);
  const hA = narrow ? 290 : 330;
  const mA = { l: 40, r: 12, t: 12, b: 38 };
  const side = Math.min(wA - mA.l - mA.r, hA - mA.t - mA.b);
  const wAu = side + mA.l + mA.r;
  const sx = scaleOf(0, zmax, mA.l, mA.l + side);
  const sy = scaleOf(0, zmax, mA.t + side, mA.t);
  const ticks = linearTicks(0, zmax, 4);
  const tc = Math.min(t, zmax);
  const selPoly = `${sx(tc)},${sy(0)} ${sx(zmax)},${sy(0)} ${sx(zmax)},${sy(zmax - tc)}`;
  const mirPoly = `${sx(0)},${sy(tc)} ${sx(0)},${sy(zmax)} ${sx(zmax - tc)},${sy(zmax)}`;

  /* panel derecho: FDP frente a t */
  const hB = narrow ? 230 : 330;
  const mB = { l: 40, r: 12, t: 12, b: 38 };
  const sxB = scaleOf(0, wmaxS, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);
  const curve = useMemo(() => {
    const ts = Array.from(new Set(Array.from(d.W).map(Math.abs).filter((v) => v > 0))).sort((a, b) => a - b);
    return ts.map((tt) => ({ t: tt, est: Math.min(1, fdpHat(d.W, tt, 1)), real: stats(d, tt).fdp }));
  }, [d]);
  const step = (key2: 'est' | 'real') => {
    if (!curve.length) return '';
    let s = `M${sxB(0)},${syB(curve[0][key2])}`;
    let prev = curve[0][key2];
    for (const c of curve) {
      s += `L${sxB(c.t)},${syB(prev)}L${sxB(c.t)},${syB(c[key2])}`;
      prev = c[key2];
    }
    return s + `L${sxB(wmaxS)},${syB(prev)}`;
  };

  const messageEn = !Number.isFinite(T)
    ? `No threshold achieves estimated FDP below q = ${f2(q, 2)}: the filter selects nothing. Knockoff+ needs at least ${Math.ceil(1 / q)} selections for (1 + 0)/#sel ≤ q.`
    : tManual === null
      ? `Knockoff+ threshold: T = ${f2(T, 3)}. It selects ${st.sel} features; the mirror contains ${st.mir}, giving estimated FDP (1 + ${st.mir})/${st.sel} = ${f2(est, 2)}. Actual FDP, invisible to the filter, is ${f2(st.fdp, 2)}.`
      : `At t = ${f2(t, 3)} the mirror estimates FDP ${f2(est, 2)} and actual FDP is ${f2(st.fdp, 2)}. Lower t: more points enter both regions, and nulls enter equally.`;
  const message = !Number.isFinite(T)
    ? `Ningún umbral consigue un FDP estimado por debajo de q = ${f2(q, 2)}: el filtro no selecciona nada. Con knockoff+ hacen falta al menos ${Math.ceil(1 / q)} selecciones para que (1 + 0)/#sel ≤ q.`
    : tManual === null
      ? `Umbral de knockoff+: T = ${f2(T, 3)}. Se seleccionan ${st.sel} variables; el espejo contiene ${st.mir}, así que el FDP estimado es (1 + ${st.mir})/${st.sel} = ${f2(est, 2)}. El real, que el filtro no puede ver, es ${f2(st.fdp, 2)}.`
      : `Con t = ${f2(t, 3)} el espejo estima un FDP de ${f2(est, 2)} y el real es ${f2(st.fdp, 2)}. Baja t: entran más puntos en las dos regiones, y las nulas lo hacen por igual en ambas.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Each point is a feature: horizontal is original importance and vertical its knockoff importance. Move threshold $t$: green is selected ($W \\ge t$), red its mirror ($W \\le -t$). Hide truth and consider what can be estimated without it." : "Cada punto es una variable: horizontal, la importancia de la original; vertical, la de su knockoff. Mueve el umbral $t$: la región verde es lo seleccionado ($W \\ge t$) y la roja, su espejo ($W \\le -t$). Oculta la verdad y pregúntate qué podrías estimar sin ella."}
      controls={
        <>
          <Slider label={en ? "Threshold $t$" : "Umbral $t$"} value={r5(Math.min(t, wmaxS))} min={0.0005} max={wmaxS} step={stepS} onChange={setTManual} format={(v) => f2(v, 3)} color={C_SELR} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setTManual(null)}>
              {en ? 'Knockoff+ threshold' : 'Umbral knockoff+'}
            </Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New data' : 'Nuevos datos'}</Button>
          </div>
          <Slider label={en ? "Target FDR level $q$" : "Nivel objetivo $q$ del FDR"} value={q} min={0.05} max={0.4} step={0.05} onChange={setQ} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Signal amplitude $A$" : "Amplitud $A$ de las señales"} value={amp} min={0.1} max={0.5} step={0.01} onChange={setAmp} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Correlation $\\rho$ between features" : "Correlación $\\rho$ entre variables"} value={rho} min={0} max={0.8} step={0.05} onChange={setRho} format={(v) => f2(v, 2)} />
          <Toggle label={en ? "Show which features are signals" : "Mostrar qué variables son señal"} checked={truth} onChange={setTruth} color={C_SIG} />
          <div>
            <Button onClick={() => setBatch({ done: 0, fdp: [], pow: [], key })} disabled={!!batchOk && batch!.done < REPS}>
              {en ? `Estimate FDR with ${REPS} datasets` : `Estimar el FDR con ${REPS} conjuntos de datos`}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Selected | in mirror" : "Seleccionadas | en el espejo"} value={`${st.sel} | ${st.mir}`} />
          <Readout label={en ? "Estimated FDP $(1 + \\#\\{W_j \\le -t\\})/\\#\\{W_j \\ge t\\}$" : "FDP estimado $(1 + \\#\\{W_j \\le -t\\})/\\#\\{W_j \\ge t\\}$"} value={f2(est, 3)} color={C_EST} emphasis />
          <Readout label={en ? "Actual FDP | power" : "FDP real | potencia"} value={`${f2(st.fdp, 3)} | ${pctf(st.power, 0)}`} color={C_REAL} />
          <Readout label={en ? "Knockoff+ threshold $T$" : "Umbral de knockoff+ $T$"} value={Number.isFinite(T) ? f2(T, 4) : (en ? '∞ (none)' : '∞ (nada)')} />
          {batchOk && (
            <Readout
              label={en ? `FDR | mean power (${batch!.done} of ${REPS} datasets)` : `FDR | potencia media (${batch!.done} de ${REPS} conjuntos)`}
              value={`${f2(mean(batch!.fdp), 3)} ± ${f2(2 * sdErr(batch!.fdp), 3)} | ${pctf(mean(batch!.pow), 0)}`}
              emphasis
            />
          )}
          <Callout tone={st.fdp > q + 0.1 && tManual !== null ? 'warn' : 'info'}>
            <RichText text={en ? messageEn : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.05)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Each feature’s importance versus its knockoff" : "Importancia de cada variable frente a la de su knockoff"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wAu} height={hA} m={mA} sx={sx} sy={sy} xTicks={ticks} yTicks={ticks} xLabel={en ? "original importance" : "importancia de la original"} ariaLabel={en ? "Scatter plot of original versus knockoff importance with mirror diagonal and selection regions" : "Diagrama de dispersión de la importancia de cada variable frente a la de su knockoff, con la diagonal espejo y las regiones de selección"}>
              <polygon points={selPoly} fill={C_SELR} fillOpacity={0.14} />
              <polygon points={mirPoly} fill={C_MIR} fillOpacity={0.12} />
              <line x1={sx(0)} y1={sy(0)} x2={sx(zmax)} y2={sy(zmax)} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="4 3" />
              <line x1={sx(tc)} y1={sy(0)} x2={sx(zmax)} y2={sy(zmax - tc)} stroke={C_SELR} strokeWidth={1.6} />
              <line x1={sx(0)} y1={sy(tc)} x2={sx(zmax - tc)} y2={sy(zmax)} stroke={C_MIR} strokeWidth={1.6} />
              {Array.from({ length: P }, (_, j) => {
                const isSig = truth && d.signal[j];
                return <circle key={j} cx={sx(d.Z[j])} cy={sy(d.Zk[j])} r={isSig ? 4.2 : 3.4} fill={isSig ? C_SIG : 'var(--viz-surface)'} stroke={isSig ? 'var(--viz-surface)' : truth ? C_NULL : 'var(--ink-2)'} strokeWidth={1.4} opacity={0.95} />;
              })}
            </Frame>
          </div>
          <div style={{ ...panelTitle, fontWeight: 400 }}>
            <RichText text={en ? `Horizontal: original $\\abs{\\hat\\beta_j}$; vertical: knockoff $\\abs{\\hat\\beta_{\\tilde j}}$. ${zeros} features have zero importance for both and overlap at the origin.` : `Eje horizontal: $\\abs{\\hat\\beta_j}$ de la original; vertical: $\\abs{\\hat\\beta_{\\tilde j}}$ del knockoff. ${zeros} variables tienen las dos importancias nulas y se apilan en el origen.`} />
          </div>
          <Legend
            items={[
              ...(truth ? [{ label: en ? 'signal' : 'señal', color: C_SIG, kind: 'dot' as const }, { label: en ? 'null' : 'nula', color: C_NULL, kind: 'dot' as const }] : []),
              { label: en ? 'selected $W_j \\ge t$' : 'seleccionadas $W_j \\ge t$', color: C_SELR, kind: 'area' },
              { label: en ? 'mirror $W_j \\le -t$' : 'espejo $W_j \\le -t$', color: C_MIR, kind: 'area' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "False discovery proportion versus threshold" : "Proporción de falsos descubrimientos según el umbral"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, wmaxS, 4)} yTicks={[0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: f2(v, 2) }))} xLabel={en ? "threshold t" : "umbral t"} ariaLabel={en ? "Estimated and actual FDP versus threshold, with q and knockoff+ threshold" : "FDP estimado y real frente al umbral, con el nivel q y el umbral de knockoff+"}>
              <line x1={mB.l} x2={wB - mB.r} y1={syB(q)} y2={syB(q)} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="2 3" />
              <path d={step('est')} fill="none" stroke={C_EST} strokeWidth={2.4} />
              {truth && <path d={step('real')} fill="none" stroke={C_REAL} strokeWidth={2} strokeDasharray="5 3" />}
              <line x1={sxB(Math.min(t, wmaxS))} x2={sxB(Math.min(t, wmaxS))} y1={mB.t} y2={hB - mB.b} stroke={C_SELR} strokeWidth={1.6} />
              {Number.isFinite(T) && <circle cx={sxB(T)} cy={syB(Math.min(1, fdpHat(d.W, T, 1)))} r={5} fill={C_EST} stroke="var(--viz-surface)" strokeWidth={1.5} />}
              <SvgText x={mB.l + 4} y={syB(q) + 14} anchor="start" color="var(--ink)" size={10.5}>
                {`q = ${f2(q, 2)}`}
              </SvgText>
            </Frame>
          </div>
          <Legend
            items={[
              { label: en ? 'Estimated FDP (knockoff+)' : 'FDP estimado (knockoff+)', color: C_EST, kind: 'line' },
              ...(truth ? [{ label: en ? 'Actual FDP' : 'FDP real', color: C_REAL, kind: 'dash' as const }] : []),
              { label: en ? 'current threshold $t$' : 'umbral actual $t$', color: C_SELR, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
