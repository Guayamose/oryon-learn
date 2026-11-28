import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, LineChart, useWidth, r2, pct } from '@/widgets/kit';
import { occupancy, CC89 } from './lib';

/*
  Interactivo 5 de m09-l24: calculadora de ocupación (capacidad de cómputo 8.9).
  Pregunta: ¿qué recurso del SM limita cuántos warps de mi kernel pueden estar residentes a la vez?
  Modelo: el de la calculadora de ocupación de NVIDIA con los límites de CC 8.9 (48 warps, 24 bloques, 64 K registros
  asignados en unidades de 256 por warp, 100 KiB de memoria compartida con 1 KiB reservado por bloque), comprobado en el
  laboratorio contra cuOccupancyMaxActiveBlocksPerMultiprocessor. El lector fija hilos por bloque, registros por hilo y
  memoria compartida por bloque; ve los cuatro límites y la ocupación frente al tamaño de bloque.
  Estado inicial: 256 hilos con 64 registros: 4 bloques, 32 de 48 warps (67 %), limitado por los registros.
*/

const LIMIT_COLOR: Record<string, string> = {
  warps: 'var(--viz-1)',
  bloques: 'var(--viz-7)',
  registros: 'var(--viz-2)',
  'memoria compartida': 'var(--viz-3)',
};

