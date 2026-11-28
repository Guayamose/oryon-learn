import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Player, Legend, Callout, RichText, useStepper, useWidth, useNarrow, r2 } from '@/widgets/kit';
import { useReducedMotion } from './lib';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 1 de m01-l05: fichas de dominó que caen o se detienen.
  Pregunta: ¿qué garantizan exactamente el caso base y el paso inductivo, y qué pasa si falla uno de los dos?
  Tres modos:
  - Esquema: P(0), P(1), ... como fichas. El caso base empuja la primera; cada enlace demostrado P(n) ⇒ P(n+1)
    transmite la caída. El lector rompe enlaces pulsando en los huecos y ve dónde se detiene la cadena.
  - 2ⁿ > n²: el paso general solo se demuestra para n ≥ 3, y P(3), P(4) son falsos. El lector elige el caso base y
    descubre que tiene que estar donde el paso ya funciona y el enunciado ya es cierto (n₀ = 5).
  - Caballos: la falsa prueba de que todos los caballos son del mismo color. Los conjuntos A = {1..n} y B = {2..n+1}
    se solapan en n − 1 caballos; con n + 1 = 2 el solapamiento es vacío y el enlace P(1) ⇒ P(2) se rompe.
*/

type Mode = 'esquema' | 'potencias' | 'caballos';
const N = 14;
const FALLEN = 'var(--viz-1)';
const BROKEN = 'var(--viz-8)';
const OK = 'var(--viz-3)';

const HORSE_COLORS = ['var(--viz-2)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-1)', 'var(--viz-8)'];
const setLabel = (lo: number, hi: number) => (lo === hi ? `{${lo}}` : hi === lo + 1 ? `{${lo}, ${hi}}` : `{${lo}, …, ${hi}}`);

const pow2Gt = (n: number) => 2 ** n > n * n;
/** el paso «2ⁿ > n² ⇒ 2ⁿ⁺¹ > (n+1)²» tiene demostración general (2ⁿ⁺¹ > 2n² ≥ (n+1)²) solo si n ≥ 3 */
const pow2StepProven = (n: number) => n >= 3;

