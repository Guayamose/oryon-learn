import { useState } from 'react';
import { Widget, Segmented, Readout, Legend, Callout, RichText, Player, useStepper, useWidth, useNarrow, r2, num, fmtBytes } from '@/widgets/kit';
import { REF, occupancyModel } from './lib';

/*
  Interactivo 1 de m09-l25: matmul por tiles en un bloque de hilos.
  Pregunta: ¿qué hace exactamente un bloque de T × T hilos en el kernel por tiles, y qué gana y qué paga al cambiar T?
  C = AB con n = 128 (dibujado; las cifras de rendimiento son de n = 2048). El bloque resaltado calcula un tile de C.
  En cada vuelta del bucle externo: carga cooperativa (cada hilo trae un elemento de A y uno de B a memoria compartida),
  __syncthreads, T productos acumulados en un registro por hilo leyendo una fila de As y una columna de Bs, y otro
  __syncthreads antes de sobrescribir los tiles. El hilo seleccionado (pincha en el tile de C) muestra sus lecturas.
  Las lecturas: lecturas globales del hilo frente al kernel ingenuo, bytes globales por flop (4/T en float32), memoria
  compartida por bloque (8T² B), ocupación según las reglas de la RTX 4060 (con los registros por hilo que informa el
  compilador en el laboratorio) y los GFLOP/s medidos en el laboratorio.
*/

const N = 128;
const SUB = 4; // subpasos de acumulación por tile

type Phase = { t: number; kind: 'load' | 'sync1' | 'acc' | 'sync2'; sub: number };

function phaseOf(step: number): Phase {
  const per = 3 + SUB;
  const t = Math.floor(step / per);
  const r = step % per;
  if (r === 0) return { t, kind: 'load', sub: 0 };
  if (r === 1) return { t, kind: 'sync1', sub: 0 };
  if (r < 2 + SUB) return { t, kind: 'acc', sub: r - 2 };
  return { t, kind: 'sync2', sub: 0 };
}