export default function OccupancyCalculator({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const resource = (key: string) => english ? ({ warps: 'warps', bloques: 'blocks', registros: 'registers', 'memoria compartida': 'shared memory' } as Record<string, string>)[key] ?? key : key;
  const [threads, setThreads] = useState(256);
  const [regs, setRegs] = useState(64);
  const [smemKB, setSmemKB] = useState(0);
  const [ref, w] = useWidth<HTMLDivElement>(600, 280);
  const smem = smemKB * 1024;
  const o = occupancy(threads, regs, smem);

  const curve = useMemo(() => {
    const pts: [number, number][] = [];
    const ref0: [number, number][] = [];
    for (let t = 32; t <= 1024; t += 32) {
      pts.push([t, 100 * occupancy(t, regs, smem).occupancy]);
      ref0.push([t, 100 * occupancy(t, 16, 0).occupancy]);
    }
    return { pts, ref0 };
  }, [regs, smem]);

  const limits: { k: string; v: number; note: string }[] = [
    { k: 'warps', v: o.byWarps, note: `⌊48 / ${o.warpsPerBlock}⌋` },
    { k: 'bloques', v: o.byBlocks, note: english ? 'CC 8.9 maximum' : 'máximo de CC 8.9' },
    { k: 'registros', v: o.byRegs, note: `⌊4·⌊16384 / ${Math.ceil((regs * 32) / 256) * 256}⌋ / ${o.warpsPerBlock}⌋` },
    { k: 'memoria compartida', v: o.bySmem, note: `⌊102400 / ${Math.ceil((smem + 1024) / 128) * 128}⌋` },
  ];
  const barMax = 26;
  const labelW = 132;
  const barW = w - labelW - 70;
  const barH = 20;

  const reset = () => {
    setThreads(256);
    setRegs(64);
    setSmemKB(0);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Lower registers per thread to 32 and see which limit dominates. Then request 40 KiB of shared memory per block.' : 'Baja los registros por hilo a 32 y mira qué límite manda ahora. Después pide 40 KiB de memoria compartida por bloque.'}
      controls={
        <>
          <Slider label={english ? 'Threads per block' : 'Hilos por bloque'} value={threads} min={32} max={1024} step={32} onChange={(v) => setThreads(Math.round(v))} format={(v) => `${Math.round(v)}`} />
          <Slider label={english ? 'Registers per thread' : 'Registros por hilo'} value={regs} min={16} max={255} step={1} onChange={(v) => setRegs(Math.round(v))} format={(v) => `${Math.round(v)}`} color="var(--viz-2)" />
          <Slider label={english ? 'Shared memory per block (KiB)' : 'Memoria compartida por bloque (KiB)'} value={smemKB} min={0} max={99} step={1} onChange={(v) => setSmemKB(Math.round(v))} format={(v) => `${Math.round(v)}`} color="var(--viz-3)" />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Resident blocks per SM' : 'Bloques residentes por SM'} value={`${o.blocks}`} />
          <Readout label={english ? 'Resident warps per SM' : 'Warps residentes por SM'} value={`${o.warps} ${english ? 'of' : 'de'} ${CC89.maxWarpsPerSM}`} />
          <Readout label={english ? 'Occupancy' : 'Ocupación'} value={pct(o.occupancy, 0)} emphasis />
          <Readout label={english ? 'Limited by' : 'Lo limita'} value={resource(o.limiter)} color={LIMIT_COLOR[o.limiter]} />
          <Readout label={english ? `Registers per warp (${regs} × 32, rounded to a multiple of 256)` : `Registros por warp (${regs} × 32, a múltiplo de 256)`} value={`${Math.ceil((regs * 32) / 256) * 256}`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={limits.length * (barH + 8) + 20} viewBox={`0 0 ${w} ${limits.length * (barH + 8) + 20}`} role="img" aria-label={english ? 'Blocks per SM allowed by each resource' : 'Bloques por SM que permite cada recurso'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <text x={0} y={11} fontSize={10.5} fill="var(--viz-text)">{english ? 'blocks per SM allowed by each resource' : 'bloques por SM que permite cada recurso'}</text>
          {limits.map((l, i) => {
            const y = 18 + i * (barH + 8);
            const len = r2((Math.min(l.v, barMax) / barMax) * barW);
            const binding = l.v === o.blocks;
            return (
              <g key={l.k}>
                <text x={labelW - 8} y={r2(y + barH * 0.68)} textAnchor="end" fontSize={11} fontWeight={binding ? 700 : 400} fill="var(--ink)">{resource(l.k)}</text>
                <rect x={labelW} y={y} width={r2(barW)} height={barH} fill="var(--viz-grid)" opacity={0.35} rx={3} />
                <rect x={labelW} y={y} width={Math.max(len, 1)} height={barH} fill={LIMIT_COLOR[l.k]} opacity={binding ? 0.95 : 0.4} rx={3} />
                {l.v > barMax ? (
                  <text x={r2(labelW + len - 6)} y={r2(y + barH * 0.68)} textAnchor="end" fontSize={11} fontWeight={binding ? 700 : 400} fill="var(--ink)">{`${l.v} (${english ? 'off scale' : 'fuera de escala'})`}</text>
                ) : (
                  <text x={r2(labelW + Math.max(len, 1) + 6)} y={r2(y + barH * 0.68)} fontSize={11} fontWeight={binding ? 700 : 400} fill="var(--ink)">{`${l.v}`}</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <LineChart
          height={220}
          marker={threads}
          endDots={false}
          series={[
            { name: english ? `With ${regs} registers and ${smemKB} KiB` : `Con ${regs} registros y ${smemKB} KiB`, points: curve.pts, color: 'var(--viz-2)' },
            { name: english ? 'Without register or memory limits' : 'Sin límites de registros ni memoria', points: curve.ref0, color: 'var(--ink-3)', dashed: true },
          ]}
          x={{ label: english ? 'threads per block' : 'hilos por bloque', domain: [32, 1024] }}
          y={{ label: english ? 'occupancy (%)' : 'ocupación (%)', domain: [0, 100] }}
        />
      </div>
      <Callout tone={o.occupancy >= 0.99 ? 'good' : o.occupancy >= 0.5 ? 'info' : 'warn'}>
        {english
          ? `Each SM supports ${o.blocks} block${o.blocks === 1 ? '' : 's'} of ${threads} threads: ${o.warps} of 48 warps. The first resource exhausted is ${o.limiter === 'bloques' ? 'the maximum number of blocks (24)' : o.limiter === 'warps' ? 'the maximum number of warps (48)' : o.limiter === 'registros' ? `the register file (${regs} per thread)` : `shared memory (${smemKB} KiB plus 1 KiB reserved per block)`}. ${limits.map((l) => `${resource(l.k)}: ${l.note}`).join('; ')}.`
          : `Cada SM admite ${o.blocks} bloque${o.blocks === 1 ? '' : 's'} de ${threads} hilos: ${o.warps} warps de 48. El recurso que se agota antes es ${o.limiter === 'bloques' ? 'el número máximo de bloques (24)' : o.limiter === 'warps' ? 'el número máximo de warps (48)' : o.limiter === 'registros' ? `el banco de registros (${regs} por hilo)` : `la memoria compartida (${smemKB} KiB más 1 KiB reservado por bloque)`}. ${limits.map((l) => `${l.k}: ${l.note}`).join('; ')}.`}
      </Callout>
    </Widget>
  );
}
