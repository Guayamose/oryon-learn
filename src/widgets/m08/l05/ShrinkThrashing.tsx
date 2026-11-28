import { useMemo, useState } from 'react';
import { Widget, Button, Segmented, Readout, Callout, RichText, LineChart, useWidth } from '@/widgets/kit';
import { num, px, runShrink, type Op, type ShrinkPolicy, type ShrinkStep } from './lib';

/*
  Interactivo 2 de m08-l05: «El thrashing de la contracción».
  Pregunta: si se amplía al llenarse, ¿cuándo conviene contraer?
  Las mismas operaciones alimentan dos arrays: uno se contrae a la mitad en cuanto está medio vacío y el otro, cuando baja
  a un cuarto. Alternando push y pop en la frontera, el primero copia todo el array en cada operación; el segundo, no.
  Abajo, el potencial «en V» de la política de un cuarto: tras cada redimensionado el array queda en ocupación 1/2, en el
  vértice, y para volver a pagar una copia hay que recorrer un tramo largo.
*/

const C_NAIVE = 'var(--viz-8)';
const C_QUARTER = 'var(--viz-3)';
const C_PUSH = 'var(--viz-1)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

const CAPS = [8, 16, 64, 256] as const;
const alternate = (n: number): Op[] => Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 'push' : 'pop'));

function Strip({ w, label, color, step, capMax, start, en }: { w: number; label: string; color: string; step: ShrinkStep | null; capMax: number; start: { num: number; cap: number }; en: boolean }) {
  const cap = step ? step.cap : start.cap;
  const n = step ? step.num : start.num;
  const unit = w / capMax;
  const cells = cap <= 64;
  const flash = step?.resize;
  return (
    <g>
      <text x={0} y={10} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
        {label}
      </text>
      <text x={px(w)} y={10} textAnchor="end" style={{ ...txt, fontWeight: 600, fill: 'var(--ink)' }}>
        {n} {en ? 'of' : 'de'} {cap}
        {flash ? (flash === 'grow' ? (en ? ' · grows' : ' · amplía') : (en ? ' · shrinks' : ' · contrae')) : ''}
      </text>
      <rect x={0} y={16} width={px(w)} height={20} rx={3} fill="var(--surface-3)" opacity={0.5} />
      <rect x={0} y={16} width={px(cap * unit)} height={20} rx={3} fill="none" stroke={flash ? color : 'var(--ink-3)'} strokeWidth={flash ? 2.2 : 1.2} />
      {cells ? (
        Array.from({ length: cap }, (_, j) => (
          <rect key={j} x={px(j * unit + 0.8)} y={18} width={px(Math.max(1, unit - 1.6))} height={16} rx={2} fill={j < n ? color : 'var(--surface)'} opacity={j < n ? (flash ? 1 : 0.8) : 1} stroke={j < n ? 'none' : 'var(--line-strong)'} />
        ))
      ) : (
        <rect x={0} y={16} width={px(n * unit)} height={20} rx={3} fill={color} opacity={0.8} />
      )}
    </g>
  );
}

