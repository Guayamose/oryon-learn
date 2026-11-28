import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Legend, RichText, Callout, Player, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, num, sig, panelTitle, scaleOf, linearTicks, linePath, meanSd, simulateDoob, DOOB_N, DOOB_P, p2, type DoobKey } from './lib';

/*
  Interactivo 2 de m04-l21: revelar las variables una a una.
  Pregunta: ¿cómo viaja E[f | X₁, …, X_k] desde E f hasta f, y qué limita cada paso?
  n = 30 variables y 100 trayectorias independientes. Arriba, lo revelado en la trayectoria destacada (las bolas en sus
  cajas, o los valores en [0, 1]). Abajo, el abanico de la martingala de Doob Z_k = E[f | F_k]: cada trayectoria se
  dibuja hasta el paso k. En la destacada, el segmento naranja es el rango condicional [A_k, B_k] en el que podía caer
  Z_k sabiendo X₁..X_{k−1}: su longitud es como mucho c_k, y eso es todo lo que usa Azuma-Hoeffding. Las líneas
  discontinuas son la banda del 95 % de Azuma, E f ± √(Σ_{j≤k} c_j² log(2/δ)/2). A la derecha, el histograma de Z_k.
*/

const N = DOOB_N;
const LOG2D = Math.log(40);

const MODES: { value: DoobKey; label: string }[] = [
  { value: 'bins', label: 'Cajas vacías' },
  { value: 'max', label: 'Máximo' },
  { value: 'mean', label: 'Media' },
];

const cOf = (key: DoobKey) => (key === 'mean' ? 1 / N : 1);

const NOTES: Record<DoobKey, string> = {
  bins: 'Cada bola cae en una caja ocupada o en una vacía: $Z_k$ solo puede tomar dos valores, separados por $(1 - 1/n)^{n-k} \\le 1$. Al principio el rango es estrecho porque aún quedan muchas bolas que «diluyen» el efecto de cada una.',
  max: 'El rango condicional es $[\\E\\max(M_{k-1}, Y), 1]$: enorme si el máximo actual es bajo, casi nulo en cuanto aparece un valor alto. Azuma solo ve $c_k = 1$ y su banda se sale de la escala.',
  mean: 'Para la media, cada $X_k$ desplaza $Z_k$ en $(X_k - 1/2)/n$: el rango condicional mide exactamente $c_k = 1/n$ en todos los pasos, y Azuma es Hoeffding.',
};

