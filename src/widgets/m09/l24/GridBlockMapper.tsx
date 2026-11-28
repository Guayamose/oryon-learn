import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, LiveTex, useWidth, r2, pct } from '@/widgets/kit';
import { occupancy, CC89 } from './lib';

/*
  Interactivo 3 de m09-l24: mapeo de rejilla y bloques.
  Pregunta: ¿qué hilo procesa cada píxel y cuántos hilos se lanzan para nada?
  El lector fija el tamaño de una imagen pequeña y las dimensiones del bloque. Cada píxel se colorea por el bloque
  (o por el warp) que lo procesa, con col = blockIdx.x·blockDim.x + threadIdx.x y fila = blockIdx.y·blockDim.y + threadIdx.y;
  los hilos que caen fuera de la imagen se marcan. Al pinchar un píxel se ven sus índices. Una lectura estima
  cuántos bloques de ese tamaño caben en un SM de capacidad 8.9 (con los registros y la memoria compartida que se fijen).
  Estado inicial: imagen de 21 × 13 con bloques de 8 × 8: rejilla de 3 × 2 bloques y 111 hilos sobrantes.
*/

const BLOCK_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)'];

export default function GridBlockMapper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const limiter = (value: string) => english ? ({ warps: 'warps', bloques: 'blocks', registros: 'registers', 'memoria compartida': 'shared memory' } as Record<string, string>)[value] ?? value : value;
  const [W, setW] = useState(21);
  const [H, setH] = useState(13);
  const [bx, setBx] = useState(8);
  const [by, setBy] = useState(8);
  const [colorBy, setColorBy] = useState<'block' | 'warp'>('block');
  const [regs, setRegs] = useState(32);
  const [sel, setSel] = useState<[number, number]>([13, 9]);
  const [ref, w] = useWidth<HTMLDivElement>(600, 280);

  const gx = Math.ceil(W / bx);
  const gy = Math.ceil(H / by);
  const cols = gx * bx;
  const rows = gy * by;
  const launched = cols * rows;
  const wasted = launched - W * H;
  const threads = bx * by;
  const occ = occupancy(threads, regs, 0);

  const padL = 22;
  const padT = 18;
  const cell = r2(Math.max(5, Math.min(22, (w - padL - 6) / cols, 380 / rows)));
  const svgW = w;
  const svgH = r2(padT + rows * cell + 8);

  const [sc, sr] = sel;
  const selIn = sc < cols && sr < rows;
  const sbx = Math.floor(sc / bx);
  const sby = Math.floor(sr / by);
  const stx = sc % bx;
  const sty = sr % by;
  const lin = sty * bx + stx;
  const swarp = Math.floor(lin / 32);
  const slane = lin % 32;
  const outside = sc >= W || sr >= H;

  const reset = () => {
    setW(21);
    setH(13);
    setBx(8);
    setBy(8);
    setColorBy('block');
    setRegs(32);
    setSel([13, 9]);
  };

  const blockColor = (c: number, r: number) => {
    const b = Math.floor(r / by) * gx + Math.floor(c / bx);
    return BLOCK_COLORS[(Math.floor(r / by) * 3 + Math.floor(c / bx)) % BLOCK_COLORS.length] ?? BLOCK_COLORS[b % 8];
  };
  const warpColor = (c: number, r: number) => {
    const l = (r % by) * bx + (c % bx);
    return BLOCK_COLORS[Math.floor(l / 32) % BLOCK_COLORS.length];
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Click a pixel to see which thread processes it. Try 32 × 1 and 8 × 8 blocks and color by warp: which pixels share a warp?' : 'Pincha un píxel para ver qué hilo lo procesa. Prueba bloques de 32 × 1 y de 8 × 8 y colorea por warp: ¿qué píxeles comparten warp?'}
      controls={
        <>
          <Slider label={english ? 'Image width' : 'Ancho de la imagen'} value={W} min={4} max={48} step={1} onChange={(v) => setW(Math.round(v))} format={(v) => `${Math.round(v)} px`} />
          <Slider label={english ? 'Image height' : 'Alto de la imagen'} value={H} min={4} max={32} step={1} onChange={(v) => setH(Math.round(v))} format={(v) => `${Math.round(v)} px`} />
          <Segmented label="blockDim.x" value={String(bx)} options={[4, 8, 16, 32].map((v) => ({ value: String(v), label: String(v) }))} onChange={(v) => setBx(Number(v))} />
          <Segmented label="blockDim.y" value={String(by)} options={[1, 2, 4, 8, 16].map((v) => ({ value: String(v), label: String(v) }))} onChange={(v) => setBy(Number(v))} />
          <Segmented
            label={english ? 'Color by' : 'Colorear por'}
            value={colorBy}
            options={[
              { value: 'block', label: english ? 'Block' : 'Bloque' },
              { value: 'warp', label: english ? 'Warp within block' : 'Warp dentro del bloque' },
            ]}
            onChange={setColorBy}
          />
          <Slider label={english ? 'Registers per thread (for occupancy)' : 'Registros por hilo (para la ocupación)'} value={regs} min={16} max={128} step={8} onChange={(v) => setRegs(Math.round(v))} format={(v) => `${Math.round(v)}`} />
        </>
      }
      readouts={
        <>
          <Readout label="gridDim" value={`(${gx}, ${gy})  ·  ${gx * gy} ${english ? 'blocks' : 'bloques'}`} />
          <Readout label={english ? 'Threads launched' : 'Hilos lanzados'} value={`${launched} ${english ? 'for' : 'para'} ${W * H} ${english ? 'pixels' : 'píxeles'}`} />
          <Readout label={english ? 'Threads outside the image' : 'Hilos fuera de la imagen'} value={`${wasted} (${pct(wasted / launched, 0)})`} color={wasted ? 'var(--viz-8)' : undefined} />
          <Readout label={threads % 32 ? (english ? `Warps per block (last has ${threads % 32} of 32 threads)` : `Warps por bloque (el último con ${threads % 32} de 32 hilos)`) : (english ? 'Warps per block' : 'Warps por bloque')} value={`${occ.warpsPerBlock}`} />
          <Readout label={english ? 'Blocks per SM (CC 8.9)' : 'Bloques por SM (CC 8.9)'} value={`${occ.blocks}`} />
          <Readout label={english ? `Occupancy (${occ.warps} of ${CC89.maxWarpsPerSM} warps)` : `Ocupación (${occ.warps} de ${CC89.maxWarpsPerSM} warps)`} value={pct(occ.occupancy, 0)} emphasis />
          <Readout label={english ? 'Limited by' : 'Lo limita'} value={limiter(occ.limiter)} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label={english ? 'Image pixels colored by the block or warp processing them' : 'Píxeles de la imagen coloreados por el bloque o el warp que los procesa'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {Array.from({ length: rows }, (_, r) =>
            Array.from({ length: cols }, (_, c) => {
              const inside = c < W && r < H;
              const col = colorBy === 'block' ? blockColor(c, r) : warpColor(c, r);
              return (
                <rect
                  key={`${r}-${c}`}
                  x={r2(padL + c * cell)}
                  y={r2(padT + r * cell)}
                  width={cell}
                  height={cell}
                  fill={inside ? col : 'var(--surface)'}
                  fillOpacity={inside ? 0.42 : 1}
                  stroke={inside ? 'var(--surface)' : 'var(--viz-8)'}
                  strokeWidth={inside ? 0.6 : 0.8}
                  strokeDasharray={inside ? undefined : '2 2'}
                  onClick={() => setSel([c, r])}
                  style={{ cursor: 'pointer' }}
                />
              );
            }),
          )}
          {/* fronteras de bloque */}
          {Array.from({ length: gx + 1 }, (_, k) => (
            <line key={`vx${k}`} x1={r2(padL + k * bx * cell)} x2={r2(padL + k * bx * cell)} y1={padT} y2={r2(padT + rows * cell)} stroke="var(--ink)" strokeWidth={1.5} />
          ))}
          {Array.from({ length: gy + 1 }, (_, k) => (
            <line key={`hy${k}`} x1={padL} x2={r2(padL + cols * cell)} y1={r2(padT + k * by * cell)} y2={r2(padT + k * by * cell)} stroke="var(--ink)" strokeWidth={1.5} />
          ))}
          {/* borde de la imagen */}
          <rect x={padL} y={padT} width={r2(W * cell)} height={r2(H * cell)} fill="none" stroke="var(--viz-1)" strokeWidth={2.5} />
          {/* índices de bloque */}
          {Array.from({ length: gx }, (_, k) => (
            <text key={`bxl${k}`} x={r2(padL + (k + 0.5) * bx * cell)} y={12} textAnchor="middle" fontSize={10} fill="var(--viz-text)">{`x ${k}`}</text>
          ))}
          {Array.from({ length: gy }, (_, k) => (
            <text key={`byl${k}`} x={padL - 4} y={r2(padT + (k + 0.5) * by * cell + 3)} textAnchor="end" fontSize={10} fill="var(--viz-text)">{`y${k}`}</text>
          ))}
          {selIn && <rect x={r2(padL + sc * cell)} y={r2(padT + sr * cell)} width={cell} height={cell} fill="none" stroke="var(--ink)" strokeWidth={2.5} pointerEvents="none" />}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'image' : 'imagen', color: 'var(--viz-1)', kind: 'line' },
            { label: english ? 'block boundary' : 'frontera de bloque', color: 'var(--ink)', kind: 'line' },
            { label: english ? 'thread outside image (does nothing)' : 'hilo fuera de la imagen (no hace nada)', color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
      </div>
      {selIn && (
        <>
          <LiveTex
            tex={String.raw`(\text{col}, \text{fila}) = (${sbx}\cdot${bx} + ${stx},\ ${sby}\cdot${by} + ${sty}) = (${sc}, ${sr})`}
            caption={english ? `blockIdx = (${sbx}, ${sby}), threadIdx = (${stx}, ${sty}); within the block it is thread ${lin}: warp ${swarp}, lane ${slane}.` : `blockIdx = (${sbx}, ${sby}), threadIdx = (${stx}, ${sty}); dentro del bloque es el hilo ${lin}: warp ${swarp}, carril ${slane}.`}
          />
          <Callout tone={outside ? 'warn' : 'info'}>
            {english ? outside
              ? 'This thread exists because the grid must cover the image with whole blocks, but it lies outside: the check if (col < W && fila < H) prevents it writing outside the array.'
              : 'Consecutive lanes of a warp run through threadIdx.x, that is, consecutive columns in one row: if the image is stored by rows, their accesses are contiguous.'
            : outside
              ? `Este hilo existe porque la rejilla tiene que cubrir la imagen con bloques enteros, pero cae fuera: la comprobación if (col < W && fila < H) evita que escriba fuera del array.`
              : `Los carriles consecutivos de un warp recorren threadIdx.x, es decir, columnas consecutivas de una misma fila: si la imagen está guardada por filas, sus accesos son contiguos.`}
          </Callout>
        </>
      )}
    </Widget>
  );
}
