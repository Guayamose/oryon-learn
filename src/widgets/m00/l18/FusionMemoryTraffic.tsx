import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { simulateChain, progressAt, fmtUs, fmtBytes, fmtCount, num, px, niceTicks, useWidth, useNarrow, PEAK_FLOPS, type Lane, type TensorTile } from './lib';

/*
  Interactivo 1 de m00-l18: fusionar es ahorrar viajes a memoria.
  Pregunta: ¿por qué una cadena de operaciones elemento a elemento va más deprisa en un solo kernel?
  Arriba, el flujo de datos entre la HBM (memoria global de la GPU) y los registros de un SM para la vista elegida:
  en eager cada operación es un kernel que lee sus entradas de la HBM y escribe allí su resultado; fusionada, un solo
  kernel lee x, a y b una vez, encadena todo en registros y escribe y. Abajo, las dos ejecuciones en una escala de
  tiempo común, con el modelo de lanzamiento asíncrono de la lección 16: la CPU lanza un kernel cada ℓ µs y la GPU
  ejecuta cada uno en max(bytes / B, FLOPs / P).
*/

const C_READ = 'var(--viz-1)';
const C_WRITE = 'var(--viz-2)';
const C_OUT = 'var(--viz-5)';
const C_MASK = 'var(--viz-7)';
const C_KERNEL = 'var(--viz-3)';
const C_FUSED = 'var(--viz-5)';

const FRAMES = 121;
const DEF = { view: 'eager' as 'eager' | 'fused', e: 24, extra: 0, dropout: true, prec: 'fp32' as 'fp32' | 'bf16', bw: 210, launch: 15 };

