import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, f2, pctf, rng, partialShuffle, hyperPmf, noncentralHyper, binom, frac, thousands } from './lib';

/*
  Interactivo 2 de m05-l14: la dama que cataba el té.
  Pregunta: con N tazas (la mitad con la leche primero), ¿cuántas aciertos hacen falta para que la catadora demuestre algo?
  El usuario marca las N/2 tazas que cree «leche primero» y pulsa «Revelar»: el reparto verdadero se genera con una semilla
  (la «aleatorización» del experimentador). Bajo H0 (adivinar), el número K de tazas «leche primero» bien marcadas es
  hipergeométrico: P(K = k) = C(n, k)² / C(N, n), con n = N/2. El valor p es la cola P(K ≥ k).
  Con la deslizadora ψ (razón de odds de la catadora, hipergeométrica no central de Fisher) se dibuja la distribución bajo
  una habilidad real y se lee la potencia de la regla «rechazar si K ≥ k_crítico».
  Simulación: 2000 rondas; con ψ = 1 son barajados reales de las marcas (el experimento de permutación en sí).
*/

const NS = [6, 8, 10, 12, 16];
const ALPHA = 0.05;
const C_M = 'var(--viz-1)'; // leche primero
const C_T = 'var(--viz-2)'; // té primero
const C_REJ = 'var(--viz-8)';
const C_ALT = 'var(--viz-7)';

function truthFor(N: number, round: number): boolean[] {
  const g = rng(1009 * round + N);
  const idx = Int32Array.from({ length: N }, (_, i) => i);
  partialShuffle(idx, N / 2, g);
  const t = new Array<boolean>(N).fill(false);
  for (let i = 0; i < N / 2; i++) t[idx[i]] = true;
  return t;
}

function Cup({ fill, ring, size = 40 }: { fill: string; ring: string; size?: number }) {
  return (
    <svg width={size} height={size * 1.05} viewBox="0 0 40 42" aria-hidden="true" style={{ display: 'block' }}>
      <path d="M6 6 L34 6 L30.5 35 Q30.2 38 27.5 38 L12.5 38 Q9.8 38 9.5 35 Z" fill={fill} fillOpacity={0.88} stroke={ring} strokeWidth={2.2} strokeLinejoin="round" />
      <path d="M34 12 Q41 12 40 20 Q39 27 32 27" fill="none" stroke={ring} strokeWidth={2.2} strokeLinecap="round" />
    </svg>
  );
}

