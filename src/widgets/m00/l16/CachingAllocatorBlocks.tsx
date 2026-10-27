import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Callout, RichText, Legend, Player, useStepper, ControlGroup } from '@/widgets/kit';
import { run, stats, UNIT, r2, num, useWidth, type Op, type Device, type AllocState } from './lib';

/**
 * Interactivo 3 de m00-l16: el asignador con caché.
 * Pregunta: ¿por qué nvidia-smi marca más memoria que memory_allocated y cómo puede fallar una reserva habiendo
 * memoria libre de sobra?
 * Una franja de 8 GiB con los segmentos que el asignador ha pedido al driver (cudaMalloc), los bloques ocupados por
 * cada tensor y los bloques libres que guarda en caché. El recorrido guiado reproduce el experimento del laboratorio:
 * un OOM por fragmentación con 2.5 GiB libres en total. En modo libre el lector reserva y libera tensores y llama a
 * empty_cache(). Las reglas son las del asignador de PyTorch para bloques grandes (mejor ajuste, partición, liberar
 * segmentos vacíos antes de rendirse), en unidades de 0.25 GiB.
 */

const GB = (g: number) => Math.round(g / UNIT);
const TOTAL = GB(8);
const OTHERS = GB(1);
const LIMIT = GB(6);

const SCEN: { op: Op | null; code: string; text: string }[] = [
  { op: null, code: '# proceso recién arrancado', text: 'La caché está vacía: `memory_allocated()` y `memory_reserved()` valen 0. El gris de la derecha es lo que ocupan el contexto CUDA y otros procesos.' },
  { op: { kind: 'alloc', name: 'y', size: GB(2) }, code: 'y = torch.empty(2 * GiB // 4, device="cuda")', text: 'No hay nada en caché: el asignador llama a `cudaMalloc` y obtiene un segmento de 2 GiB.' },
  { op: { kind: 'alloc', name: 'x', size: GB(3) }, code: 'x = torch.empty(3 * GiB // 4, device="cuda")', text: 'Otro `cudaMalloc`: un segundo segmento, de 3 GiB.' },
  { op: { kind: 'free', name: 'x' }, code: 'del x', text: 'El bloque de `x` vuelve a la **caché**, no al driver: `allocated` baja a 2 GiB, `reserved` sigue en 5 GiB y nvidia-smi no cambia.' },
  { op: { kind: 'alloc', name: 'a', size: GB(1.5) }, code: 'a = torch.empty(3 * GiB // 8, device="cuda")', text: 'Mejor ajuste: el bloque libre de 3 GiB sirve. Se **parte** en 1.5 + 1.5 sin llamar a `cudaMalloc`, que es lento.' },
  { op: { kind: 'alloc', name: 'b', size: GB(1.5) }, code: 'b = torch.empty(3 * GiB // 8, device="cuda")', text: '`b` ocupa el resto del segmento 2.' },
  { op: { kind: 'free', name: 'a' }, code: 'del a', text: 'Queda un hueco de 1.5 GiB en el segmento 2. Libre en caché: 1.5 GiB; libre para `cudaMalloc` dentro del límite de 6 GiB: 1 GiB.' },
  { op: { kind: 'alloc', name: 'c', size: GB(2) }, code: 'c = torch.empty(2 * GiB // 4, device="cuda")', text: 'Hay 2.5 GiB libres en total, pero ningún bloque de 2 GiB en la caché y solo 1 GiB para `cudaMalloc`. El asignador libera los segmentos enteros libres (no hay) y reintenta: **OutOfMemoryError por fragmentación**.' },
  { op: { kind: 'empty' }, code: 'torch.cuda.empty_cache()', text: '`empty_cache()` solo devuelve segmentos **enteros** libres. El segmento 2 tiene a `b` dentro: no se devuelve nada.' },
  { op: { kind: 'free', name: 'b' }, code: 'del b', text: 'Ahora el segmento 2 entero está libre en caché: 3 GiB contiguos.' },
  { op: { kind: 'alloc', name: 'c', size: GB(2) }, code: 'c = torch.empty(2 * GiB // 4, device="cuda")', text: 'El bloque libre de 3 GiB sí sirve: se parte en 2 + 1. La misma reserva que antes fallaba ahora entra sin `cudaMalloc`.' },
];