export default function ShrinkThrashing({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [cap0, setCap0] = useState<number>(16);
  const [ops, setOps] = useState<Op[]>(() => alternate(20));
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const start = { num: cap0, cap: cap0 };
  const run = useMemo(() => {
    const a = runShrink(ops, 'naive', start);
    const b = runShrink(ops, 'quarter', start);
    return { a, b };
  }, [ops, cap0]); // eslint-disable-line react-hooks/exhaustive-deps
  const { a, b } = run;
  const lastA = a.length ? a[a.length - 1] : null;
  const lastB = b.length ? b[b.length - 1] : null;
  const totA = lastA ? lastA.total : 0;
  const totB = lastB ? lastB.total : 0;
  const maxA = Math.max(0, ...a.map((s) => s.cost));
  const maxB = Math.max(0, ...b.map((s) => s.cost));
  const capMax = Math.max(cap0, ...a.map((s) => s.cap), ...b.map((s) => s.cap));

  const add = (more: Op[]) => setOps((o) => [...o, ...more].slice(-400));
  const reset = () => {
    setCap0(16);
    setOps(alternate(20));
  };
  const changeCap = (c: number) => {
    setCap0(c);
    setOps(alternate(20));
  };

  const pointsA: [number, number][] = [[0, 0], ...a.map((s, i): [number, number] => [i + 1, s.total])];
  const pointsB: [number, number][] = [[0, 0], ...b.map((s, i): [number, number] => [i + 1, s.total])];

  // ---------- potencial en V ----------
  const wv = W - 2 * 8;
  const hv = 86;
  const vx = (al: number) => 34 + al * (wv - 44);
  const vy = (f: number) => 16 + hv - 24 - f * (hv - 36);
  const alB = lastB ? (lastB.cap ? lastB.num / lastB.cap : 0) : 1;
  const alA = lastA ? (lastA.cap ? lastA.num / lastA.cap : 0) : 1;
  const phiNorm = (al: number) => (al >= 0.5 ? 2 * al - 1 : 0.5 - al);

  const stripW = W - 16;
  const status = (() => {
    if (!ops.length) return { tone: 'info' as const, text: en ? 'No operations yet. Press “Oscillate” to alternate push and pop at the capacity boundary.' : 'Sin operaciones todavía. Pulsa «Oscilar» para alternar push y pop justo en la frontera de capacidad.' };
    const per = totA / ops.length;
    const perB = totB / ops.length;
    if (totA > 2 * totB) return { tone: 'warn' as const, text: en ? `After ${ops.length} operations, the half-full policy costs ${totA} (${num(per, 1)} per operation) and the quarter-full policy costs ${totB} (${num(perB, 2)} per operation). Steep red segments show a grow followed by a shrink on the next pop.` : `Tras ${ops.length} operaciones, la política «a la mitad» lleva ${totA} de coste (${num(per, 1)} por operación) y la de «un cuarto», ${totB} (${num(perB, 2)} por operación). Los tramos empinados de la curva roja son las operaciones en que se amplía y, un pop después, se contrae.` };
    return { tone: 'good' as const, text: en ? `For this sequence both policies cost the same order of magnitude: ${num(per, 2)} and ${num(perB, 2)} per operation. Try oscillating at the boundary.` : `Con esta secuencia las dos políticas cuestan lo mismo en orden de magnitud: ${num(per, 2)} y ${num(perB, 2)} por operación. Prueba a oscilar en la frontera.` };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Press “Oscillate ×20” to alternate push and pop on a full array. Then try “Increase” and “Decrease”: with a trend both policies behave alike. The difference appears when oscillating." : "Pulsa «Oscilar ×20»: alterna push y pop sobre un array lleno. Después prueba «Subir» y «Bajar»: en tendencia, las dos políticas se portan igual. La diferencia solo aparece al oscilar."}
      controls={
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
            <Button variant="primary" onClick={() => add(['push'])}>
              push
            </Button>
            <Button variant="primary" onClick={() => add(['pop'])}>
              pop
            </Button>
            <Button onClick={() => add(alternate(20))}>{en ? 'Oscillate ×20' : 'Oscilar ×20'}</Button>
            <Button onClick={() => add(Array(20).fill('push'))}>{en ? 'Increase ×20' : 'Subir ×20'}</Button>
            <Button onClick={() => add(Array(20).fill('pop'))}>{en ? 'Decrease ×20' : 'Bajar ×20'}</Button>
            <Button onClick={() => setOps([])}>{en ? 'Clear history' : 'Vaciar historial'}</Button>
          </div>
          <Segmented label={en ? "Initial capacity (full)" : "Capacidad inicial (llena)"} value={String(cap0)} options={CAPS.map((c) => ({ value: String(c), label: String(c) }))} onChange={(v) => changeCap(Number(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Operations" : "Operaciones"} value={String(ops.length)} />
          <Readout label={en ? "Total cost, ½ policy" : "Coste total, política de ½"} value={String(totA)} color={C_NAIVE} emphasis />
          <Readout label={en ? "Total cost, ¼ policy" : "Coste total, política de ¼"} value={String(totB)} color={C_QUARTER} emphasis />
          <Readout label={en ? "Per operation (½ and ¼)" : "Por operación (½ y ¼)"} value={ops.length ? `${num(totA / ops.length, 1)} ${en ? 'and' : 'y'} ${num(totB / ops.length, 2)}` : '·'} />
          <Readout label={en ? "Costliest operation (½ and ¼)" : "Operación más cara (½ y ¼)"} value={`${maxA} ${en ? 'and' : 'y'} ${maxB}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={96} role="img" aria-label={en ? "State of both arrays after the last operation" : "Estado de los dos arrays tras la última operación"} style={{ display: 'block', maxWidth: '100%' }}>
          <g transform="translate(8 0)">
            <Strip w={stripW} label={en ? "Shrink at half full (n ≤ cap/2)" : "Contrae al bajar a la mitad (n ≤ cap/2)"} color={C_NAIVE} step={lastA} capMax={capMax} start={start} en={en} />
          </g>
          <g transform="translate(8 48)">
            <Strip w={stripW} label={en ? "Shrink at quarter full (n ≤ cap/4)" : "Contrae al bajar a un cuarto (n ≤ cap/4)"} color={C_QUARTER} step={lastB} capMax={capMax} start={start} en={en} />
          </g>
        </svg>

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.25rem' }}>{en ? 'Cumulative cost of the same operations' : 'Coste acumulado de las mismas operaciones'}</div>
        <LineChart
          height={170}
          endDots
          hover={false}
          series={[
            { name: en ? 'shrink at half' : 'contraer a la mitad', points: pointsA, color: C_NAIVE },
            { name: en ? 'shrink at quarter' : 'contraer a un cuarto', points: pointsB, color: C_QUARTER },
          ]}
          x={{ label: en ? 'operations' : 'operaciones', domain: [0, Math.max(20, ops.length)], format: (v) => String(Math.round(v)) }}
          y={{ label: en ? 'cost' : 'coste', domain: [0, Math.max(10, totA, totB) * 1.05] }}
        />

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0 0.25rem' }}>
          <RichText text={en ? String.raw`Potential of the ¼ policy by occupancy $n/\mathrm{cap}$` : String.raw`El potencial de la política de ¼, según la ocupación $n/\mathrm{cap}$`} />
        </div>
        <svg width={W} height={hv + 22} role="img" aria-label={en ? "V-shaped potential by array occupancy" : "Potencial en forma de V según la ocupación del array"} style={{ display: 'block', maxWidth: '100%' }}>
          <line x1={vx(0)} x2={vx(1)} y1={vy(0)} y2={vy(0)} stroke="var(--line-strong)" />
          {[0, 0.25, 0.5, 1].map((al) => (
            <g key={al}>
              <line x1={px(vx(al))} x2={px(vx(al))} y1={vy(0)} y2={vy(0) + 4} stroke="var(--ink-3)" />
              <text x={px(vx(al))} y={vy(0) + 15} textAnchor={al === 0 ? 'start' : al === 1 ? 'end' : 'middle'} style={txt}>
                {W < 480 ? (al === 0.25 ? '¼' : al === 0.5 ? '½' : String(al)) : al === 0 ? '0' : al === 0.25 ? (en ? '¼ shrink' : '¼ contrae') : al === 0.5 ? (en ? '½ after resize' : '½ tras redimensionar') : (en ? '1 grow' : '1 amplía')}
              </text>
            </g>
          ))}
          <polyline fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeLinejoin="round" points={`${px(vx(0))},${px(vy(0.5))} ${px(vx(0.5))},${px(vy(0))} ${px(vx(1))},${px(vy(1))}`} />
          <line x1={px(vx(0.25))} x2={px(vx(0.25))} y1={px(vy(0))} y2={px(vy(0.25))} stroke={C_QUARTER} strokeWidth={1.4} strokeDasharray="3 3" />
          <line x1={px(vx(1))} x2={px(vx(1))} y1={px(vy(0))} y2={px(vy(1))} stroke={C_QUARTER} strokeWidth={1.4} strokeDasharray="3 3" />
          <line x1={px(vx(0.5))} x2={px(vx(0.5))} y1={px(vy(0))} y2={px(vy(0) - 30)} stroke={C_NAIVE} strokeWidth={1.4} strokeDasharray="3 3" />
          <text x={px(vx(0.5))} y={px(vy(0) - 35)} textAnchor="middle" style={{ ...txt, fill: 'var(--ink)', fontSize: 10, fontWeight: 600 }}>
            {en ? 'the ½ policy shrinks at Φ = 0' : 'la política de ½ contrae con Φ = 0'}
          </text>
          <text x={4} y={14} style={txt}>
            Φ/cap
          </text>
          <circle cx={px(vx(alB))} cy={px(vy(phiNorm(alB)))} r={5.5} fill={C_QUARTER} stroke="var(--viz-surface)" strokeWidth={2} />
          <path d={`M ${px(vx(alA))} ${px(vy(0) - 2)} l -5 -8 l 10 0 z`} fill={C_NAIVE} stroke="var(--viz-surface)" strokeWidth={1.2} />
        </svg>
        <div style={{ font: '400 0.75rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0 0.25rem' }}>
          {en ? 'Circle: current occupancy of the ¼ array. Red triangle: the ½ array. The ½ policy shrinks where Φ is 0, exactly where it lands after growing.' : 'Círculo: ocupación actual del array de ¼. Triángulo rojo: la del array de ½. Con ½ se contrae donde Φ vale 0, justo donde se aterriza tras ampliar.'}
        </div>
      </div>
    </Widget>
  );
}
