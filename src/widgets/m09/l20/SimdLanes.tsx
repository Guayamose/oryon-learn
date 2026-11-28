import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, rng, num, pct, r2 } from '@/widgets/kit';

/*
  Interactivo 1 de m09-l20: carriles SIMD.
  Pregunta: ¿qué gana un bucle al ejecutarse con registros AVX2 y qué se lo impide?
  Modelo explícito: cada «instrucción» es una iteración del cuerpo del bucle. Con W carriles, el bucle vectorial hace
  floor(n/W) iteraciones completas y el resto (n mod W elementos) o bien un bucle escalar de resto o bien una iteración
  con máscara. Con una rama, la versión vectorial calcula la raíz en todos los carriles y una máscara elige el resultado
  (trabajo desperdiciado en los carriles cuya condición es falsa). Con una dependencia de distancia 1, cada carril
  necesitaría el resultado del anterior en la misma instrucción: el bucle no se vectoriza y queda escalar.
  Los valores x_i salen de rng(3) del kit, uniformes en [−1, 1].
*/

type Kernel = 'axpy' | 'branch' | 'rec';
type Mode = '1' | '4' | '8';
type Tail = 'scalar' | 'mask';
type Kind = 'vec' | 'mask' | 'scalar';
interface Instr {
  lanes: number[]; // índices de elemento activos
  kind: Kind;
}

const KERNELS: Record<Kernel, { label: string; body: string }> = {
  axpy: { label: 'y = 2x + 1', body: 'y[i] = 2*x[i] + 1' },
  branch: { label: 'Con rama', body: 'y[i] = sqrt(x[i]) if x[i] > t else 0' },
  rec: { label: 'Dependencia', body: 'y[i] = a*y[i-1] + x[i]' },
};

const COLORS: Record<Kind, string> = { vec: 'var(--viz-1)', mask: 'var(--viz-7)', scalar: 'var(--viz-2)' };

function buildInstrs(n: number, W: number, tail: Tail, kernel: Kernel): Instr[] {
  const out: Instr[] = [];
  if (W === 1 || kernel === 'rec') {
    for (let i = 0; i < n; i++) out.push({ lanes: [i], kind: 'scalar' });
    return out;
  }
  const full = Math.floor(n / W);
  for (let b = 0; b < full; b++) out.push({ lanes: Array.from({ length: W }, (_, j) => b * W + j), kind: 'vec' });
  const r = n - full * W;
  if (r > 0) {
    if (tail === 'mask') out.push({ lanes: Array.from({ length: r }, (_, j) => full * W + j), kind: 'mask' });
    else for (let j = 0; j < r; j++) out.push({ lanes: [full * W + j], kind: 'scalar' });
  }
  return out;
}

const XS = (() => {
  const g = rng(3);
  return Array.from({ length: 40 }, () => 2 * g.uniform() - 1);
})();

