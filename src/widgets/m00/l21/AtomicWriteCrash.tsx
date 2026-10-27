import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Callout, RichText, Legend, useAnimationFrame } from '@/widgets/kit';
import { crashAt, fatalWindows, writePlan, CHUNKS, T_AXIS, num, r2, useWidth, prefersReducedMotion, type WriteMode, type WOp, type Cell, type FileView } from './lib';

/*
  Interactivo 2 de m00-l21: el corte de luz durante el guardado.
  Pregunta: ¿qué queda en el disco si la luz se va mientras se escribe el checkpoint?
  Dos estrategias a la vez, con el mismo instante de corte: escribir directamente sobre ckpt.pt, o escribir
  ckpt.pt.tmp en el mismo directorio y renombrarlo con os.replace. Cada carril muestra la secuencia de llamadas,
  la caché de páginas (RAM, que el corte borra) y el disco, y lo que encontraría torch.load al reiniciar. La franja
  roja bajo cada línea de tiempo son todos los instantes en los que un corte deja sin ningún checkpoint válido.
*/

const KIND_COLOR: Record<WOp['kind'], string> = {
  open: 'var(--ink-3)',
  write: 'var(--viz-2)',
  flush: 'var(--ink-3)',
  fsync: 'var(--viz-3)',
  close: 'var(--ink-3)',
  replace: 'var(--viz-7)',
};
const CELL: Record<Cell, string> = { v1: 'var(--viz-1)', v2: 'var(--viz-2)', none: 'none' };
const C0 = 5.3;