const SIZES = [0.5, 1, 1.5, 2, 3];

/** color por hueco (1..8) del tensor: nunca cíclico */
function slotColors(s: AllocState, order: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  order.filter((n) => n in s.live).forEach((n, i) => (out[n] = `var(--viz-${Math.min(8, i + 1)})`));
  return out;
}

export default function CachingAllocatorBlocks() {
  const [mode, setMode] = useState<'guided' | 'free'>('guided');
  const [limitOn, setLimitOn] = useState(true);
  const [expandable, setExpandable] = useState(false);
  const [size, setSize] = useState('1');
  const [userOps, setUserOps] = useState<Op[]>([]);
  const [counter, setCounter] = useState(1);
  const stepper = useStepper(SCEN.length, { interval: 1500 });
  const START = 7; // el estado inicial ya enseña algo: el OOM por fragmentación
  useEffect(() => {
    stepper.setStep(START);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [ref, W] = useWidth<HTMLDivElement>(640);

  const dev: Device = { total: TOTAL, others: OTHERS, limit: limitOn ? LIMIT : TOTAL, expandable };
  const ops = mode === 'guided' ? (SCEN.slice(1, stepper.step + 1).map((s) => s.op) as Op[]) : userOps;
  const state = useMemo(() => run(ops, dev), [ops, dev.limit, dev.expandable]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = stats(state, dev);
  const order = useMemo(() => {
    const names: string[] = [];
    for (const o of ops) if (o.kind === 'alloc' && !names.includes(o.name)) names.push(o.name);
    return names;
  }, [ops]);
  const colors = slotColors(state, order);

  // geometría
  const PL = 6;
  const iw = Math.max(240, W - 2 * PL);
  const X = (u: number) => r2(PL + (u / TOTAL) * iw);
  const SY = 26;
  const SH = 62;
  const H = SY + SH + 40;

  let cursor = 0;
  const segs = state.segments.map((g) => {
    const x0 = cursor;
    cursor += g.size;
    return { g, x0 };
  });

  const guided = SCEN[stepper.step];
  const last = state.last;
  const event = (() => {
    if (!last) return null;
    if (last.how === 'oom') return null;
    if (last.how === 'reuse') return `Reutiliza un bloque de la caché (${last.detail}): sin cudaMalloc.`;
    if (last.how === 'malloc') return expandable && last.detail ? 'expandable_segments: mapea páginas nuevas al final del segmento.' : 'cudaMalloc de un segmento nuevo.';
    if (last.how === 'malloc-after-release') return `Libera ${last.detail} segmento(s) vacíos de la caché, reintenta cudaMalloc y entra.`;
    if (last.how === 'freed') return 'El bloque vuelve a la caché del asignador.';
    if (last.how === 'released') return last.detail === '0' ? 'empty_cache(): no había segmentos enteros libres.' : `empty_cache(): devuelve ${last.detail} segmento(s) al driver.`;
    return null;
  })();
  const oomText = state.oom
    ? `**CUDA out of memory.** Tried to allocate ${num(state.oom.request * UNIT, 2)} GiB. GPU 0 has a total capacity of 8.00 GiB of which ${num((TOTAL - OTHERS - st.reserved) * UNIT, 2)} GiB is free.${limitOn ? ' 6.00 GiB allowed;' : ''} Of the allocated memory ${num(state.oom.allocated * UNIT, 2)} GiB is allocated by PyTorch, and ${num(state.oom.reservedFree * UNIT, 2)} GiB is reserved by PyTorch but unallocated.`
    : null;

  const live = Object.keys(state.live);
  const alloc = () => {
    if (live.length >= 8) return;
    const name = `t${counter}`;
    setCounter((k) => k + 1);
    setUserOps((o) => [...o, { kind: 'alloc', name, size: GB(Number(size)) }]);
  };

  return (
    <Widget
      onReset={() => {
        setMode('guided');
        setLimitOn(true);
        setExpandable(false);
        setUserOps([]);
        setCounter(1);
        stepper.setPlaying(false);
        stepper.setStep(START);
      }}
      hint="Vuelve al paso 0 y avanza paso a paso. Después pasa a modo libre: reserva, libera con «del» y prueba empty_cache()."
      controls={
        <>
          <Segmented
            label="Modo"
            value={mode}
            options={[
              { value: 'guided', label: 'Recorrido guiado' },
              { value: 'free', label: 'Libre' },
            ]}
            onChange={(m) => setMode(m)}
          />
          {mode === 'guided' ? (
            <Player stepper={stepper} label={(k) => `paso ${k} de ${SCEN.length - 1}`} />
          ) : (
            <ControlGroup title="Operaciones">
              <Segmented label="Tamaño (GiB)" value={size} options={SIZES.map((v) => ({ value: String(v), label: String(v) }))} onChange={setSize} />
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <Button variant="primary" onClick={alloc} disabled={live.length >= 8}>
                  torch.empty(…)
                </Button>
                <Button onClick={() => setUserOps((o) => [...o, { kind: 'empty' }])}>empty_cache()</Button>
              </div>
            </ControlGroup>
          )}
          <Toggle label="Límite del proceso de 6 GiB" checked={limitOn} onChange={setLimitOn} />
          <Toggle label="`expandable_segments` (solo Linux)" checked={expandable} onChange={setExpandable} />
        </>
      }
      readouts={
        <>
          <Readout label="memory_allocated()" value={`${num(st.allocated * UNIT, 2)} GiB`} emphasis />
          <Readout label="memory_reserved()" value={`${num(st.reserved * UNIT, 2)} GiB`} />
          <Readout label="nvidia-smi (este proceso + otros)" value={`${num(st.smi * UNIT, 2)} GiB`} />
          <Readout label="Libre en la caché" value={`${num(st.cachedFree * UNIT, 2)} GiB`} />
          <Readout label="Mayor bloque libre en caché" value={`${num(st.largestFree * UNIT, 2)} GiB`} />
          <Readout label="Libre para cudaMalloc" value={`${num(st.driverFree * UNIT, 2)} GiB`} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label="Franja de memoria de la GPU con segmentos, bloques ocupados y bloques libres en caché">
          <defs>
            <pattern id="l16-cache" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="var(--surface-2)" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--ink-3)" strokeWidth={1.6} strokeOpacity={0.55} />
            </pattern>
          </defs>
          <text x={PL} y={14} fontSize={12} fontWeight={600} fill="var(--ink-2)">
            Memoria de la GPU (8 GiB)
          </text>
          <rect x={X(0)} y={SY} width={r2(iw)} height={SH} rx={4} fill="var(--surface)" stroke="var(--line-strong)" />
          {/* otros procesos a la derecha */}
          <rect x={X(TOTAL - OTHERS)} y={SY} width={r2(X(TOTAL) - X(TOTAL - OTHERS))} height={SH} fill="var(--ink-3)" fillOpacity={0.3} />
          {X(TOTAL) - X(TOTAL - OTHERS) > 40 && (
            <text x={r2((X(TOTAL - OTHERS) + X(TOTAL)) / 2)} y={SY + SH / 2 + 4} textAnchor="middle" fontSize={10} fill="var(--ink-2)">
              otros
            </text>
          )}
          {segs.map(({ g, x0 }) => (
            <g key={g.id}>
              {g.blocks.map((b, i) => {
                const bx = X(x0 + b.off);
                const bw = X(x0 + b.off + b.size) - bx;
                return (
                  <g key={i}>
                    <rect x={bx} y={SY + 10} width={r2(Math.max(1, bw))} height={SH - 20} fill={b.owner ? colors[b.owner] : 'url(#l16-cache)'} fillOpacity={b.owner ? 0.85 : 1} stroke="var(--viz-surface)" strokeWidth={1.5} />
                    {bw > 30 && (
                      <text x={r2(bx + bw / 2)} y={SY + SH / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={b.owner ? 'var(--ink-inverse)' : 'var(--ink-2)'} fontFamily="var(--font-mono)" style={{ pointerEvents: 'none' }}>
                        {b.owner ? `${b.owner} ${num(b.size * UNIT, b.size % 4 === 0 ? 0 : b.size % 2 === 0 ? 1 : 2)}` : bw > 68 ? `libre ${num(b.size * UNIT, b.size % 4 === 0 ? 0 : b.size % 2 === 0 ? 1 : 2)}` : 'libre'}
                      </text>
                    )}
                  </g>
                );
              })}
              <rect x={X(x0)} y={SY + 4} width={r2(X(x0 + g.size) - X(x0))} height={SH - 8} rx={3} fill="none" stroke="var(--ink)" strokeWidth={1.5} />
              <text x={r2(X(x0) + 3)} y={SY + SH + 14} fontSize={10.5} fill="var(--ink-2)">
                {X(x0 + g.size) - X(x0) > 92 ? `seg. ${g.id} · ${num(g.size * UNIT, g.size % 4 === 0 ? 0 : 1)} GiB` : X(x0 + g.size) - X(x0) > 40 ? `seg. ${g.id}` : `${g.id}`}
              </text>
            </g>
          ))}
          {/* límite del proceso */}
          {limitOn && (
            <g>
              <line x1={X(LIMIT)} x2={X(LIMIT)} y1={SY - 6} y2={SY + SH + 4} stroke="var(--viz-8)" strokeWidth={2} strokeDasharray="5 3" />
              <text x={X(LIMIT)} y={SY + SH + 30} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="var(--viz-8)">
                límite 6 GiB
              </text>
            </g>
          )}
          {/* marca de reservado */}
          {st.reserved > 0 && (
            <g>
              <line x1={X(0)} x2={X(st.reserved)} y1={SY - 4} y2={SY - 4} stroke="var(--ink)" strokeWidth={1.25} />
              <text x={X(st.reserved)} y={SY - 8} textAnchor={X(st.reserved) > W - 80 ? 'end' : 'start'} fontSize={10.5} fill="var(--ink-2)">
                {`reserved ${num(st.reserved * UNIT, 2)}`}
              </text>
            </g>
          )}
        </svg>
        <Legend
          items={[
            { label: 'bloque de un tensor', color: 'var(--viz-1)', kind: 'area' },
            { label: 'libre en la caché del asignador', color: 'var(--ink-3)', kind: 'dash' },
            { label: 'segmento (un cudaMalloc)', color: 'var(--ink)', kind: 'line' },
            { label: 'contexto CUDA y otros procesos', color: 'var(--ink-3)', kind: 'area' },
          ]}
        />
        {mode === 'guided' ? (
          <div style={{ marginTop: '0.5rem', display: 'grid', gap: '0.4rem' }}>
            <pre style={{ margin: 0, padding: '0.45rem 0.6rem', background: 'var(--surface-2)', borderRadius: 6, fontSize: '0.76rem', overflowX: 'auto', fontFamily: 'var(--font-mono)', color: 'var(--ink)' }}>{guided.code}</pre>
            <Callout tone={state.oom ? 'warn' : stepper.step === SCEN.length - 1 ? 'good' : 'info'}>
              <RichText text={stepper.step === 7 && !state.oom ? 'Con `expandable_segments:True` el asignador devuelve las páginas del hueco y mapea otras al final del segmento: la misma reserva entra. En Windows esta opción no existe: PyTorch avisa y la ignora.' : guided.text} />
            </Callout>
          </div>
        ) : (
          <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>{live.length ? 'Tensores vivos (pulsa para hacer del):' : 'Sin tensores vivos.'}</span>
            {live.map((n) => (
              <Button key={n} onClick={() => setUserOps((o) => [...o, { kind: 'free', name: n }])} title={`del ${n}`}>
                <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: colors[n], marginRight: 5 }} />
                {`del ${n} (${num(state.live[n] * UNIT, 2)} GiB)`}
              </Button>
            ))}
          </div>
        )}
        {(event || oomText) && (
          <div style={{ marginTop: '0.4rem' }}>
            <Callout tone={oomText ? 'warn' : 'info'}>
              <RichText text={oomText ?? event ?? ''} />
            </Callout>
          </div>
        )}
      </div>
    </Widget>
  );
}