export default function DoobMartingaleReveal({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<DoobKey>('bins');
  const [seed, setSeed] = useState(1);
  const [hl, setHl] = useState(0);
  const stepper = useStepper(N + 1, { interval: 420, startAtEnd: true });
  const k = stepper.step;
  const [refA, wA] = useWidth<HTMLDivElement>(640, 260);

  const sim = useMemo(() => simulateDoob(key, seed), [key, seed]);
  const c = cOf(key);
  const ef = sim.z[0][0];

  // estadísticos en el paso k
  const zk = useMemo(() => sim.z.map((p) => p[k]), [sim, k]);
  const [, sdK] = meanSd(zk);
  let maxRange = 0;
  let maxJump = 0;
  if (k >= 1)
    for (let p = 0; p < DOOB_P; p++) {
      maxRange = Math.max(maxRange, sim.hi[p][k] - sim.lo[p][k]);
      maxJump = Math.max(maxJump, Math.abs(sim.z[p][k] - sim.z[p][k - 1]));
    }
  const azuma = (j: number) => Math.sqrt((j * c * c * LOG2D) / 2);

  /* ---------- escalas del abanico ---------- */
  let dLo = Infinity;
  let dHi = -Infinity;
  for (const p of sim.z)
    for (let j = 0; j <= N; j++) {
      dLo = Math.min(dLo, p[j]);
      dHi = Math.max(dHi, p[j]);
    }
  const dHalf = Math.max(ef - dLo, dHi - ef, 1e-6);
  const azN = azuma(N);
  const fitsAzuma = azN <= 2.5 * dHalf;
  const yHalf = (fitsAzuma ? Math.max(azN, dHalf) : dHalf) * 1.08;
  let yLo = ef - yHalf;
  let yHi = ef + yHalf;
  if (key === 'max') {
    yLo = dLo - 0.06 * (dHi - dLo);
    yHi = 1 + 0.04 * (1 - dLo);
  }
  const hA = narrow ? 270 : 320;
  const mA = { l: 44, r: 10, t: 16, b: 36 };
  const xHistW = narrow ? 5 : 6; // unidades de k reservadas para el histograma
  const sx = scaleOf(0, N + xHistW, mA.l, wA - mA.r);
  const sy = scaleOf(yLo, yHi, hA - mA.b, mA.t);
  const ks = Array.from({ length: k + 1 }, (_, j) => j);
  const allK = Array.from({ length: N + 1 }, (_, j) => j);

  // histograma vertical de Z_k a la derecha de k = n
  const HB = 18;
  const hcounts = new Array(HB).fill(0);
  for (const v of zk) {
    const b = Math.floor(((v - yLo) / (yHi - yLo)) * HB);
    if (b >= 0 && b < HB) hcounts[b]++;
  }
  const hcMax = Math.max(1, ...hcounts);

  /* ---------- tira superior: lo revelado ---------- */
  const hS = 62;
  const mS = { l: 12, r: 12 };
  const xp = sim.x[hl];
  const strip = () => {
    if (key === 'bins') {
      const cw = (wA - mS.l - mS.r) / N;
      const counts = new Array(N).fill(0);
      for (let j = 0; j < k; j++) counts[xp[j]]++;
      const last = k >= 1 ? xp[k - 1] : -1;
      return (
        <svg viewBox={`0 0 ${wA} ${hS}`} width={wA} height={hS} role="img" aria-label={en ? "Boxes of the highlighted path with revealed balls" : "Cajas de la trayectoria destacada con las bolas reveladas"} style={{ display: 'block', maxWidth: '100%' }}>
          {counts.map((cnt, j) => {
            const x = p2(mS.l + j * cw);
            const r = Math.max(1.6, Math.min(3.6, cw * 0.22));
            return (
              <g key={j}>
                <rect x={p2(x + 1)} y={6} width={p2(cw - 2)} height={hS - 22} rx={2} fill={cnt ? 'var(--viz-1)' : 'none'} fillOpacity={cnt ? 0.12 : 0} stroke={j === last ? 'var(--viz-5)' : 'var(--viz-axis)'} strokeWidth={j === last ? 2.2 : 1} />
                {Array.from({ length: Math.min(cnt, 5) }, (_, b) => (
                  <circle key={b} cx={p2(x + cw / 2)} cy={p2(hS - 20 - r - b * (2 * r + 1.2))} r={p2(r)} fill={j === last && b === Math.min(cnt, 5) - 1 ? 'var(--viz-5)' : 'var(--viz-1)'} />
                ))}
              </g>
            );
          })}
          <SvgText x={mS.l} y={hS - 3} size={10.5}>
            {`${k} ${en ? "of" : "de"} ${N} ${en ? "balls revealed · empty boxes" : "bolas reveladas · cajas vacías"}: ${counts.filter((v) => v === 0).length}`}
          </SvgText>
        </svg>
      );
    }
    const s = scaleOf(0, 1, mS.l + 4, wA - mS.r - 4);
    let agg = 0;
    for (let j = 0; j < k; j++) agg = key === 'max' ? Math.max(agg, xp[j]) : agg + xp[j];
    const marker = key === 'max' ? agg : k ? agg / k : NaN;
    return (
      <svg viewBox={`0 0 ${wA} ${hS}`} width={wA} height={hS} role="img" aria-label={en ? "Revealed values of the highlighted path on the interval from 0 to 1" : "Valores revelados de la trayectoria destacada en el intervalo de 0 a 1"} style={{ display: 'block', maxWidth: '100%' }}>
        <line x1={s(0)} x2={s(1)} y1={28} y2={28} stroke="var(--viz-axis)" strokeWidth={1.25} />
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={s(t)} x2={s(t)} y1={24} y2={32} stroke="var(--viz-axis)" strokeWidth={1} />
            <SvgText x={s(t)} y={45} anchor="middle" size={10} weight={500}>
              {String(t)}
            </SvgText>
          </g>
        ))}
        {Array.from({ length: k }, (_, j) => (
          <circle key={j} cx={s(xp[j])} cy={28} r={j === k - 1 ? 5 : 3.4} fill={j === k - 1 ? 'var(--viz-5)' : 'var(--viz-1)'} fillOpacity={j === k - 1 ? 1 : 0.6} />
        ))}
        {k > 0 && <line x1={s(marker)} x2={s(marker)} y1={10} y2={36} stroke="var(--viz-2)" strokeWidth={2.2} />}
        <SvgText x={mS.l} y={hS - 3} size={10.5}>
          {k === 0 ? (en ? "Nothing has been revealed yet" : 'Aún no se ha revelado nada') : `${k} ${en ? "of" : "de"} ${N} ${en ? "values revealed" : "valores revelados"} · ${key === 'max' ? (en ? 'maximum' : 'máximo') : (en ? 'mean' : 'media')} ${en ? "so far" : "hasta ahora"}: ${num(marker, 3)}`}
        </SvgText>
      </svg>
    );
  };

  const reset = () => {
    setKey('bins');
    setHl(0);
    stepper.setPlaying(false);
    stepper.setStep(N);
  };

  const hlPath = sim.z[hl];

  const notesEn: Record<DoobKey, string> = {
    bins: 'Each ball enters an occupied or empty box: $Z_k$ has only two possible values, separated by $(1 - 1/n)^{n-k} \\le 1$. Initially the range is narrow because many balls remain to dilute each effect.',
    max: 'The conditional range is $[\\E\\max(M_{k-1}, Y), 1]$: huge when the current maximum is low, almost zero once a high value appears. Azuma only sees $c_k = 1$ and its band exceeds the scale.',
    mean: 'For the mean, each $X_k$ shifts $Z_k$ by $(X_k - 1/2)/n$: the conditional range has length exactly $c_k = 1/n$ at every step, and Azuma becomes Hoeffding.',
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press play and watch the fan open step by step; the orange segment is all Azuma knows about each step. Switch to the maximum: possible steps are large, actual steps almost zero." : "Pulsa reproducir y mira cómo el abanico se abre paso a paso; el segmento naranja es lo único que Azuma sabe de cada paso. Cambia al máximo: los pasos posibles son grandes, los reales casi nulos."}
      controls={
        <>
          <Segmented label={en ? "Function f" : "Función f"} value={key} options={en ? MODES.map((o) => ({ ...o, label: ({ bins: "Empty boxes", max: "Maximum", mean: "Mean" } as Record<DoobKey, string>)[o.value] })) : MODES} onChange={setKey} />
          <Player locale={localeOverride} stepper={stepper} label={(s) => `k = ${s}`} />
          <Button onClick={() => setHl((h) => (h + 1) % DOOB_P)}>{en ? "Highlight another path" : "Destacar otra trayectoria"}</Button>
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New" : "Otras"} {DOOB_P} {en ? "paths" : "trayectorias"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$\E f = Z_0$" value={sig(ef, 4)} />
          <Readout label={en ? "$Z_k$ of the highlighted path" : "$Z_k$ de la trayectoria destacada"} value={sig(hlPath[k], 4)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Actual spread of $Z_k$ (100 paths)" : "Dispersión real de $Z_k$ (100 trayectorias)"} value={sig(sdK)} color="var(--viz-1)" />
          <Readout label={en ? "Azuma scale $\\tfrac12\\sqrt{\\sum_{j \\le k} c_j^2}$" : "Escala de Azuma $\\tfrac12\\sqrt{\\sum_{j \\le k} c_j^2}$"} value={sig(Math.sqrt(k) * c / 2)} color="var(--viz-2)" />
          <Readout label={en ? "Largest conditional range $B_k - A_k$ at step $k$" : "Mayor rango condicional $B_k - A_k$ en el paso $k$"} value={k ? `${sig(maxRange)} ≤ cₖ = ${sig(c)}` : '…'} />
          <Readout label={en ? "Largest actual jump $\\abs{D_k}$ at step $k$" : "Mayor salto real $\\abs{D_k}$ en el paso $k$"} value={k ? sig(maxJump) : '…'} />
          <Callout tone="info">
            <RichText text={en ? notesEn[key] : NOTES[key]} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={key === 'bins' ? `${en ? "Revealed" : "Lo revelado"}: ${N} ${en ? "balls in" : "bolas en"} ${N} ${en ? "boxes (highlighted path)" : "cajas (trayectoria destacada)"}` : `${en ? "Revealed" : "Lo revelado"}: $X_1, \\dots, X_k$ ${en ? "uniform on" : "uniformes en"} $[0, 1]$ ${en ? "(highlighted path)" : "(trayectoria destacada)"}`} />
        </div>
        <div ref={refA} style={{ minWidth: 0 }}>
          {strip()}
          <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
            <RichText text={en ? "Doob martingale $Z_k = \\E[f \\mid X_1, \\dots, X_k]$, from $\\E f$ to $f$" : "La martingala de Doob $Z_k = \\E[f \\mid X_1, \\dots, X_k]$, de $\\E f$ a $f$"} />
          </div>
          <Frame width={wA} height={hA} m={mA} sx={sx} sy={sy} xTicks={linearTicks(0, N, narrow ? 3 : 6)} yTicks={linearTicks(yLo, yHi, 5)} xLabel={en ? "revealed variables k" : "variables reveladas k"} ariaLabel={en ? "Doob martingale paths with Azuma band" : "Trayectorias de la martingala de Doob con la banda de Azuma"}>
            <rect x={sx(N + 0.5)} y={mA.t} width={p2(sx(N + xHistW) - sx(N + 0.5))} height={hA - mA.t - mA.b} fill="var(--viz-surface)" />
            <line x1={sx(0)} x2={sx(N)} y1={sy(ef)} y2={sy(ef)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="3 3" />
            {fitsAzuma && <path d={linePath(allK, allK.map((j) => ef + azuma(j)), sx, sy)} fill="none" stroke="var(--viz-2)" strokeWidth={1.8} strokeDasharray="6 4" />}
            {fitsAzuma && <path d={linePath(allK, allK.map((j) => ef - azuma(j)), sx, sy)} fill="none" stroke="var(--viz-2)" strokeWidth={1.8} strokeDasharray="6 4" />}
            {sim.z.map((p, i) =>
              i === hl ? null : <path key={i} d={linePath(ks, ks.map((j) => p[j]), sx, sy)} fill="none" stroke="var(--viz-1)" strokeWidth={1} strokeOpacity={0.28} />,
            )}
            <path d={linePath(ks, ks.map((j) => hlPath[j]), sx, sy)} fill="none" stroke="var(--viz-5)" strokeWidth={2.6} />
            {k >= 1 && (
              <g>
                <line x1={sx(k)} x2={sx(k)} y1={sy(sim.hi[hl][k])} y2={sy(sim.lo[hl][k])} stroke="var(--viz-2)" strokeWidth={4} strokeOpacity={0.85} strokeLinecap="round" />
                <line x1={sx(k) - 6} x2={sx(k) + 6} y1={sy(sim.hi[hl][k])} y2={sy(sim.hi[hl][k])} stroke="var(--viz-2)" strokeWidth={2} />
                <line x1={sx(k) - 6} x2={sx(k) + 6} y1={sy(sim.lo[hl][k])} y2={sy(sim.lo[hl][k])} stroke="var(--viz-2)" strokeWidth={2} />
              </g>
            )}
            <circle cx={sx(k)} cy={sy(hlPath[k])} r={4.6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            {hcounts.map((cnt, b) => {
              if (!cnt) return null;
              const yb0 = sy(yLo + ((yHi - yLo) * b) / HB);
              const yb1 = sy(yLo + ((yHi - yLo) * (b + 1)) / HB);
              const x0 = sx(N + 0.7);
              const len = ((sx(N + xHistW) - x0) * cnt) / hcMax;
              return <rect key={b} x={x0} y={p2(yb1 + 0.5)} width={p2(len)} height={Math.max(0.5, p2(yb0 - yb1 - 1))} fill="var(--viz-1)" opacity={0.7} />;
            })}
            {!fitsAzuma && (
              <SvgText x={sx(N / 2)} y={hA - mA.b - 10} anchor="middle" color="var(--viz-2)">
                {`${en ? "Azuma band" : "banda de Azuma"}: ±${sig(azN)} ${en ? "at" : "en"} k = ${N}, ${en ? "off scale" : "fuera de escala"}`}
              </SvgText>
            )}
          </Frame>
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: (en ? "paths of $Z_k$" : 'trayectorias de $Z_k$'), color: 'var(--viz-1)', kind: 'line' },
              { label: (en ? "highlighted path" : 'trayectoria destacada'), color: 'var(--viz-5)', kind: 'line' },
              { label: (en ? "conditional range of $Z_k$: $Z_{k-1} + [A_k, B_k]$, length $\\le c_k$" : 'rango condicional de $Z_k$: $Z_{k-1} + [A_k, B_k]$, longitud $\\le c_k$'), color: 'var(--viz-2)', kind: 'line' },
              { label: (en ? "Azuma 95% band" : 'banda del 95 % de Azuma'), color: 'var(--viz-2)', kind: 'dash' },
              { label: (en ? "histogram of $Z_k$ (right)" : 'histograma de $Z_k$ (a la derecha)'), color: 'var(--viz-1)', kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