function Lane({ mode, fsync, c, W, setC }: { mode: WriteMode; fsync: boolean; c: number; W: number; setC: (v: number) => void }) {
  const ops = useMemo(() => writePlan(mode, fsync), [mode, fsync]);
  const fatal = useMemo(() => fatalWindows(mode, fsync), [mode, fsync]);
  const st = crashAt(mode, fsync, c);
  const PL = 4;
  const PR = 8;
  const X = (t: number) => r2(PL + (t / T_AXIS) * (W - PL - PR));
  const narrow = W < 480;
  const labelW = narrow ? 98 : 104;
  const cellW = Math.min(30, (W - labelW - PR - 8) / CHUNKS);
  const BAR_Y = 30;
  const BAR_H = 22;
  const rowsY = 100;
  const ROW = 24;
  const H = rowsY + 16 + ROW + 18 + 2 * ROW + 30;
  const crashX = X(Math.min(c, T_AXIS));

  const fileRow = (f: FileView | undefined, y: number, lost: boolean, key: string) => {
    if (!f) return null;
    return (
      <g key={key} opacity={lost ? 0.45 : 1}>
        <text x={PL + 10} y={y + 14} fontSize={11} fontFamily="var(--font-mono)" fill="var(--ink)">
          {f.name}
        </text>
        {f.cells.map((cell, i) => (
          <rect
            key={i}
            x={r2(labelW + i * cellW)}
            y={y + 2}
            width={r2(cellW - 3)}
            height={16}
            rx={2}
            fill={cell === 'none' ? 'var(--surface)' : CELL[cell]}
            fillOpacity={cell === 'none' ? 1 : 0.85}
            stroke={cell === 'none' ? 'var(--line-strong)' : 'none'}
            strokeDasharray={cell === 'none' ? '3 2' : undefined}
          />
        ))}
      </g>
    );
  };
  const empty = (y: number, text: string) => (
    <text x={PL + 10} y={y + 14} fontSize={11} fill="var(--ink-3)" fontStyle="italic">
      {text}
    </text>
  );

  const verdictY = rowsY + 16 + ROW + 18 + 2 * ROW + 18;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={`Escritura ${mode === 'direct' ? 'directa' : 'atómica'} con corte en el instante ${num(c, 1)}`}>
      <text x={PL} y={12} fontSize={12.5} fontWeight={700} fill="var(--ink)">
        {mode === 'direct' ? 'Escritura directa sobre ckpt.pt' : 'Temporal en el mismo directorio y os.replace'}
      </text>
      {/* línea de tiempo de llamadas */}
      {ops.map((o, i) => {
        const x0 = X(o.t0);
        const w = X(o.t1) - x0;
        const lbl = o.kind === 'write' ? String((o.chunk ?? 0) + 1) : o.kind;
        const fits = lbl.length * 6.2 + 4 < w;
        return (
          <g key={i} style={{ cursor: 'pointer' }} onClick={() => setC(r2((o.t0 + o.t1) / 2))}>
            <rect x={x0} y={BAR_Y} width={r2(Math.max(1, w - 1))} height={BAR_H} rx={2} fill={KIND_COLOR[o.kind]} fillOpacity={o.t1 <= c ? 0.9 : 0.28} />
            {fits && (
              <text x={r2(x0 + w / 2)} y={BAR_Y + 15} fontSize={10.5} textAnchor="middle" fill={o.t1 <= c ? 'var(--ink-inverse)' : 'var(--ink-2)'} fontFamily="var(--font-mono)" style={{ pointerEvents: 'none' }}>
                {lbl}
              </text>
            )}
          </g>
        );
      })}
      {/* ventana fatal */}
      <rect x={X(0)} y={BAR_Y + BAR_H + 4} width={r2(X(T_AXIS) - X(0))} height={7} rx={2} fill="var(--viz-3)" fillOpacity={0.16} />
      {fatal.map(([a, b], i) => (
        <rect key={i} x={X(a)} y={BAR_Y + BAR_H + 4} width={r2(X(b) - X(a))} height={7} rx={2} fill="var(--viz-8)" fillOpacity={0.85} />
      ))}
      <text x={PL} y={BAR_Y + BAR_H + 24} fontSize={10.5} fill="var(--ink-2)">
        {fatal.length ? `franja roja: un corte ahí no deja ningún checkpoint válido` : 'ningún instante de corte deja el disco sin un checkpoint válido'}
      </text>
      {/* cursor del corte */}
      <line x1={crashX} x2={crashX} y1={BAR_Y - 6} y2={BAR_Y + BAR_H + 12} stroke="var(--viz-8)" strokeWidth={2} />
      <path d={`M${r2(crashX - 5)},${BAR_Y - 12} L${r2(crashX + 5)},${BAR_Y - 12} L${crashX},${BAR_Y - 5} Z`} fill="var(--viz-8)" />
      <text x={PL} y={BAR_Y + BAR_H + 40} fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-mono)">
        {st.current ? `en curso: ${narrow ? st.current.code.split("   #")[0] : st.current.code}` : st.done ? 'guardado terminado' : ''}
      </text>
      {/* RAM */}
      <text x={PL} y={rowsY + 10} fontSize={10.5} fontWeight={600} fill="var(--ink-2)">
        CACHÉ DE PÁGINAS (RAM): SE PIERDE EN EL CORTE
      </text>
      {st.ram.length ? st.ram.map((f, i) => fileRow(f, rowsY + 16 + i * ROW, true, `r${i}`)) : empty(rowsY + 16, 'nada pendiente')}
      {/* disco */}
      <text x={PL} y={rowsY + 16 + ROW + 12} fontSize={10.5} fontWeight={600} fill="var(--ink-2)">
        DISCO: LO QUE SOBREVIVE
      </text>
      {st.disk.map((f, i) => fileRow(f, rowsY + 16 + ROW + 18 + i * ROW, false, `d${i}`))}
      {/* veredicto */}
      <text x={PL} y={verdictY} fontSize={11.5} fontWeight={600} fill={st.load.ok ? 'var(--ink)' : 'var(--viz-8)'}>
        {st.load.ok
          ? narrow
            ? `Al reiniciar se carga ${st.load.version === 'v1' ? 'la v1 (la anterior)' : 'la v2 (la nueva)'}`
            : `Al reiniciar, torch.load("ckpt.pt") carga ${st.load.version === 'v1' ? 'la versión anterior (v1)' : 'la nueva (v2)'}`
          : `Al reiniciar: ${narrow && st.load.error!.length > 40 ? 'RuntimeError: …failed finding central directory' : st.load.error}`}
      </text>
    </svg>
  );
}