export default function FusionMemoryTraffic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [view, setView] = useState(DEF.view);
  const [e, setE] = useState(DEF.e);
  const [extra, setExtra] = useState(DEF.extra);
  const [dropout, setDropout] = useState(DEF.dropout);
  const [prec, setPrec] = useState(DEF.prec);
  const [bw, setBw] = useState(DEF.bw);
  const [launch, setLaunch] = useState(DEF.launch);
  const stepper = useStepper(FRAMES, { interval: 50, startAtEnd: true });
  const [ref, W] = useWidth<HTMLDivElement>(700);
  const narrow = useNarrow();

  const n = 2 ** e;
  const s = prec === 'fp32' ? 4 : 2;
  const sim = useMemo(() => simulateChain({ n, s, extra, dropout, bw, launch }), [n, s, extra, dropout, bw, launch]);
  const { ops, tiles, eager, fused } = sim;
  const tMax = Math.max(eager.end, fused.end) * 1.02;
  const T = (stepper.step / (FRAMES - 1)) * Math.max(eager.end, fused.end);
  const lane = view === 'eager' ? eager : fused;
  const prog = progressAt(lane, T);
  const progE = progressAt(eager, T);
  const progF = progressAt(fused, T);
  const done = (l: Lane, p: number[]) => l.kernels.reduce((acc, k, i) => acc + k.bytes * p[i], 0);
  const movedE = done(eager, progE);
  const movedF = done(fused, progF);
  const active = lane.kernels.findIndex((_, i) => prog[i] > 0 && prog[i] < 1);

  // geometría
  const PAD = 8;
  const iw = W - 2 * PAD;
  const yH = 22;
  const hH = 50;
  const yS = yH + hH + 44;
  const hS = 50;
  const LW = narrow ? 58 : 76;
  const yT = yS + hS + 30;
  const laneH = 22;
  const yT2 = yT + laneH + 10;
  const yAx = yT2 + laneH + 6;
  const H = yAx + 20;

  // posiciones de los tensores en la HBM
  const nt = tiles.length;
  const tgap = narrow ? 3 : 6;
  const tw = Math.min(58, (iw - 16 - tgap * (nt - 1)) / nt);
  const trow = nt * tw + (nt - 1) * tgap;
  const tx0 = PAD + (iw - trow) / 2;
  const tileX = (i: number) => px(tx0 + i * (tw + tgap));
  const tileIdx = (id: string) => tiles.findIndex((t) => t.id === id);
  const tileCx = (id: string) => px(tileX(tileIdx(id)) + tw / 2);
  const tileY = yH + 14;
  const tileH = hH - 20;

  // posiciones de las operaciones en el SM
  const m = ops.length;
  const cgap = view === 'fused' ? (narrow ? 8 : 14) : narrow ? 4 : 8;
  const cw = Math.min(70, (iw - 24 - cgap * (m - 1)) / m);
  const crow = m * cw + (m - 1) * cgap;
  const cx0 = PAD + (iw - crow) / 2;
  const chipX = (i: number) => px(cx0 + i * (cw + cgap));
  const chipY = yS + 14;
  const chipH = hS - 22;
  const opIdx = (id: string) => ops.findIndex((o) => o.id === id);

  // quién escribe cada tensor en la vista actual y con qué progreso
  const writer: Record<string, number> = {};
  lane.kernels.forEach((k, i) => k.writes.forEach((w) => (writer[w] = i)));
  const fillOf = (t: TensorTile) => {
    if (t.role === 'input') return 1;
    const w = writer[t.id];
    return w === undefined ? -1 : prog[w];
  };

  const tx = (t: number) => px(LW + ((W - LW - PAD) * t) / tMax);
  const ticks = niceTicks(tMax, narrow ? 3 : 6);

  const ratioB = eager.bytes / fused.bytes;
  const speed = eager.end / fused.end;
  const busyE = eager.busy / eager.end;
  const overheadRegime = busyE < 0.5;
  const ai = sim.totalFlops / fused.bytes;
  const ridge = PEAK_FLOPS / (bw * 1e9);

  const tileFill = (t: TensorTile) => (t.role === 'input' ? C_READ : t.role === 'output' ? C_OUT : t.role === 'mask' ? C_MASK : 'var(--ink-3)');

  // flechas: las del kernel activo, o las de todos (tenues) cuando ninguno se está ejecutando
  const arrows: { d: string; color: string; key: string; faint: boolean }[] = [];
  const shown = active >= 0 ? [active] : lane.kernels.map((_, i) => i);
  for (const ki of shown) {
    const k = lane.kernels[ki];
    const faint = active < 0;
    const chipsOf = view === 'eager' ? [opIdx(k.ops[0])] : k.ops.map(opIdx);
    if (chipsOf.length && chipsOf[0] >= 0) {
      const first = chipsOf[0];
      const lastC = chipsOf[chipsOf.length - 1];
      const inCx = (id: string) => {
        // en la vista fusionada cada entrada llega a la operación que la usa
        const user = ops.findIndex((o) => o.inputs.includes(id));
        const idx = view === 'eager' ? first : Math.max(first, user);
        return px(chipX(idx) + cw / 2 - Math.min(8, cw / 5));
      };
      for (const r of k.reads) {
        const x1 = tileCx(r);
        const y1 = tileY + tileH;
        const x2 = inCx(r);
        const y2 = chipY;
        arrows.push({ key: `r${ki}${r}`, faint, color: C_READ, d: `M ${x1} ${y1} C ${x1} ${px((y1 + y2) / 2)}, ${x2} ${px((y1 + y2) / 2)}, ${x2} ${y2 - 4}` });
      }
      for (const w of k.writes) {
        const x1 = px(chipX(lastC) + cw / 2 + Math.min(8, cw / 5));
        const y1 = chipY;
        const x2 = tileCx(w);
        const y2 = tileY + tileH;
        arrows.push({ key: `w${ki}${w}`, faint, color: C_WRITE, d: `M ${x1} ${y1} C ${x1} ${px((y1 + y2) / 2)}, ${x2} ${px((y1 + y2) / 2)}, ${x2} ${y2 + 4}` });
      }
    }
  }

  const status = overheadRegime
    ? {
        tone: 'warn' as const,
        text: english ? `With ${fmtCount(n)} elements each eager kernel takes less time than its launch: the GPU is busy only ${num(100 * busyE, 0)}% of the time and waits for the CPU. Fusion wins by launching ${fused.kernels.length} kernel${fused.kernels.length > 1 ? 's' : ''} instead of ${eager.kernels.length}, rather than by bytes: speedup approaches ${num(eager.kernels.length / fused.kernels.length, 1)}, the launch ratio.` : `Con ${fmtCount(n)} elementos cada kernel eager dura menos que su lanzamiento: la GPU está ocupada solo el ${num(100 * busyE, 0)} % del tiempo y espera a la CPU. Fusionar gana aquí por lanzar ${fused.kernels.length} kernel${fused.kernels.length > 1 ? 's' : ''} en lugar de ${eager.kernels.length}, no por los bytes: la aceleración tiende a ${num(eager.kernels.length / fused.kernels.length, 1)}, el cociente de lanzamientos.`,
      }
    : {
        tone: 'good' as const,
        text: english ? `Each kernel is bandwidth-bound (intensity ${num(ai, 2)} FLOP/B, well below the ${num(ridge, 0)} FLOP/B ridge): time is proportional to bytes, and speedup ×${num(speed, 2)} approaches byte ratio ×${num(ratioB, 2)}. Add operations: eager pays fully for each; the fused kernel pays almost nothing.` : `Cada kernel está limitado por el ancho de banda (intensidad ${num(ai, 2)} FLOP/B, muy por debajo de la cresta de ${num(ridge, 0)} FLOP/B): el tiempo es proporcional a los bytes, y la aceleración, ×${num(speed, 2)}, se acerca al cociente de bytes, ×${num(ratioB, 2)}. Añade operaciones a la cadena: eager paga cada una entera; el kernel fusionado, casi nada.`,
      };

  const codeEager = ops.map((o, i) => {
    const k = eager.kernels[i];
    return narrow
      ? `${o.code.padEnd(24)}# ${fmtBytes(k.readBytes)} + ${fmtBytes(k.writeBytes)}`
      : `${o.code.padEnd(26)}# k${i + 1}: ${english ? 'reads' : 'lee'} ${fmtBytes(k.readBytes)}, ${english ? 'writes' : 'escribe'} ${fmtBytes(k.writeBytes)}`;
  });
  const FUSED_LINE: Record<string, string> = {
    gelu: 't = gelu(t)',
    e0: 't = tanh(t)',
    e1: 't = 2 * t',
    e2: 't = sin(t)',
    e3: 't = exp(t)',
    drop: 'm = tl.rand(seed, i) > 0.1\n    t = tl.where(m, t / 0.9, 0.0)',
  };
  const fk = fused.kernels[fused.kernels.length - 1];
  const codeFused = [
    english ? '@triton.jit  # sketch of the kernel generated by Inductor' : '@triton.jit  # esquema del kernel que genera Inductor',
    `def kernel(x_ptr, a_ptr, b_ptr, y_ptr${dropout ? ', m_ptr, seed' : ''}, BLOCK: tl.constexpr):`,
    '    i = tl.program_id(0) * BLOCK + tl.arange(0, BLOCK)',
    '    x, a, b = tl.load(x_ptr + i), tl.load(a_ptr + i), tl.load(b_ptr + i)',
    english ? '    t = x * a + b                  # in registers: nothing goes to HBM' : '    t = x * a + b                  # en registros: nada baja a la HBM',
    ...ops.filter((o) => FUSED_LINE[o.id]).map((o) => `    ${FUSED_LINE[o.id]}`),
    ...(dropout ? [english ? '    tl.store(m_ptr + i, m)         # mask needed by backward' : '    tl.store(m_ptr + i, m)         # la máscara: el backward la necesita'] : []),
    `    tl.store(y_ptr + i, t)         # ${english ? 'total: reads' : 'en total: lee'} ${fmtBytes(fk.readBytes)}, ${english ? 'writes' : 'escribe'} ${fmtBytes(fk.writeBytes)}`,
  ];

  const reset = () => {
    setView(DEF.view);
    setE(DEF.e);
    setExtra(DEF.extra);
    setDropout(DEF.dropout);
    setPrec(DEF.prec);
    setBw(DEF.bw);
    setLaunch(DEF.launch);
    stepper.setPlaying(false);
    stepper.setStep(FRAMES - 1);
  };

  const laneRow = (l: Lane, y: number, label: string, color: string, p: number[]) => (
    <g>
      <rect x={LW} y={y} width={px(W - LW - PAD)} height={laneH} rx={3} fill="var(--surface-2)" />
      <text x={LW - 6} y={y + laneH / 2 + 4} textAnchor="end" fontSize={narrow ? 10.5 : 11.5} fontWeight={600} fill="var(--ink-2)">
        {label}
      </text>
      {l.kernels.map((k, i) => {
        const x0 = tx(l.t0[i]);
        const x1 = tx(l.t1[i]);
        const w = Math.max(1.2, x1 - x0);
        const wDone = Math.max(0, (x1 - x0) * p[i]);
        return (
          <g key={i}>
            <rect x={x0} y={y + 2} width={px(w)} height={laneH - 4} rx={2} fill={color} fillOpacity={0.16} />
            {wDone > 0 && <rect x={x0} y={y + 2} width={px(Math.max(1.2, wDone))} height={laneH - 4} rx={2} fill={color} fillOpacity={i % 2 ? 0.62 : 0.88} />}
            {w > 34 && (
              <text x={px(x0 + w / 2)} y={y + laneH / 2 + 4} textAnchor="middle" fontSize={10} fontWeight={600} fill="var(--ink)" style={{ pointerEvents: 'none' }}>
                {k.label === 'fusionado' ? (english ? (w > 70 ? 'fused kernel' : 'fusion') : (w > 70 ? 'kernel fusionado' : 'fusión')) : k.label === 'semilla' ? '' : ops[opIdx(k.ops[0])]?.label ?? k.label}
              </text>
            )}
          </g>
        );
      })}
      <line x1={tx(l.end)} x2={tx(l.end)} y1={y - 2} y2={y + laneH + 2} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="3 2" />
    </g>
  );

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={english ? 'Press play and follow the bytes: in eager mode each intermediate goes to HBM and back. Then reduce size until overhead dominates.' : 'Pulsa reproducir y sigue los bytes: en eager cada resultado intermedio baja a la HBM y vuelve a subir. Después reduce el tamaño hasta que mande la sobrecarga.'}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Segmented
              label={english ? 'Data-flow view' : 'Vista del flujo de datos'}
              value={view}
              options={[
                { value: 'eager', label: english ? 'eager: one kernel per operation' : 'eager: un kernel por operación' },
                { value: 'fused', label: english ? 'fused: one kernel' : 'fusionado: un kernel' },
              ]}
              onChange={setView}
            />
          </div>
          <Player stepper={stepper} label={() => `t = ${fmtUs(T)}`} />
          <Slider label={english ? 'Size of each tensor' : 'Tamaño de cada tensor'} value={e} min={10} max={26} step={1} onChange={setE} format={(v) => `2${String(v).replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])} (${fmtCount(2 ** v)})`} />
          <Slider label={english ? 'Extra unary operations' : 'Operaciones unarias extra'} value={extra} min={0} max={4} step={1} onChange={setExtra} format={(v) => String(v)} color={C_KERNEL} />
          <Toggle label={english ? 'dropout at end (writes a mask)' : 'dropout al final (escribe una máscara)'} checked={dropout} onChange={setDropout} color={C_MASK} />
          <Segmented
            label={english ? 'Precision' : 'Precisión'}
            value={prec}
            options={[
              { value: 'fp32', label: 'FP32 (4 B)' },
              { value: 'bf16', label: 'BF16 (2 B)' },
            ]}
            onChange={setPrec}
          />
          <Slider label={english ? 'HBM bandwidth' : 'Ancho de banda de la HBM'} value={bw} min={100} max={1000} step={10} onChange={setBw} format={(v) => `${v} GB/s`} color={C_READ} />
          <Slider label={english ? 'CPU overhead per kernel' : 'Sobrecarga de CPU por kernel'} value={launch} min={2} max={40} step={1} onChange={setLaunch} format={(v) => `${v} µs`} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Kernels (eager · fused)' : 'Kernels (eager · fusionado)'} value={`${eager.kernels.length} · ${fused.kernels.length}${dropout ? (english ? ' (seed + chain)' : ' (semilla + cadena)') : ''}`} />
          <Readout label={english ? 'Bytes moved, eager' : 'Bytes movidos, eager'} value={fmtBytes(eager.bytes)} color={C_KERNEL} />
          <Readout label={english ? 'Bytes moved, fused' : 'Bytes movidos, fusionado'} value={fmtBytes(fused.bytes)} color={C_FUSED} />
          <Readout label={english ? 'Byte ratio' : 'Cociente de bytes'} value={`×${num(ratioB, 2)}`} emphasis />
          <Readout label={english ? 'Estimated time' : 'Tiempo estimado'} value={`${fmtUs(eager.end)} → ${fmtUs(fused.end)}`} />
          <Readout label={english ? 'Estimated speedup' : 'Aceleración estimada'} value={`×${num(speed, 2)}`} emphasis />
          <Readout label={english ? 'Intermediates in HBM (eager)' : 'Intermedios en la HBM (eager)'} value={`${tiles.filter((t) => t.role === 'inter').length} × ${fmtBytes(n * s)}`} />
          <Readout label={english ? 'Moved up to t' : 'Movidos hasta t'} value={`${fmtBytes(movedE)} · ${fmtBytes(movedF)}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%', fontFamily: 'var(--font-sans)' }} role="img" aria-label={english ? 'Data flow between global memory and registers, and GPU timelines for eager and fused execution' : 'Flujo de datos entre la memoria global y los registros, y líneas de tiempo de la GPU en eager y fusionado'}>
          <defs>
            <marker id="l18f-ar" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke" />
            </marker>
          </defs>
          {/* HBM */}
          <rect x={PAD} y={yH} width={px(iw)} height={hH} rx={6} fill="var(--surface-2)" stroke="var(--viz-grid)" />
          <text x={PAD + 8} y={yH - 7} fontSize={11.5} fontWeight={600} fill="var(--ink-2)">
            {english ? (narrow ? 'HBM (global memory)' : 'HBM: GPU global memory') : (narrow ? 'HBM (memoria global)' : 'HBM: memoria global de la GPU')}
          </text>
          <text x={PAD + iw - 4} y={yH - 7} textAnchor="end" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-mono)">
            {`${english ? 'moved' : 'movidos'} ${fmtBytes(view === 'eager' ? movedE : movedF)}`}
          </text>
          {tiles.map((t, i) => {
            const f = view === 'fused' && t.role === 'inter' ? -1 : fillOf(t);
            const x = tileX(i);
            const ghost = f < 0;
            const col = tileFill(t);
            return (
              <g key={t.id}>
                <rect x={x} y={tileY} width={px(tw)} height={tileH} rx={3} fill="var(--viz-surface)" stroke={ghost ? 'var(--ink-3)' : col} strokeOpacity={ghost ? 0.5 : 0.9} strokeDasharray={ghost ? '3 2' : undefined} />
                {f > 0 && <rect x={x} y={px(tileY + tileH * (1 - f))} width={px(tw)} height={px(tileH * f)} rx={3} fill={col} fillOpacity={t.role === 'input' ? 0.35 : 0.55} />}
                <text x={px(x + tw / 2)} y={tileY + tileH / 2 + 4} textAnchor="middle" fontSize={tw < 30 ? 9.5 : 11} fontWeight={600} fill={ghost ? 'var(--ink-3)' : 'var(--ink)'} fontFamily="var(--font-mono)">
                  {t.role === 'mask' ? (tw < 40 ? 'm' : english ? 'mask' : 'máscara') : t.label}
                </text>
              </g>
            );
          })}
          {/* SM */}
          <rect x={PAD} y={yS} width={px(iw)} height={hS} rx={6} fill="var(--surface-2)" stroke="var(--viz-grid)" />
          <text x={PAD + 8} y={yS + hS + 14} fontSize={11.5} fontWeight={600} fill="var(--ink-2)">
            {english ? (view === 'eager' ? 'SM: each operation is a separate kernel' : 'SM: one kernel; intermediates live in registers') : (view === 'eager' ? 'SM: cada operación es un kernel aparte' : 'SM: un kernel; los intermedios viven en registros')}
          </text>
          {view === 'fused' && (
            <rect x={px(cx0 - 6)} y={chipY - 5} width={px(crow + 12)} height={chipH + 10} rx={6} fill="none" stroke={C_FUSED} strokeWidth={active >= 0 && lane.kernels[active].label === 'fusionado' ? 2.2 : 1.4} />
          )}
          {ops.map((o, i) => {
            const k = view === 'eager' ? i : lane.kernels.length - 1;
            const isActive = active === k;
            const p = prog[k] ?? 0;
            return (
              <g key={o.id}>
                <rect x={chipX(i)} y={chipY} width={px(cw)} height={chipH} rx={4} fill={view === 'eager' ? C_KERNEL : C_FUSED} fillOpacity={isActive ? 0.85 : p >= 1 ? 0.4 : 0.16} stroke={view === 'eager' ? C_KERNEL : 'none'} strokeWidth={isActive ? 2 : 1} />
                <text x={px(chipX(i) + cw / 2)} y={chipY + chipH / 2 + 4} textAnchor="middle" fontSize={cw < 40 ? 9.5 : 11} fontWeight={600} fill="var(--ink)">
                  {o.id === 'drop' && cw < 52 ? 'drop' : o.label}
                </text>
                {view === 'fused' && i < m - 1 && (
                  <line x1={px(chipX(i) + cw + 1)} x2={px(chipX(i + 1) - 1)} y1={chipY + chipH / 2} y2={chipY + chipH / 2} stroke={C_FUSED} strokeWidth={1.4} markerEnd="url(#l18f-ar)" />
                )}
              </g>
            );
          })}
          {arrows.map((a) => (
            <path key={a.key} d={a.d} fill="none" stroke={a.color} strokeWidth={a.faint ? 1.3 : 1.9} strokeOpacity={a.faint ? 0.45 : 0.95} markerEnd="url(#l18f-ar)" />
          ))}
          {/* líneas de tiempo */}
          {laneRow(eager, yT, 'Eager', C_KERNEL, progE)}
          {laneRow(fused, yT2, english ? 'Fused' : narrow ? 'Fusión' : 'Fusionado', C_FUSED, progF)}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={tx(t)} x2={tx(t)} y1={yT2 + laneH} y2={yAx} stroke="var(--viz-grid)" />
              <text x={tx(t)} y={yAx + 12} textAnchor={t === 0 ? 'start' : 'middle'} fontSize={10.5} fill="var(--viz-text)" fontFamily="var(--font-mono)">
                {t === 0 ? '0' : fmtUs(t)}
              </text>
            </g>
          ))}
          <line x1={tx(T)} x2={tx(T)} y1={yT - 4} y2={yT2 + laneH + 4} stroke="var(--ink)" strokeOpacity={0.6} />
        </svg>
        <pre style={{ margin: '0.35rem 0 0.4rem', padding: '0.45rem 0.6rem', background: 'var(--surface-2)', borderRadius: 6, fontSize: '0.72rem', lineHeight: 1.45, overflowX: 'auto', fontFamily: 'var(--font-mono)', color: 'var(--ink-2)' }}>
          {(view === 'eager' ? codeEager : codeFused).join('\n')}
        </pre>
        <Legend
          items={[
            { label: english ? 'HBM read' : 'lectura de la HBM', color: C_READ, kind: 'arrow' },
            { label: english ? 'HBM write' : 'escritura en la HBM', color: C_WRITE, kind: 'arrow' },
            { label: 'kernel eager', color: C_KERNEL, kind: 'area' },
            { label: english ? 'fused kernel' : 'kernel fusionado', color: C_FUSED, kind: 'area' },
            { label: english ? 'tensor never written' : 'tensor que nunca se escribe', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