export default function DominoChain({ initialMode = 'esquema', locale = 'es' }: { initialMode?: Mode; locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [base, setBase] = useState(true);
  const [broken, setBroken] = useState<boolean[]>(() => Array.from({ length: N - 1 }, (_, i) => i === 8));
  const [n0, setN0] = useState(0);
  const [horses, setHorses] = useState(2);
  const reduced = useReducedMotion();
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);

  // índice de ficha i ↔ valor de n
  const nOf = (i: number) => (mode === 'caballos' ? i + 1 : i);
  const startIdx = mode === 'potencias' ? n0 : 0;
  const startsTrue = mode === 'esquema' ? base : mode === 'potencias' ? pow2Gt(n0) : true;
  const linkOk = (i: number) => {
    // enlace entre la ficha i y la i + 1
    if (mode === 'esquema') return !broken[i];
    if (mode === 'potencias') return pow2StepProven(nOf(i));
    return nOf(i) >= 2; // caballos: P(n) ⇒ P(n+1) solo funciona si n ≥ 2
  };
  /** última ficha que cae (índice) o −1 */
  const lastIdx = useMemo(() => {
    if (!startsTrue) return -1;
    let j = startIdx;
    while (j < N - 1 && linkOk(j)) j++;
    return j;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, base, broken, n0, startsTrue, startIdx]);

  const fallCount = lastIdx < 0 ? 0 : lastIdx - startIdx + 1;
  const stepper = useStepper(N + 1, { interval: 260, startAtEnd: true });
  const t = stepper.step;
  // fichas que ya han caído en el instante t
  const fallenUpTo = lastIdx < 0 ? -1 : Math.min(lastIdx, startIdx + t - 1);

  // al cambiar el escenario se muestra el resultado final; «reproducir» vuelve a empezar desde las fichas en pie
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(N);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, base, broken, n0, horses]);

  // geometría
  const W = Math.max(280, width);
  const slot = W / N;
  const dw = r2(Math.min(14, slot * 0.36));
  const dh = r2(Math.min(64, slot * 1.9));
  const top = 30;
  const groundY = top + dh;
  const H = mode === 'potencias' ? groundY + 58 : mode === 'caballos' ? groundY + 150 : groundY + 34;
  const cx = (i: number) => r2(slot * (i + 0.5));
  // ángulo al que una ficha caída queda apoyada en la siguiente
  const lean = r2((Math.asin(Math.min(1, (slot - dw) / dh)) * 180) / Math.PI);

  const toggleLink = (i: number) => {
    if (mode !== 'esquema') return;
    setBroken((b) => b.map((v, j) => (j === i ? !v : v)));
  };

  const firstUnproven = lastIdx < 0 ? startIdx : lastIdx + 1;

  // textos
  let status: { tone: 'good' | 'warn' | 'info'; text: string } | null = null;
  if (mode === 'esquema') {
    if (!base) status = { tone: 'warn', text: 'Sin caso base nadie empuja la primera ficha: los pasos demostrados no prueban nada. (Todos los enlaces $P(n) \\Rightarrow P(n+1)$ de «$n = n + 1$» son ciertos, y el enunciado es falso.)' };
    else if (lastIdx < N - 1) status = { tone: 'warn', text: `La cadena se detiene en $P(${lastIdx})$: no hay demostración de $P(${lastIdx + 1})$ ni de nada posterior, aunque pueda ser cierto. Comprobar muchos casos tampoco basta: $n^2 + n + 41$ es primo para $0 \\le n \\le 39$ y compuesto para $n = 40$.` };
    else status = { tone: 'good', text: 'Caso base y todos los pasos: caen todas las fichas. Con infinitas fichas, eso es exactamente el principio de inducción.' };
  } else if (mode === 'potencias') {
    if (!pow2Gt(n0)) status = { tone: 'warn', text: `El caso base es falso: $2^{${n0}} = ${2 ** n0} \\not> ${n0 * n0} = ${n0}^2$. La primera ficha ni siquiera está en pie para empujarla.` };
    else if (n0 < 3) status = { tone: 'warn', text: `$P(${n0})$ es cierto, pero el argumento del paso ($2^{n+1} > 2n^2 \\ge (n+1)^2$) solo vale si $n \\ge 3$. La cadena se detiene en $P(${lastIdx})$.` };
    else status = { tone: 'good', text: `Caso base cierto y paso válido para todo $n \\ge ${n0}$: queda demostrado $2^n > n^2$ para todo $n \\ge ${n0}$.${n0 > 5 ? ' (Con $n_0 = 5$ demuestras más.)' : ''}` };
  } else {
    if (horses === 2) status = { tone: 'warn', text: 'Con $n + 1 = 2$, $A = \\{1\\}$ y $B = \\{2\\}$ no comparten ningún caballo: nada obliga a que el 1 y el 2 tengan el mismo color. El enlace $P(1) \\Rightarrow P(2)$ es falso y la cadena se detiene en $P(1)$: no cae ninguna ficha más.' };
    else status = { tone: 'info', text: `Con $n + 1 = ${horses}$ el argumento funciona: $A \\cap B$ tiene ${horses - 2} caballo${horses - 2 === 1 ? '' : 's'} que transmite${horses - 2 === 1 ? '' : 'n'} el color. Pero este enlace solo sirve si ya cayó $P(${horses - 1})$, y la cadena se rompió antes, en $P(1) \\Rightarrow P(2)$.` };
  }

  if (en) {
    if (mode === 'esquema') {
      if (!base) status = { tone: 'warn', text: 'Without a base case no one pushes the first domino: proved steps prove nothing. (All links $P(n) \\Rightarrow P(n+1)$ for “$n = n + 1$” are true, but the statement is false.)' };
      else if (lastIdx < N - 1) status = { tone: 'warn', text: `The chain stops at $P(${lastIdx})$: there is no proof of $P(${lastIdx + 1})$ or any subsequent case, even if it may be true. Checking many cases is not enough either: $n^2 + n + 41$ is prime for $0 \\le n \\le 39$ and composite for $n = 40$.` };
      else status = { tone: 'good', text: 'The base case and all steps hold: all dominoes fall. With infinitely many dominoes, that is exactly the induction principle.' };
    } else if (mode === 'potencias') {
      if (!pow2Gt(n0)) status = { tone: 'warn', text: `The base case is false: $2^{${n0}} = ${2 ** n0} \\not> ${n0 * n0} = ${n0}^2$. The first domino is not even standing to be pushed.` };
      else if (n0 < 3) status = { tone: 'warn', text: `$P(${n0})$ is true, but the step argument ($2^{n+1} > 2n^2 \\ge (n+1)^2$) only applies if $n \\ge 3$. The chain stops at $P(${lastIdx})$.` };
      else status = { tone: 'good', text: `The base case is true and the step valid for every $n \\ge ${n0}$: this proves $2^n > n^2$ for all $n \\ge ${n0}$.${n0 > 5 ? ' (With $n_0 = 5$ you prove more.)' : ''}` };
    } else if (horses === 2) status = { tone: 'warn', text: 'With $n + 1 = 2$, $A = \\{1\\}$ and $B = \\{2\\}$ share no horse: nothing forces horses 1 and 2 to have the same color. The link $P(1) \\Rightarrow P(2)$ is false and the chain stops at $P(1)$: no other domino falls.' };
    else status = { tone: 'info', text: `With $n + 1 = ${horses}$ the argument works: $A \\cap B$ has ${horses - 2} horse${horses - 2 === 1 ? '' : 's'} that transmit${horses - 2 === 1 ? 's' : ''} the color. But this link only works if $P(${horses - 1})$ has already fallen, and the chain broke earlier, at $P(1) \\Rightarrow P(2)$.` };
  }

  const onReset = () => {
    setMode(initialMode);
    setBase(true);
    setBroken(Array.from({ length: N - 1 }, (_, i) => i === 8));
    setN0(0);
    setHorses(2);
  };

  // caballos: geometría de la fila
  const hm = horses;
  const hSlot = Math.min(76, (W - 24) / hm);
  const hx = (j: number) => r2(W / 2 + (j - (hm - 1) / 2) * hSlot);
  const hy = groundY + 82;
  const hr = r2(Math.min(20, hSlot * 0.3));

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={onReset}
      hint={en ? (mode === 'esquema' ? 'Select the gap between dominoes to break or repair that step, then play the fall.' : mode === 'potencias' ? 'Move the base case $n_0$ and play: where must the chain start?' : 'Change the number of horses and inspect the overlap of $A$ and $B$.') : mode === 'esquema' ? 'Pulsa en el hueco entre dos fichas para romper o reparar ese paso y reproduce la caída.' : mode === 'potencias' ? 'Mueve el caso base $n_0$ y reproduce: ¿dónde tiene que empezar la cadena?' : 'Cambia el número de caballos y mira el solapamiento de $A$ y $B$.'}
      controls={
        <>
          <Segmented
            label={en ? 'Scenario' : 'Escenario'}
            options={[
              { value: 'esquema', label: en ? 'Diagram' : 'Esquema' },
              { value: 'potencias', label: '$2^n > n^2$' },
              { value: 'caballos', label: en ? 'Horses' : 'Caballos' },
            ]}
            value={mode}
            onChange={(v) => setMode(v as Mode)}
          />
          {mode === 'esquema' && <Toggle label={en ? 'Base case $P(0)$ proved' : 'Caso base $P(0)$ demostrado'} checked={base} onChange={setBase} />}
          {mode === 'potencias' && <Slider label={en ? 'Base case $n_0$' : 'Caso base $n_0$'} value={n0} min={0} max={9} step={1} onChange={setN0} format={(v) => String(v)} color={FALLEN} />}
          {mode === 'caballos' && <Slider label={en ? 'Horses $n + 1$' : 'Caballos $n + 1$'} value={horses} min={2} max={7} step={1} onChange={setHorses} format={(v) => String(v)} color={FALLEN} />}
          <Player locale={locale} stepper={stepper} label={(s) => (s === 0 ? (en ? 'standing' : 'en pie') : `t = ${s}`)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Falling dominoes' : 'Fichas que caen'} value={fallCount === 0 ? (en ? 'none' : 'ninguna') : fallCount === 1 ? `${en ? 'only' : 'solo'} P(${nOf(startIdx)})` : `${fallCount}, ${en ? 'from' : 'de'} P(${nOf(startIdx)}) ${en ? 'to' : 'a'} P(${nOf(lastIdx)})`} emphasis />
          <Readout label={en ? 'First unproved case' : 'Primer caso sin demostrar'} value={firstUnproven >= N ? (en ? 'none (on screen)' : 'ninguno (en pantalla)') : `P(${nOf(firstUnproven)})`} />
          {mode === 'potencias' && <Readout label={`$P(n_0)$: $2^{${n0}}$ ${en ? 'versus' : 'frente a'} $${n0}^2$`} value={`${2 ** n0} ${pow2Gt(n0) ? '>' : '≤'} ${n0 * n0}`} />}
          {mode === 'potencias' && <Readout label={en ? 'Below each domino' : 'Bajo cada ficha'} value={en ? '2ⁿ, n² and whether P(n) is true' : '2ⁿ, n² y si P(n) es cierto'} />}
          {mode === 'caballos' && <Readout label="$|A \cap B|$" value={String(horses - 2)} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Row of dominoes representing cases P(n)' : 'Fila de fichas de dominó que representan los casos P(n)'} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
          {/* suelo */}
          <line x1={0} y1={groundY} x2={W} y2={groundY} stroke="var(--line-strong)" strokeWidth={1.25} />
          {/* enlaces (huecos entre fichas) */}
          {Array.from({ length: N - 1 }, (_, i) => {
            const x = r2(slot * (i + 1));
            const ok = linkOk(i);
            return (
              <g key={`l${i}`} onClick={() => toggleLink(i)} style={{ cursor: mode === 'esquema' ? 'pointer' : 'default' }}>
                <rect x={r2(x - slot / 2 + dw / 2 + 1)} y={top - 22} width={r2(Math.max(4, slot - dw - 2))} height={dh + 26} fill="transparent" />
                {ok ? (
                  <path d={`M ${r2(x - slot * 0.22)} ${top - 8} Q ${x} ${top - 18} ${r2(x + slot * 0.22)} ${top - 8}`} fill="none" stroke={OK} strokeWidth={1.75} />
                ) : (
                  <g>
                    <path d={`M ${r2(x - slot * 0.22)} ${top - 8} Q ${x} ${top - 18} ${r2(x + slot * 0.22)} ${top - 8}`} fill="none" stroke={BROKEN} strokeWidth={1.75} strokeDasharray="3 3" />
                    <g stroke={BROKEN} strokeWidth={1.75} strokeLinecap="round">
                      <line x1={r2(x - 3.5)} y1={top - 17} x2={r2(x + 3.5)} y2={top - 10} />
                      <line x1={r2(x + 3.5)} y1={top - 17} x2={r2(x - 3.5)} y2={top - 10} />
                    </g>
                  </g>
                )}
              </g>
            );
          })}
          {/* fichas */}
          {Array.from({ length: N }, (_, i) => {
            const n = nOf(i);
            const fallen = i >= startIdx && i <= fallenUpTo;
            const isBaseFallen = i === startIdx && fallen;
            const truth = mode === 'potencias' ? pow2Gt(n) : null;
            const angle = fallen ? lean : 0;
            const x0 = r2(cx(i) - dw / 2);
            return (
              <g key={`d${i}`}>
                <g
                  opacity={i < startIdx && mode === 'potencias' ? 0.45 : 1}
                  style={{
                    transformBox: 'fill-box',
                    transformOrigin: 'right bottom',
                    transform: `rotate(${angle}deg)`,
                    transition: reduced ? 'none' : 'transform 240ms cubic-bezier(0.55, 0, 0.9, 0.45)',
                  }}
                >
                  <rect
                    x={x0}
                    y={top}
                    width={dw}
                    height={dh}
                    rx={2.5}
                    fill={fallen ? FALLEN : 'var(--surface-2)'}
                    stroke={fallen ? FALLEN : i < startIdx && mode === 'potencias' ? 'var(--line)' : 'var(--ink-3)'}
                    strokeWidth={1.25}
                    style={{ transition: reduced ? 'none' : 'fill 200ms' }}
                  />
                  <line x1={r2(x0 + 2)} x2={r2(x0 + dw - 2)} y1={r2(top + dh / 2)} y2={r2(top + dh / 2)} stroke={fallen ? 'var(--viz-surface)' : 'var(--ink-3)'} strokeWidth={1} />
                  <circle cx={cx(i)} cy={r2(top + dh / 4)} r={r2(Math.max(1.2, dw * 0.13))} fill={fallen ? 'var(--viz-surface)' : 'var(--ink-3)'} />
                  <circle cx={cx(i)} cy={r2(top + (3 * dh) / 4)} r={r2(Math.max(1.2, dw * 0.13))} fill={fallen ? 'var(--viz-surface)' : 'var(--ink-3)'} />
                </g>
                <text x={cx(i)} y={groundY + 16} textAnchor="middle" fontSize={narrow ? 9.5 : 11} fill={i === startIdx ? 'var(--ink)' : 'var(--ink-2)'} fontWeight={i === startIdx ? 700 : 400} style={{ fontFamily: 'var(--font-mono)' }}>
                  {narrow ? n : `P(${n})`}
                </text>
                {mode === 'potencias' && (
                  <>
                    <text x={cx(i)} y={groundY + 32} textAnchor="middle" fontSize={narrow ? 8.5 : 10} fill="var(--ink-2)" style={{ fontFamily: 'var(--font-mono)' }}>
                      {narrow ? (2 ** n > 999 ? '' : 2 ** n) : `${2 ** n}`}
                    </text>
                    <text x={cx(i)} y={groundY + 44} textAnchor="middle" fontSize={narrow ? 8.5 : 10} fill="var(--ink-2)" style={{ fontFamily: 'var(--font-mono)' }}>
                      {narrow ? (2 ** n > 999 ? '' : n * n) : `${n * n}`}
                    </text>
                    <text x={cx(i)} y={groundY + 56} textAnchor="middle" fontSize={11} fontWeight={700} fill={truth ? 'var(--success-ink)' : 'var(--danger-ink)'}>
                      {truth ? '✓' : '✗'}
                    </text>
                  </>
                )}
                {isBaseFallen && t === 1 && !reduced && (
                  <path d={`M ${r2(x0 - 16)} ${top + dh * 0.3} l 10 0 m -4 -4 l 4 4 l -4 4`} fill="none" stroke="var(--ink)" strokeWidth={1.5} />
                )}
              </g>
            );
          })}
          {/* caballos */}
          {mode === 'caballos' && (
            <g>
              {/* A = {1..n} arriba, B = {2..n+1} abajo */}
              {(() => {
                const aL = r2(hx(0) - hr - 6);
                const aR = r2(hx(hm - 2) + hr + 6);
                const bL = r2(hx(1) - hr - 6);
                const bR = r2(hx(hm - 1) + hr + 6);
                const yA = hy - hr - 14;
                const yB = hy + hr + 14;
                const overlap = hm > 2;
                return (
                  <>
                    {overlap && (
                      <rect x={r2(hx(1) - hr - 4)} y={r2(hy - hr - 6)} width={r2(hx(hm - 2) - hx(1) + 2 * hr + 8)} height={r2(2 * hr + 12)} rx={8} fill="var(--viz-3)" fillOpacity={0.18} stroke="var(--viz-3)" strokeDasharray="4 3" />
                    )}
                    <path d={`M ${aL} ${yA + 6} L ${aL} ${yA} L ${aR} ${yA} L ${aR} ${yA + 6}`} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
                    <text x={r2((aL + aR) / 2)} y={yA - 6} textAnchor="middle" fontSize={12} fill="var(--ink)">
                      A = {setLabel(1, hm - 1)}
                    </text>
                    <path d={`M ${bL} ${yB - 6} L ${bL} ${yB} L ${bR} ${yB} L ${bR} ${yB - 6}`} fill="none" stroke="var(--viz-2)" strokeWidth={2} />
                    <text x={r2((bL + bR) / 2)} y={yB + 16} textAnchor="middle" fontSize={12} fill="var(--ink)">
                      B = {setLabel(2, hm)}
                    </text>
                  </>
                );
              })()}
              {Array.from({ length: hm }, (_, j) => (
                <g key={`h${j}`}>
                  <circle cx={hx(j)} cy={hy} r={hr} fill={HORSE_COLORS[j]} fillOpacity={0.28} stroke={HORSE_COLORS[j]} strokeWidth={2} />
                  <text x={hx(j)} y={hy + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={600} fill="var(--ink)">
                    {j + 1}
                  </text>
                </g>
              ))}
            </g>
          )}
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'fallen domino: $P(n)$ proved' : 'ficha caída: $P(n)$ demostrado', color: FALLEN, kind: 'area' },
            { label: en ? 'step $P(n) \\Rightarrow P(n+1)$ proved' : 'paso $P(n) \\Rightarrow P(n+1)$ demostrado', color: OK, kind: 'line' },
            { label: en ? 'unproved step' : 'paso sin demostrar', color: BROKEN, kind: 'dash' },
            ...(mode === 'caballos' ? [{ label: '$A \\cap B$', color: 'var(--viz-3)', kind: 'area' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