export default function AtomicWriteCrash() {
  const [c, setC] = useState(C0);
  const [fsync, setFsync] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [ref, W] = useWidth<HTMLDivElement>(640);

  useAnimationFrame((_t, dt) => {
    setC((v) => {
      const nv = v + Math.min(dt, 0.05) * 1.6;
      if (nv >= T_AXIS) {
        setPlaying(false);
        return T_AXIS;
      }
      return nv;
    });
  }, playing);

  const direct = crashAt('direct', fsync, c);
  const atomic = crashAt('atomic', fsync, c);
  const share = (mode: WriteMode) => {
    const win = fatalWindows(mode, fsync);
    return win.length ? win.map(([a, b]) => `t ∈ [${num(a, 1)}, ${num(b, 1)}]`).join(' y ') : 'ninguna';
  };
  const verdict = (s: ReturnType<typeof crashAt>) => (s.load.ok ? `válido (${s.load.version})` : s.load.error!.startsWith('EOF') ? 'vacío: EOFError' : 'corrupto');

  const msg = (() => {
    if (!direct.load.ok && atomic.load.ok)
      return { tone: 'warn' as const, text: `\`open("ckpt.pt", "wb")\` truncó el único checkpoint en cuanto se abrió. Lo que había llegado al disco es un prefijo del zip, sin el directorio central del final: **el entrenamiento entero se ha perdido**. El carril atómico conserva la v1 intacta; el temporal a medias se ignora y se borra al arrancar.` };
    if (!atomic.load.ok)
      return { tone: 'warn' as const, text: `${direct.load.ok ? '' : 'Los dos carriles pierden el checkpoint. '}Sin fsync, \`os.replace\` ha llegado al diario antes que los datos del temporal, que siguen en la caché de páginas. El nombre \`ckpt.pt\` ya apunta al fichero nuevo, incompleto, y el antiguo se liberó al renombrar. Es el fallo de los ficheros de longitud cero de ext4 con asignación diferida.` };
    if (direct.load.ok && direct.load.version === 'v2' && atomic.load.version === 'v1')
      return { tone: 'info' as const, text: 'La escritura directa ya terminó; la atómica aún no ha renombrado y conserva la v1. Las dos están a salvo.' };
    if (direct.done && atomic.done) return { tone: 'good' as const, text: 'Guardado terminado en los dos carriles: ambos tienen la v2 en el disco.' };
    return { tone: 'good' as const, text: 'En este instante un corte no destruye nada en ningún carril. Mueve el corte a la mitad de la escritura.' };
  })();

  return (
    <Widget
      onReset={() => {
        setC(C0);
        setFsync(true);
        setPlaying(false);
      }}
      hint="Arrastra el instante del corte (o pulsa un tramo de la línea de tiempo) y quita el fsync. La franja roja resume todos los cortes posibles."
      controls={
        <>
          <Slider label="Instante del corte" value={c} min={0} max={T_AXIS} step={0.05} onChange={(v) => { setPlaying(false); setC(v); }} format={(v) => `t = ${num(v, 2)}`} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (prefersReducedMotion()) {
                  setC(T_AXIS);
                  return;
                }
                if (c >= T_AXIS - 0.01) setC(0);
                setPlaying(!playing);
              }}
            >
              {playing ? 'Pausa' : 'Reproducir el guardado'}
            </Button>
          </div>
          <Toggle label="fsync antes de cerrar (y de renombrar)" checked={fsync} onChange={setFsync} />
        </>
      }
      readouts={
        <>
          <Readout label="Directa, tras el corte" value={verdict(direct)} emphasis={!direct.load.ok} />
          <Readout label="Atómica, tras el corte" value={verdict(atomic)} emphasis={!atomic.load.ok} />
          <Readout label="Ventana fatal, directa" value={share('direct')} />
          <Readout label="Ventana fatal, atómica" value={share('atomic')} />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gap: '0.6rem' }}>
        <Legend
          items={[
            { label: 'v1: el checkpoint anterior', color: 'var(--viz-1)', kind: 'area' },
            { label: 'v2: el que se está guardando', color: 'var(--viz-2)', kind: 'area' },
            { label: 'fsync', color: 'var(--viz-3)', kind: 'area' },
            { label: 'os.replace', color: 'var(--viz-7)', kind: 'area' },
            { label: 'corte de luz', color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
        <Lane mode="direct" fsync={fsync} c={c} W={W} setC={(v) => { setPlaying(false); setC(v); }} />
        <div style={{ borderTop: '1px solid var(--line)' }} />
        <Lane mode="atomic" fsync={fsync} c={c} W={W} setC={(v) => { setPlaying(false); setC(v); }} />
      </div>
    </Widget>
  );
}