export default function SimdLanes({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [kernel, setKernel] = useState<Kernel>('branch');
  const [mode, setMode] = useState<Mode>('8');
  const [n, setN] = useState(21);
  const [tail, setTail] = useState<Tail>('scalar');
  const [thr, setThr] = useState(0);
  const W = Number(mode);
  const instrs = useMemo(() => buildInstrs(n, W, tail, kernel), [n, W, tail, kernel]);
  const stepper = useStepper(instrs.length, { interval: 650, startAtEnd: true });
  const s = Math.min(stepper.step, instrs.length - 1);
  const cur = instrs[s];
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620);

  const vectorized = W > 1 && kernel !== 'rec';
  const cond = (i: number) => kernel !== 'branch' || XS[i] > thr;
  const owner = useMemo(() => {
    const o: number[] = Array(n).fill(-1);
    instrs.forEach((ins, k) => ins.lanes.forEach((i) => (o[i] = k)));
    return o;
  }, [instrs, n]);

  // contabilidad del modelo
  const vecInstrs = instrs.filter((i) => i.kind !== 'scalar').length;
  const scalarInstrs = instrs.length - vecInstrs;
  const trueCount = Array.from({ length: n }, (_, i) => i).filter(cond).length;
  // trabajo útil de la raíz: solo los elementos cuya condición es cierta; en escalar, solo se calcula si lo es
  const usefulOps = kernel === 'branch' ? trueCount : n;
  const sqrtSlots = kernel === 'branch' ? vecInstrs * W + instrs.filter((i) => i.kind === 'scalar' && cond(i.lanes[0])).length : instrs.length * W;
  const util = usefulOps / Math.max(1, sqrtSlots);

  // geometría
  const cols = 8;
  const rows = Math.ceil(n / cols);
  const cell = Math.min(52, Math.floor((Math.max(260, width) - 8) / cols));
  const gx = (i: number) => r2(4 + (i % cols) * cell);
  const gy = (i: number) => r2(22 + Math.floor(i / cols) * (cell + 6));
  const H = 22 + rows * (cell + 6) + 4;
  const showVals = cell >= 40;

  const laneW = Math.min(64, Math.floor((Math.max(260, width) - 8) / 8));
  const regH = 74;

  const code = (() => {
    const body = KERNELS[kernel].body;
    if (!vectorized) {
      return [`for i in range(${kernel === 'rec' ? 1 : 0}, n):  # ${kernel === 'rec' && W > 1 ? 'no se vectoriza: ' : ''}${n} iteraciones escalares`, `    ${body}`];
    }
    const full = Math.floor(n / W);
    const r = n - full * W;
    const lines = [`for i in range(0, ${full * W}, ${W}):  # ${full} iteraciones de ${W} carriles`, `    ${body.replace(/\[i\]/g, `[i:i+${W}]`)}`];
    if (r > 0 && tail === 'scalar') lines.push(`for i in range(${full * W}, ${n}):  # resto: ${r} escalares`, `    ${body}`);
    if (r > 0 && tail === 'mask') lines.push(`m = carriles < ${r}  # resto con máscara`, `    ${body.replace(/\[i\]/g, `[${full * W}:${full * W + W}]`)}  (solo donde m)`);
    return lines;
  })();

  const reset = () => {
    setKernel('branch');
    setMode('8');
    setN(21);
    setTail('scalar');
    setThr(0);
    stepper.setStep(Math.max(0, buildInstrs(21, 8, 'scalar', 'branch').length - 1));
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Reproduce la ejecución instrucción a instrucción. Cambia la longitud a un múltiplo de 8 y desaparece el resto; sube el umbral y crece el trabajo tirado.", "Play the execution instruction by instruction. Change the length to a multiple of 8 and the tail disappears; raise the threshold and wasted work increases.")}
      controls={
        <>
          <Segmented label={tr("Bucle", "Loop")} value={kernel} options={(Object.keys(KERNELS) as Kernel[]).map((k) => ({ value: k, label: locale === 'en' ? (k === 'branch' ? 'With branch' : k === 'rec' ? 'Dependency' : KERNELS[k].label) : KERNELS[k].label }))} onChange={setKernel} />
          <Segmented
            label={tr("Registros", "Registers")}
            value={mode}
            options={[
              { value: '1', label: tr("Escalar", "Scalar") },
              { value: '4', label: 'AVX2 · 4 f64' },
              { value: '8', label: 'AVX2 · 8 f32' },
            ]}
            onChange={setMode}
          />
          <Slider label={tr("Longitud $n$", "Length $n$")} value={n} min={1} max={40} step={1} onChange={setN} format={(v) => `${v}`} />
          <Segmented
            label={tr("Resto", "Tail")}
            value={tail}
            options={[
              { value: 'scalar', label: tr("Bucle escalar", "Scalar loop") },
              { value: 'mask', label: tr("Con máscara", "Masked") },
            ]}
            onChange={setTail}
          />
          {kernel === 'branch' && <Slider label={tr("Umbral $t$ de la rama", "Branch threshold $t$")} value={thr} min={-1} max={1} step={0.05} onChange={setThr} format={(v) => num(v, 2)} />}
          <Player stepper={stepper} label={(k) => `${tr('instrucción', 'instruction')} ${k + 1} ${tr('de', 'of')} ${instrs.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Instrucciones del cuerpo del bucle", "Loop-body instructions")} value={`${instrs.length}  (${tr('escalar', 'scalar')}: ${n})`} emphasis />
          <Readout label={tr("Vectoriales · escalares", "Vector · scalar")} value={`${vecInstrs} · ${scalarInstrs}`} />
          <Readout label={tr("Aceleración ideal frente a escalar", "Ideal speedup versus scalar")} value={`${num(n / instrs.length, 2)}×  (${tr('máx.', 'max.')} ${W}×)`} />
          <Readout label={kernel === 'branch' ? tr("Raíces útiles / calculadas", "Useful / computed square roots") : tr("Carriles útiles / disponibles", "Useful / available lanes")} value={`${usefulOps} / ${sqrtSlots}  (${pct(util, 0)})`} />
          {kernel === 'rec' && W > 1 && (
            <Callout tone="warn">
              <RichText text={locale === 'en' ? `Each lane needs $y_{i-1}$, computed by the adjacent lane in the same instruction: dependency distance $1 < ${W}$. The loop remains scalar; vectorizing it requires reformulating it as a scan.` : `Cada carril necesitaría $y_{i-1}$, que calcula el carril de al lado en la misma instrucción: dependencia de distancia $1 < ${W}$. El bucle queda escalar; para vectorizarlo hay que reformularlo como un scan.`} />
            </Callout>
          )}
          {kernel === 'branch' && vectorized && (
            <Callout tone="info">
              <RichText text={locale === 'en' ? `The vector version does not branch: it computes $\\sqrt{x}$ in all ${W} lanes and a mask chooses between $\\sqrt{x}$ and $0$. ${sqrtSlots - usefulOps} of ${sqrtSlots} computed roots are discarded.` : `La versión vectorial no salta: calcula $\\sqrt{x}$ en los ${W} carriles y una máscara elige entre $\\sqrt{x}$ y $0$. ${sqrtSlots - usefulOps} de las ${sqrtSlots} raíces calculadas se tiran.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${Math.max(260, width)} ${H}`} width="100%" height={H} style={{ display: 'block' }} role="img" aria-label={tr("Elementos del array coloreados según la instrucción que los procesa", "Array elements colored by the instruction that processes them")}>
          <text x={4} y={14} style={{ fill: 'var(--ink-2)', font: '600 11px var(--font-sans)' }}>
            {`x[0:${n}] ${tr('en filas de 8 (una fila = 32 bytes de float32)', 'in rows of 8 (one row = 32 bytes of float32)')}`}
          </text>
          {Array.from({ length: n }, (_, i) => {
            const k = owner[i];
            const done = k <= s;
            const inCur = cur?.lanes.includes(i);
            const kind = instrs[k]?.kind ?? 'scalar';
            const wasted = kernel === 'branch' && !cond(i) && kind !== 'scalar';
            const fill = done ? COLORS[kind] : 'var(--viz-surface)';
            return (
              <g key={i}>
                <rect x={gx(i) + 1} y={gy(i)} width={cell - 3} height={cell} rx={4} fill={fill} fillOpacity={done ? (inCur ? 0.55 : 0.22) : 1} stroke={inCur ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={inCur ? 2 : 0.75} />
                {wasted && done && <line x1={gx(i) + 5} y1={gy(i) + cell - 4} x2={gx(i) + cell - 6} y2={gy(i) + 4} stroke="var(--viz-8)" strokeWidth={1.5} opacity={0.8} />}
                <text x={gx(i) + 5} y={gy(i) + 12} style={{ fill: 'var(--ink-3)', font: '400 9.5px var(--font-sans)' }}>
                  {i}
                </text>
                {showVals && kernel === 'branch' && (
                  <text x={gx(i) + cell / 2} y={gy(i) + cell - 9} textAnchor="middle" style={{ fill: 'var(--ink)', font: '400 10.5px var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
                    {num(XS[i], 2)}
                  </text>
                )}
                {kernel === 'rec' && i > 0 && inCur && (
                  <path d={`M ${gx(i - 1) + cell - 6} ${gy(i - 1) + cell / 2} Q ${gx(i) - 2} ${gy(i) - 6} ${gx(i) + 8} ${gy(i) + cell / 2}`} fill="none" stroke="var(--viz-8)" strokeWidth={1.75} />
                )}
              </g>
            );
          })}
        </svg>
        {/* el registro de la instrucción actual */}
        <svg viewBox={`0 0 ${Math.max(260, width)} ${regH}`} width="100%" height={regH} style={{ display: 'block', marginTop: 6 }} role="img" aria-label={tr("Carriles del registro en la instrucción actual", "Register lanes in the current instruction")}>
          <text x={4} y={12} style={{ fill: 'var(--ink-2)', font: '600 11px var(--font-sans)' }}>
            {cur?.kind === 'scalar' ? tr("Instrucción escalar: un carril", "Scalar instruction: one lane") : `${tr('Registro ymm de 256 bits', '256-bit ymm register')}: ${W} ${tr('carriles', 'lanes')}${cur?.kind === 'mask' ? tr(' con máscara', ' masked') : ''}`}
          </text>
          {Array.from({ length: cur?.kind === 'scalar' ? 1 : W }, (_, j) => {
            const i = cur?.kind === 'scalar' ? cur.lanes[0] : (cur?.lanes[0] ?? 0) + j;
            const active = cur?.lanes.includes(i);
            const bit = active && cond(i);
            const x = 4 + j * laneW * (8 / (cur?.kind === 'scalar' ? 8 : W));
            const w = laneW * (8 / (cur?.kind === 'scalar' ? 8 : W)) - 4;
            return (
              <g key={j}>
                <rect x={r2(x)} y={20} width={r2(w)} height={30} rx={3} fill={active ? COLORS[cur.kind] : 'var(--viz-surface)'} fillOpacity={active ? 0.35 : 1} stroke="var(--ink-3)" strokeWidth={0.75} strokeDasharray={active ? undefined : '3 3'} />
                <text x={r2(x + w / 2)} y={39} textAnchor="middle" style={{ fill: active ? 'var(--ink)' : 'var(--ink-3)', font: '400 10.5px var(--font-sans)' }}>
                  {active ? `x[${i}]` : tr("fuera", "out of bounds")}
                </text>
                {(kernel === 'branch' || cur?.kind === 'mask') && cur?.kind !== 'scalar' && (
                  <text x={r2(x + w / 2)} y={66} textAnchor="middle" style={{ fill: bit ? 'var(--ink)' : 'var(--viz-8)', font: '600 10.5px var(--font-sans)' }}>
                    {`m=${bit ? 1 : 0}`}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <pre style={{ margin: '0.4rem 0 0', padding: '0.45rem 0.6rem', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 6, font: `400 ${narrow ? 10.5 : 12}px var(--font-mono)`, color: 'var(--ink-2)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {locale === 'en' ? code.join('\n').replace('no se vectoriza: ', 'not vectorized: ').replace('iteraciones escalares', 'scalar iterations').replace('iteraciones de', 'iterations of').replace('carriles', 'lanes').replace('resto:', 'tail:').replace('escalares', 'scalar').replace('resto con máscara', 'masked tail').replace('solo donde m', 'only where m') : code.join('\n')}
        </pre>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr("iteración vectorial completa", "full vector iteration"), color: COLORS.vec, kind: 'area' },
            { label: tr("resto con máscara", "masked tail"), color: COLORS.mask, kind: 'area' },
            { label: tr("iteración escalar", "scalar iteration"), color: COLORS.scalar, kind: 'area' },
            ...(kernel === 'branch' ? [{ label: tr("condición falsa: raíz calculada y tirada", "false condition: square root computed and discarded"), color: 'var(--viz-8)', kind: 'line' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