export default function LadyTastingTea({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [nIdx, setNIdx] = useState(1);
  const [round, setRound] = useState(1);
  const [marks, setMarks] = useState<boolean[]>(() => new Array(8).fill(false));
  const [revealed, setRevealed] = useState(false);
  const [logPsi, setLogPsi] = useState(0);
  const [sim, setSim] = useState<{ N: number; psi: number; counts: number[]; total: number } | null>(null);
  const [simSeed, setSimSeed] = useState(1);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 260);

  const N = NS[nIdx];
  const n = N / 2;
  const psi = Math.exp(logPsi);
  const total = binom(N, n);
  const truth = useMemo(() => truthFor(N, round), [N, round]);
  const nMarked = marks.filter(Boolean).length;
  const hits = marks.reduce((a, m, i) => a + (m && truth[i] ? 1 : 0), 0);

  const p0 = useMemo(() => Array.from({ length: n + 1 }, (_, k) => hyperPmf(N, n, n, k)), [N, n]);
  const tail = useMemo(() => {
    const t = new Array<number>(n + 2).fill(0);
    for (let k = n; k >= 0; k--) t[k] = t[k + 1] + p0[k];
    return t;
  }, [p0, n]);
  const kc = useMemo(() => {
    for (let k = 0; k <= n; k++) if (tail[k] <= ALPHA + 1e-12) return k;
    return n + 1;
  }, [tail, n]);
  const alt = useMemo(() => noncentralHyper(N, n, n, psi), [N, n, psi]);
  const pAlt = (k: number) => alt.probs[k - alt.lo] ?? 0;
  const power = useMemo(() => {
    let s = 0;
    for (let k = kc; k <= n; k++) s += alt.probs[k - alt.lo] ?? 0;
    return s;
  }, [alt, kc, n]);

  const changeN = (i: number) => {
    setNIdx(i);
    setRound(1);
    setRevealed(false);
    setMarks(new Array(NS[i]).fill(false));
    setSim(null);
  };
  const toggle = (i: number) => {
    if (revealed) return;
    const next = marks.slice();
    if (!next[i] && nMarked >= n) return;
    next[i] = !next[i];
    setMarks(next);
  };
  const newRound = () => {
    setRound((r) => r + 1);
    setRevealed(false);
    setMarks(new Array(N).fill(false));
  };
  const taster = () => {
    const g = rng(7001 * round + 13 * N + Math.round(logPsi * 100));
    const u = g.uniform();
    let acc = 0;
    let k = alt.lo;
    for (let j = 0; j < alt.probs.length; j++) {
      acc += alt.probs[j];
      k = alt.lo + j;
      if (u <= acc) break;
    }
    const milk = truth.map((t, i) => (t ? i : -1)).filter((i) => i >= 0);
    const tea = truth.map((t, i) => (!t ? i : -1)).filter((i) => i >= 0);
    const shuf = (a: number[]) => a.map((v) => [g.uniform(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    const pick = [...shuf(milk).slice(0, k), ...shuf(tea).slice(0, n - k)];
    const m = new Array<boolean>(N).fill(false);
    pick.forEach((i) => (m[i] = true));
    setMarks(m);
    setRevealed(true);
  };
  const simulate = () => {
    const g = rng(555 * simSeed + N);
    const counts = new Array<number>(n + 1).fill(0);
    const R = 2000;
    const idx = Int32Array.from({ length: N }, (_, i) => i);
    for (let r = 0; r < R; r++) {
      if (logPsi < 1e-9) {
        partialShuffle(idx, n, g);
        let h = 0;
        for (let i = 0; i < n; i++) if (idx[i] < n) h++;
        counts[h]++;
      } else {
        const u = g.uniform();
        let acc = 0;
        let k = alt.lo;
        for (let j = 0; j < alt.probs.length; j++) {
          acc += alt.probs[j];
          k = alt.lo + j;
          if (u <= acc) break;
        }
        counts[k]++;
      }
    }
    setSimSeed((s) => s + 1);
    setSim({ N, psi, counts, total: R });
  };
  const reset = () => {
    setNIdx(1);
    setRound(1);
    setRevealed(false);
    setMarks(new Array(8).fill(false));
    setLogPsi(0);
    setSim(null);
  };

  /* panel derecho: barras */
  const hB = narrow ? 250 : 292;
  const mB = { l: 40, r: 14, t: 26, b: 40 };
  const sxB = scaleOf(-0.5, n + 0.5, mB.l, wB - mB.r);
  const ymaxData = Math.max(...p0, ...alt.probs, ...(sim && sim.N === N ? sim.counts.map((c) => c / sim.total) : [0]));
  const yTop = Math.min(1, Math.max(0.1, Math.ceil(ymaxData * 1.18 * 10) / 10));
  const syB = scaleOf(0, yTop, hB - mB.b, mB.t);
  const yTicks = Array.from({ length: Math.round(yTop / (yTop > 0.5 ? 0.2 : 0.1)) + 1 }, (_, i) => {
    const v = i * (yTop > 0.5 ? 0.2 : 0.1);
    return { v, label: `${Math.round(v * 100)} %` };
  });
  const xTicks = Array.from({ length: n + 1 }, (_, k) => ({ v: k, label: String(k) }));
  const barW = Math.max(6, Math.min(54, ((wB - mB.l - mB.r) / (n + 1)) * 0.74));
  const showFrac = N <= 10;
  const simOk = sim && sim.N === N && Math.abs(sim.psi - psi) < 1e-9;

  const pObs = revealed ? tail[hits] : NaN;
  const errTol = n - kc;
  const message = !revealed
    ? nMarked < n
      ? `Marca las ${n} tazas que creas con la leche primero (te faltan ${n - nMarked}). Como no puedes catar, estás adivinando: justo la situación que describe la hipótesis nula.`
      : (en ? "Selection complete. Press “Reveal”: the true assignment was decided randomly by the experimenter, not you." : 'Elección completa. Pulsa «Revelar»: el reparto verdadero lo decidió el azar del experimentador, no tú.')
    : hits >= kc
      ? `¡${hits} de ${n}! Cola $P(K \\ge ${hits}) = ${frac(Math.round(tail[hits] * total), total)} = ${f2(pObs, 4)} \\le 0.05$: se rechaza «adivina».`
      : `${hits} de ${n} (${2 * hits} tazas bien de ${N}): $P(K \\ge ${hits}) = ${f2(pObs, 3)}$. Esto lo consigue un adivinador con probabilidad ${pctf(pObs, 1)}: no es evidencia.`;

  const messageEn = !revealed
    ? nMarked < n
      ? `Mark the ${n} cups you think had milk first (${n - nMarked} left). Because you cannot taste them, you are guessing: precisely the null hypothesis.`
      : 'Selection complete. Press “Reveal”: the true assignment was randomized by the experimenter, not you.'
    : hits >= kc
      ? `${hits} of ${n}! Tail $P(K \\ge ${hits}) = ${frac(Math.round(tail[hits] * total), total)} = ${f2(pObs, 4)} \\le 0.05$: reject guessing.`
      : `${hits} of ${n} (${2 * hits} correct cups out of ${N}): $P(K \\ge ${hits}) = ${f2(pObs, 3)}$. A guesser achieves this with probability ${pctf(pObs, 1)}: it is not evidence.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Mark cups and reveal: you are guessing. Then raise $\\psi$ (the taster's real advantage) and press “Taste with advantage”. Change the number of cups and find how many errors are tolerated." : "Marca tazas y revela: eres un adivinador. Luego sube $\\psi$ (la ventaja real de la catadora) y pulsa «Cata con ventaja». Cambia el número de tazas y busca cuántos errores se toleran."}
      controls={
        <>
          <Segmented label={en ? "Number of cups $N$" : "Número de tazas $N$"} value={String(nIdx)} options={NS.map((v, i) => ({ value: String(i), label: String(v) }))} onChange={(v) => changeN(Number(v))} />
          <Slider label={en ? "True advantage $\\psi$ (odds ratio)" : "Ventaja real $\\psi$ (razón de odds)"} value={logPsi} min={0} max={Math.log(200)} step={0.05} onChange={(v) => { setLogPsi(v < 0.02 ? 0 : v); setSim(null); }} format={(v) => (v < 0.02 ? (en ? "1 (chance)" : '1 (azar)') : f2(Math.exp(v), Math.exp(v) < 10 ? 1 : 0))} color={C_ALT} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button variant="primary" onClick={() => setRevealed(true)} disabled={revealed || nMarked !== n}>{en ? "Reveal" : "Revelar"}</Button>
            <Button onClick={newRound}>{en ? "New round" : "Nueva ronda"}</Button>
            <Button onClick={taster} disabled={logPsi < 0.02} title={en ? "The taster responds with the chosen advantage" : "La catadora responde con la ventaja elegida"}>{en ? "Taste with advantage" : "Cata con ventaja"}</Button>
            <Button onClick={simulate}>{en ? "Simulate 2000 rounds" : "Simular 2000 rondas"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? "Ways to choose" : "Maneras de elegir"} ${n} ${en ? "of" : "de"} ${N} ${en ? "cups" : "tazas"}`} value={thousands(total)} />
          <Readout label={en ? "Probability of guessing everything correctly" : "Probabilidad de acertarlo todo adivinando"} value={`1/${thousands(total)} = ${f2(1 / total, total > 1000 ? 5 : 4)}`} />
          <Readout label={en ? "Your result $k$ (milk-first cups correctly marked)" : "Tu resultado $k$ (leche primero bien marcadas)"} value={revealed ? `${hits} ${en ? "of" : "de"} ${n}  (${2 * hits} ${en ? "cups correct" : "tazas bien"})` : (en ? "n/a" : 'n/d')} color={C_M} />
          <Readout label={en ? "P-value $P(K \\ge k)$" : "Valor p $P(K \\ge k)$"} value={revealed ? f2(pObs, 4) : (en ? "n/a" : 'n/d')} emphasis color={C_REJ} />
          <Readout label={en ? "5% rejection region" : "Región de rechazo al 5 %"} value={kc > n ? (en ? "none (not possible)" : 'ninguna (no se puede)') : `k \\ge ${kc} \\;(${f2(tail[kc], 4)})`} tex={kc <= n} />
          <Readout label={en ? "Errors tolerated" : "Errores tolerados"} value={kc > n ? (en ? "n/a" : 'n/d') : errTol === 0 ? (en ? "none: only a perfect result" : 'ninguno: solo el acierto perfecto') : en ? `${errTol} swapped cup pair${errTol > 1 ? 's' : ''}` : `${errTol} par${errTol > 1 ? 'es' : ''} de tazas intercambiadas`} />
          <Readout label={`${en ? "Power with" : "Potencia con"} $\\psi = ${f2(psi, psi < 10 ? 1 : 0)}$`} value={pctf(power, 1)} color={C_ALT} />
          <Callout tone={revealed && hits >= kc ? 'good' : 'info'}>
            <RichText text={en ? messageEn : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Round ${round}: ${N} cups in a row. Mark the ${n} you think had milk first (${nMarked}/${n})` : `Ronda ${round}: ${N} tazas en fila. Marca las ${n} que creas con la leche primero (${nMarked}/${n})`} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${narrow ? Math.min(4, N / 2) : Math.min(N / 2, 8)}, minmax(0, 1fr))`, gap: '0.45rem', padding: '0.2rem 0.2rem 0.4rem' }}>
            {marks.map((mk, i) => {
              const t = truth[i];
              const ok = revealed && mk === t;
              const ring = revealed ? (ok ? 'var(--viz-6)' : 'var(--viz-8)') : mk ? C_M : 'var(--viz-axis)';
              const fill = revealed ? (t ? C_M : C_T) : mk ? C_M : 'var(--viz-grid)';
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggle(i)}
                  aria-pressed={mk}
                  aria-label={en ? `Cup ${i + 1}: ${mk ? 'marked milk first' : 'marked tea first'}${revealed ? (t ? '; actually milk first' : '; actually tea first') : ''}` : `Taza ${i + 1}: ${mk ? 'marcada como leche primero' : 'marcada como té primero'}${revealed ? (t ? '; en realidad leche primero' : '; en realidad té primero') : ''}`}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '0.3rem 0.1rem', border: `1.5px solid ${mk && !revealed ? C_M : 'var(--viz-grid)'}`, borderRadius: 10, background: 'var(--viz-surface)', cursor: revealed ? 'default' : 'pointer', minWidth: 0, font: 'inherit', color: 'var(--ink)' }}
                >
                  <Cup fill={fill} ring={ring} size={narrow ? 30 : 36} />
                  <span style={{ fontSize: '0.68rem', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{i + 1}</span>
                  <span style={{ fontSize: '0.68rem', fontWeight: 600, fontFamily: 'var(--font-sans)', color: mk ? C_M : C_T }}>{mk ? (en ? "milk" : 'leche') : (en ? "tea" : 'té')}</span>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, height: '1rem', color: ok ? 'var(--viz-6)' : 'var(--viz-8)' }}>{revealed ? (ok ? '✓' : '✗') : ''}</span>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: '0.2rem' }}>
            <Legend items={[{ label: (en ? "milk first (true, after reveal)" : 'leche primero (real, tras revelar)'), color: C_M, kind: 'dot' }, { label: (en ? "tea first (true)" : 'té primero (real)'), color: C_T, kind: 'dot' }, { label: (en ? "your choice (label below the cup)" : 'tu marca (etiqueta bajo la taza)'), color: 'var(--ink-3)', kind: 'dot' }]} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Correct milk-first guesses $K$ (hypergeometric, $N = ${N}$)` : `Aciertos $K$ de «leche primero» al adivinar (hipergeométrica, $N = ${N}$)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "k = correctly marked milk-first cups" : "k = tazas «leche primero» bien marcadas"} ariaLabel={en ? "Hypergeometric distribution of correct guesses, with 5 percent rejection region" : "Distribución hipergeométrica del número de aciertos al adivinar, con la región de rechazo al 5 por ciento"}>
              {p0.map((p, k) => (
                <g key={k}>
                  <rect x={sxB(k) - barW / 2} y={syB(p)} width={barW} height={Math.max(0, syB(0) - syB(p))} fill={k >= kc ? C_REJ : C_M} fillOpacity={k >= kc ? 0.85 : 0.5} />
                </g>
              ))}
              {psi > 1.02 &&
                alt.probs.map((p, j) => <circle key={j} cx={sxB(alt.lo + j)} cy={syB(p)} r={4.6} fill={C_ALT} stroke="var(--viz-surface)" strokeWidth={1.2} />)}
              {psi > 1.02 && (
                <path d={alt.probs.map((p, j) => `${j ? 'L' : 'M'}${sxB(alt.lo + j)},${syB(p)}`).join('')} fill="none" stroke={C_ALT} strokeWidth={1.6} />
              )}
              {simOk &&
                sim!.counts.map((c, k) => <rect key={k} x={sxB(k) - barW / 2 - 1} y={syB(c / sim!.total) - 1.2} width={barW + 2} height={2.4} fill="var(--ink)" />)}
              {revealed && <rect x={sxB(hits) - barW / 2 - 2} y={syB(p0[hits]) - 2} width={barW + 4} height={Math.max(0, syB(0) - syB(p0[hits])) + 2} fill="none" stroke="var(--ink)" strokeWidth={2.4} />}
              {p0.map((p, k) => (
                <SvgText key={`l${k}`} x={sxB(k)} y={syB(Math.max(p, simOk ? sim!.counts[k] / sim!.total : 0, psi > 1.02 ? pAlt(k) : 0)) - 6} anchor="middle" size={10} weight={500} color="var(--ink-2)">
                  {showFrac ? frac(Math.round(p * total), total) : p >= 0.0005 ? pctf(p, p < 0.1 ? 1 : 0) : '<0.1 %'}
                </SvgText>
              ))}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "guessing (null)" : 'adivinando (nula)'), color: C_M, kind: 'area' },
                { label: (en ? "rejection region (tail ≤ 5%)" : 'región de rechazo (cola ≤ 5 %)'), color: C_REJ, kind: 'area' },
                ...(psi > 1.02 ? [{ label: (en ? "with advantage $\\psi$" : 'con ventaja $\\psi$'), color: C_ALT, kind: 'dot' as const }] : []),
                ...(simOk ? [{ label: (en ? "2000 simulated rounds" : '2000 rondas simuladas'), color: 'var(--ink)', kind: 'line' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