export default function TiledMatmulBlock() {
  const [T, setT] = useState(16);
  const [sel, setSel] = useState<[number, number]>([3, 5]);
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const nt = N / T;
  const total = nt * (3 + SUB);
  const stepper = useStepper(total, { interval: T === 8 ? 140 : T === 16 ? 220 : 320 });
  const ph = phaseOf(Math.min(stepper.step, total - 1));
  const [ty, tx] = [sel[0] % T, sel[1] % T];
  const bi = 1;
  const bj = 2 % nt;

  // k completados por el hilo tras este paso
  const kDone = ph.t * T + (ph.kind === 'acc' ? Math.round(((ph.sub + 1) * T) / SUB) : ph.kind === 'sync2' ? T : 0);
  const loadsTiled = 2 * (ph.t + 1);
  const occ = occupancyModel(T);
  const meas = REF.tiled.find((r) => r.T === T)!;

  // geometría
  const gap = narrow ? 8 : 16;
  const side = r2(Math.min(170, (w - 2 * gap) / 3));
  const e = side / N;
  const top = 20;
  const smTop = top + side + 40;
  const smSide = r2(Math.min(narrow ? (w - 2 * gap) / 3 : 150, (w - 2 * gap) / 3));
  const c = smSide / T;
  const H = r2(smTop + smSide + 30);

  const kLo = ph.kind === 'acc' ? Math.round((ph.sub * T) / SUB) : 0;
  const kHi = ph.kind === 'acc' ? Math.round(((ph.sub + 1) * T) / SUB) : 0;
  const sync = ph.kind === 'sync1' || ph.kind === 'sync2';

  const reset = () => {
    setT(16);
    setSel([3, 5]);
    stepper.reset();
  };

  const phaseText =
    ph.kind === 'load'
      ? `Tile ${ph.t + 1} de ${nt}: carga cooperativa. Cada uno de los ${T * T} hilos trae un elemento de A y uno de B a memoria compartida.`
      : ph.kind === 'sync1'
        ? `__syncthreads(): nadie empieza a multiplicar hasta que los ${T * T} hilos han escrito su parte de los dos tiles.`
        : ph.kind === 'acc'
          ? `Acumulación, k = ${ph.t * T + kLo} … ${ph.t * T + kHi - 1}: cada hilo lee una fila de As y una columna de Bs (memoria compartida) y suma en su registro.`
          : `__syncthreads(): nadie sobrescribe los tiles con los siguientes mientras otro hilo aún los lee.`;

  // dibuja una matriz global con su rejilla de tiles y el resaltado
  const GlobalMat = ({ name, ox, hl, hlColor }: { name: string; ox: number; hl: { r: number; c: number; h: number; w: number }[]; hlColor: string }) => (
    <g transform={`translate(${ox}, ${top})`}>
      <text x={r2(side / 2)} y={-6} textAnchor="middle" fontSize={12} fontWeight={650} fill="var(--ink)">{name}</text>
      <rect width={side} height={side} fill="var(--surface)" stroke="var(--line)" />
      {Array.from({ length: nt - 1 }, (_, q) => (
        <g key={q}>
          <line x1={r2((q + 1) * T * e)} x2={r2((q + 1) * T * e)} y1={0} y2={side} stroke="var(--viz-grid)" strokeWidth={0.7} />
          <line y1={r2((q + 1) * T * e)} y2={r2((q + 1) * T * e)} x1={0} x2={side} stroke="var(--viz-grid)" strokeWidth={0.7} />
        </g>
      ))}
      {hl.map((h, q) => (
        <rect key={q} x={r2(h.c * e)} y={r2(h.r * e)} width={r2(h.w * e)} height={r2(h.h * e)} fill={hlColor} fillOpacity={q === 0 ? 0.18 : 0.6} stroke={hlColor} strokeWidth={q === 0 ? 1 : 0} />
      ))}
    </g>
  );

  const rowA = bi * T + ty;
  const colB = bj * T + tx;
  const tA = ph.t * T;

  return (
    <Widget
      onReset={reset}
      hint="Reproduce la animación y cambia T. Pincha en el tile de C (abajo a la derecha) para elegir otro hilo."
      controls={
        <>
          <Segmented
            label="Tamaño del tile $T$"
            value={String(T)}
            options={[8, 16, 32].map((x) => ({ value: String(x), label: `${x} × ${x}` }))}
            onChange={(v) => {
              setT(Number(v));
              stepper.reset();
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Lecturas globales del hilo hasta ahora: tiles / ingenuo" value={`${loadsTiled} / ${2 * Math.max(kDone, 0)}`} />
          <Readout label="Al terminar (n = 128): tiles / ingenuo" value={`${(2 * N) / T} / ${2 * N}`} emphasis />
          <Readout label="Bytes globales por flop (ingenuo: 4)" value={num(4 / T, 3)} />
          <Readout label="Memoria compartida por bloque" value={fmtBytes(8 * T * T)} color="var(--viz-3)" />
          <Readout label={`Bloques por SM (límite: ${occ.limiter})`} value={`${occ.blocks}`} />
          <Readout label="Ocupación teórica" value={`${num(occ.occupancy * 100, 0)} %`} />
          <Readout label="Medido, n = 2048: tiles / ingenuo (GFLOP/s)" value={`${num(meas.gflops, 0)} / ${num(REF.naiveGflops, 0)}`} color="var(--viz-2)" />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Matrices A, B y C en memoria global, los tiles en memoria compartida y los acumuladores del bloque" style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <GlobalMat
            name="A (global)"
            ox={0}
            hlColor="var(--viz-2)"
            hl={[
              { r: bi * T, c: 0, h: T, w: N },
              ...(ph.kind === 'load' ? [{ r: bi * T, c: tA, h: T, w: T }] : []),
              ...(ph.kind === 'load' ? [{ r: rowA, c: tA + tx, h: 1, w: 1 }] : []),
            ]}
          />
          <GlobalMat
            name="B (global)"
            ox={r2(side + gap)}
            hlColor="var(--viz-3)"
            hl={[
              { r: 0, c: bj * T, h: N, w: T },
              ...(ph.kind === 'load' ? [{ r: tA, c: bj * T, h: T, w: T }] : []),
              ...(ph.kind === 'load' ? [{ r: tA + ty, c: colB, h: 1, w: 1 }] : []),
            ]}
          />
          <GlobalMat name="C (global)" ox={r2(2 * (side + gap))} hlColor="var(--viz-5)" hl={[{ r: bi * T, c: bj * T, h: T, w: T }]} />
          {/* flechas de carga */}
          {ph.kind === 'load' && (
            <g stroke="var(--accent)" strokeWidth={1.5} fill="none" markerEnd="">
              <path d={`M${r2((tA + T / 2) * e)},${r2(top + (bi * T + T) * e + 2)} L${r2(smSide / 2)},${r2(smTop - 14)}`} strokeDasharray="4 3" />
              <path d={`M${r2(side + gap + (bj * T + T / 2) * e)},${r2(top + (tA + T) * e + 2)} L${r2(smSide + gap + smSide / 2)},${r2(smTop - 14)}`} strokeDasharray="4 3" />
            </g>
          )}
          {/* memoria compartida */}
          {[0, 1].map((m) => {
            const ox = r2(m * (smSide + gap));
            const color = m === 0 ? 'var(--viz-2)' : 'var(--viz-3)';
            return (
              <g key={m} transform={`translate(${ox}, ${smTop})`}>
                <text x={r2(smSide / 2)} y={-6} textAnchor="middle" fontSize={11.5} fontWeight={650} fill="var(--ink)">{m === 0 ? 'As (compartida)' : 'Bs (compartida)'}</text>
                <rect width={smSide} height={smSide} fill={color} fillOpacity={0.14} stroke={sync ? 'var(--viz-8)' : 'var(--line)'} strokeWidth={sync ? 2.5 : 1} />
                {ph.kind === 'acc' &&
                  (m === 0 ? (
                    <>
                      <rect x={0} y={r2(ty * c)} width={smSide} height={r2(c)} fill={color} fillOpacity={0.3} />
                      <rect x={r2(kLo * c)} y={r2(ty * c)} width={r2((kHi - kLo) * c)} height={r2(c)} fill={color} fillOpacity={0.85} />
                    </>
                  ) : (
                    <>
                      <rect x={r2(tx * c)} y={0} width={r2(c)} height={smSide} fill={color} fillOpacity={0.3} />
                      <rect x={r2(tx * c)} y={r2(kLo * c)} width={r2(c)} height={r2((kHi - kLo) * c)} fill={color} fillOpacity={0.85} />
                    </>
                  ))}
                {ph.kind === 'load' && <rect x={r2(tx * c)} y={r2(ty * c)} width={r2(Math.max(2, c))} height={r2(Math.max(2, c))} fill={color} />}
              </g>
            );
          })}
          {/* acumuladores (registros) del tile de C */}
          <g transform={`translate(${r2(2 * (smSide + gap))}, ${smTop})`}>
            <text x={r2(smSide / 2)} y={-6} textAnchor="middle" fontSize={11.5} fontWeight={650} fill="var(--ink)">{narrow ? 'C (registros)' : 'C: un registro por hilo'}</text>
            <rect width={smSide} height={smSide} fill="var(--viz-5)" fillOpacity={r2(0.06 + 0.5 * (kDone / N))} stroke="var(--line)" />
            <rect
              x={0}
              y={0}
              width={smSide}
              height={smSide}
              fill="transparent"
              style={{ cursor: 'pointer' }}
              onClick={(ev) => {
                const rect = (ev.target as SVGRectElement).getBoundingClientRect();
                const px = ((ev.clientX - rect.left) / rect.width) * T;
                const py = ((ev.clientY - rect.top) / rect.height) * T;
                setSel([Math.min(T - 1, Math.floor(py)), Math.min(T - 1, Math.floor(px))]);
              }}
            />
            <rect x={r2(tx * c)} y={r2(ty * c)} width={r2(Math.max(3, c))} height={r2(Math.max(3, c))} fill="var(--viz-5)" stroke="var(--ink)" strokeWidth={1} pointerEvents="none" />
          </g>
          <text x={0} y={r2(smTop + smSide + 18)} fontSize={10.5} fill="var(--ink-2)">{narrow ? `hilo (${ty}, ${tx}) · k completados: ${kDone} de ${N}` : `hilo seleccionado (${ty}, ${tx}) · ${T * T} hilos por bloque · k completados: ${kDone} de ${N}`}</text>
        </svg>
      </div>
      <Player stepper={stepper} label={(s) => `paso ${s + 1} / ${total}`} />
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: 'tile de A y lo que lee el hilo', color: 'var(--viz-2)', kind: 'area' },
            { label: 'tile de B y lo que lee el hilo', color: 'var(--viz-3)', kind: 'area' },
            { label: '__syncthreads()', color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
      </div>
      <Callout tone={sync ? 'warn' : 'info'}>
        <RichText text={phaseText} />
      </Callout>
    </Widget>
  );
}
