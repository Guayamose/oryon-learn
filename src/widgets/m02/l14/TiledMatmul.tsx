import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Readout, Player, Legend, RichText, Tex, useStepper } from '@/widgets/kit';
import { useElementWidth } from './lib';

/*
  Multiplicación por bloques (teselas) y reparto entre GPUs.
  Pregunta: ¿por qué multiplicar por bloques da el mismo resultado y por qué el hardware lo agradece?
  Modo teselas: C_IJ se acumula como suma de productos A_IL B_LJ; cada celda de C muestra qué fracción
  de su producto escalar lleva sumada. Las lecturas cuentan cuántas operaciones se hacen por cada número
  traído de la memoria lenta (≈ b). Modos de 2 GPU: partir B por columnas no exige comunicar nada;
  partir A por columnas y B por filas deja dos sumas parciales que hay que sumar (all-reduce).
*/

const N = 12;
type Mode = 'tiles' | 'col' | 'row';

const COL = {
  A: 'var(--viz-1)',
  B: 'var(--viz-2)',
  C: 'var(--viz-5)',
  g1: 'var(--viz-1)',
  g2: 'var(--viz-2)',
};

interface GridProps {
  cell: number;
  b: number;
  fill: (i: number, j: number) => { color?: string; alpha?: number; split?: [string, string] };
  hl?: { r0: number; c0: number; rows: number; cols: number; color: string } | null;
  splitLine?: 'v' | 'h' | null;
}

/** Matriz n×n dibujada como rejilla, con bordes de tesela y un recuadro opcional. */
function Grid({ cell, b, fill, hl, splitLine }: GridProps) {
  const size = cell * N;
  const cells: ReactNode[] = [];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const f = fill(i, j);
      if (f.split) {
        const x = j * cell;
        const y = i * cell;
        cells.push(
          <g key={`${i}-${j}`}>
            <polygon points={`${x},${y} ${x + cell},${y} ${x},${y + cell}`} fill={f.split[0]} fillOpacity={0.55} />
            <polygon points={`${x + cell},${y} ${x + cell},${y + cell} ${x},${y + cell}`} fill={f.split[1]} fillOpacity={0.55} />
          </g>,
        );
      } else if (f.color && (f.alpha ?? 0) > 0)
        cells.push(<rect key={`${i}-${j}`} x={j * cell} y={i * cell} width={cell} height={cell} fill={f.color} fillOpacity={f.alpha} />);
    }
  const lines: ReactNode[] = [];
  for (let t = 0; t <= N; t++) {
    const major = t % b === 0;
    lines.push(<line key={`h${t}`} x1={0} x2={size} y1={t * cell} y2={t * cell} stroke={major ? 'var(--ink-3)' : 'var(--viz-grid)'} strokeWidth={major ? 1.1 : 0.6} />);
    lines.push(<line key={`v${t}`} y1={0} y2={size} x1={t * cell} x2={t * cell} stroke={major ? 'var(--ink-3)' : 'var(--viz-grid)'} strokeWidth={major ? 1.1 : 0.6} />);
  }
  return (
    <svg width={size + 2} height={size + 2} viewBox={`-1 -1 ${size + 2} ${size + 2}`} style={{ display: 'block', overflow: 'visible' }} aria-hidden="true">
      <rect x={0} y={0} width={size} height={size} fill="var(--viz-surface)" />
      {cells}
      {lines}
      {splitLine === 'v' && <line x1={size / 2} x2={size / 2} y1={-4} y2={size + 4} stroke="var(--ink)" strokeWidth={2} strokeDasharray="4 3" />}
      {splitLine === 'h' && <line y1={size / 2} y2={size / 2} x1={-4} x2={size + 4} stroke="var(--ink)" strokeWidth={2} strokeDasharray="4 3" />}
      {hl && <rect x={hl.c0 * cell} y={hl.r0 * cell} width={hl.cols * cell} height={hl.rows * cell} fill="none" stroke={hl.color} strokeWidth={2.5} rx={1.5} />}
    </svg>
  );
}

function Labeled({ tex, sub, children }: { tex: string; sub?: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div style={{ fontSize: 14, minHeight: 20 }}>
        <Tex>{tex}</Tex>
      </div>
      {children}
      {sub && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center', maxWidth: '20ch', lineHeight: 1.3, minHeight: '2.6em' }}><RichText text={sub} /></div>}
    </div>
  );
}

const Op = ({ children }: { children: ReactNode }) => <div style={{ fontSize: 18, color: 'var(--ink-2)', alignSelf: 'center', marginTop: -10 }}>{children}</div>;

/**
 * Producto por teselas: C_IJ = Σ_L A_IL B_LJ animado, con la reutilización de datos que lo hace rápido,
 * y los dos repartos de una capa lineal entre GPUs (por columnas y por filas).
 */
export default function TiledMatmul({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('tiles');
  const [b, setB] = useState(4);
  const T = N / b;
  const total = T * T * T;
  const stepper = useStepper(total, { interval: b >= 6 ? 900 : b === 4 ? 520 : 260 });
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(720);

  const s = Math.min(stepper.step, total - 1);
  const I = Math.floor(s / (T * T));
  const J = Math.floor(s / T) % T;
  const L = s % T;

  // tamaño de celda: tres rejillas y dos operadores en una fila
  const cell = Math.max(6, Math.min(16, Math.floor((width - 60) / (3 * N + 2))));

  const chooseB = (v: string) => {
    setB(Number(v));
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const reset = () => {
    setMode('tiles');
    setB(4);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };

  const tileOrder = (ti: number, tj: number) => ti * T + tj;
  const cur = tileOrder(I, J);

  const grids = useMemo(() => {
    if (mode === 'tiles') {
      const fa = (i: number, j: number) => {
        const ti = Math.floor(i / b);
        const tj = Math.floor(j / b);
        if (ti === I && tj === L) return { color: COL.A, alpha: 0.6 };
        if (ti === I) return { color: COL.A, alpha: 0.12 };
        return {};
      };
      const fb = (i: number, j: number) => {
        const ti = Math.floor(i / b);
        const tj = Math.floor(j / b);
        if (ti === L && tj === J) return { color: COL.B, alpha: 0.6 };
        if (tj === J) return { color: COL.B, alpha: 0.12 };
        return {};
      };
      const fc = (i: number, j: number) => {
        const o = tileOrder(Math.floor(i / b), Math.floor(j / b));
        if (o < cur) return { color: COL.C, alpha: 0.7 };
        if (o === cur) return { color: COL.C, alpha: 0.12 + (0.58 * (L + 1)) / T };
        return {};
      };
      return {
        A: <Grid cell={cell} b={b} fill={fa} hl={{ r0: I * b, c0: L * b, rows: b, cols: b, color: COL.A }} />,
        B: <Grid cell={cell} b={b} fill={fb} hl={{ r0: L * b, c0: J * b, rows: b, cols: b, color: COL.B }} />,
        C: <Grid cell={cell} b={b} fill={fc} hl={{ r0: I * b, c0: J * b, rows: b, cols: b, color: COL.C }} />,
      };
    }
    const half = N / 2;
    if (mode === 'col') {
      return {
        A: <Grid cell={cell} b={N} fill={() => ({ color: 'var(--ink-3)', alpha: 0.22 })} />,
        B: <Grid cell={cell} b={N} fill={(_i, j) => ({ color: j < half ? COL.g1 : COL.g2, alpha: 0.45 })} splitLine="v" />,
        C: <Grid cell={cell} b={N} fill={(_i, j) => ({ color: j < half ? COL.g1 : COL.g2, alpha: 0.45 })} splitLine="v" />,
      };
    }
    return {
      A: <Grid cell={cell} b={N} fill={(_i, j) => ({ color: j < half ? COL.g1 : COL.g2, alpha: 0.45 })} splitLine="v" />,
      B: <Grid cell={cell} b={N} fill={(i) => ({ color: i < half ? COL.g1 : COL.g2, alpha: 0.45 })} splitLine="h" />,
      C: <Grid cell={cell} b={N} fill={() => ({ split: [COL.g1, COL.g2] })} />,
    };
  }, [mode, b, I, J, L, T, cell, cur]); // eslint-disable-line react-hooks/exhaustive-deps

  // lecturas
  const loadsTiled = (2 * N ** 3) / b + N * N; // teselas de A y B leídas + C escrita una vez
  const intensity = (2 * N ** 3) / loadsTiled;
  const fastWords = 3 * b * b;

  let banner = '';
  if (mode === 'tiles') {
    banner = (en ? `Step ${s + 1} of ${total}: $\\mat{C}_{${I + 1}${J + 1}} \\mathrel{+}= \\mat{A}_{${I + 1}${L + 1}}\\,\\mat{B}_{${L + 1}${J + 1}}$. The $\\mat{C}$ tile has accumulated ${(L + 1) * b} of the ${N} terms of each dot product. While it accumulates, $\\mat{C}_{${I + 1}${J + 1}}$ stays in fast memory, and each number in the $\\mat{A}$ and $\\mat{B}$ tiles is used ${b} times.` : `Paso ${s + 1} de ${total}: $\\mat{C}_{${I + 1}${J + 1}} \\mathrel{+}= \\mat{A}_{${I + 1}${L + 1}}\\,\\mat{B}_{${L + 1}${J + 1}}$. La tesela de $\\mat{C}$ lleva sumados ${(L + 1) * b} de los ${N} términos de cada producto escalar. Mientras se acumula, $\\mat{C}_{${I + 1}${J + 1}}$ no sale de la memoria rápida, y cada número de las teselas de $\\mat{A}$ y $\\mat{B}$ se usa ${b} veces.`);
  } else if (mode === 'col') {
    banner = (en ? 'Column parallelism: $\\mat{B} = [\\,\\mat{B}_1 \\;\\, \\mat{B}_2\\,]$ and $\\mat{A}\\mat{B} = [\\,\\mat{A}\\mat{B}_1 \\;\\, \\mat{A}\\mat{B}_2\\,]$. Each GPU needs a full copy of $\\mat{A}$ (gray), computes its half of the columns of $\\mat{C}$, and does not need to communicate with the other.' : 'Paralelismo por columnas: $\\mat{B} = [\\,\\mat{B}_1 \\;\\, \\mat{B}_2\\,]$ y $\\mat{A}\\mat{B} = [\\,\\mat{A}\\mat{B}_1 \\;\\, \\mat{A}\\mat{B}_2\\,]$. Cada GPU necesita una copia entera de $\\mat{A}$ (gris), calcula su mitad de columnas de $\\mat{C}$ y no tiene que hablar con la otra.');
  } else {
    banner = (en ? 'Row parallelism: $\\mat{A} = [\\,\\mat{A}_1 \\;\\, \\mat{A}_2\\,]$ is split by columns and $\\mat{B}$ by rows, so $\\mat{A}\\mat{B} = \\mat{A}_1\\mat{B}_1 + \\mat{A}_2\\mat{B}_2$. Each GPU computes an entire but incomplete $n \\times n$ matrix (each cell of $\\mat{C}$ mixes both contributions), and they must be added by an all-reduce.' : 'Paralelismo por filas: $\\mat{A} = [\\,\\mat{A}_1 \\;\\, \\mat{A}_2\\,]$ por columnas y $\\mat{B}$ por filas, así que $\\mat{A}\\mat{B} = \\mat{A}_1\\mat{B}_1 + \\mat{A}_2\\mat{B}_2$. Cada GPU calcula una matriz $n \\times n$ entera pero incompleta (cada celda de $\\mat{C}$ mezcla las dos aportaciones) y hay que sumarlas: una reducción global (all-reduce).');
  }

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={mode === 'tiles' ? (en ? "Press ▶ or advance step by step; change the tile size $b$. Then inspect the two GPU partitions." : "Pulsa ▶ o avanza paso a paso; cambia el tamaño de tesela $b$. Después mira los dos repartos entre GPUs.") : (en ? "Compare what each GPU stores and communicates." : "Compara qué guarda cada GPU y qué tiene que comunicar.")}
      controls={
        <>
          <Segmented
            label={en ? "View" : "Vista"}
            value={mode}
            onChange={(v) => {
              setMode(v);
              stepper.setPlaying(false);
            }}
            options={[
              { value: 'tiles', label: (en ? "Tiles" : "Teselas") },
              { value: 'col', label: (en ? "2 GPUs: columns" : "2 GPU: columnas") },
              { value: 'row', label: (en ? "2 GPUs: rows" : "2 GPU: filas") },
            ]}
          />
          {mode === 'tiles' && (
            <Segmented
              label={en ? "Tile size $b$" : "Tamaño de tesela $b$"}
              value={String(b)}
              onChange={chooseB}
              options={[2, 3, 4, 6].map((v) => ({ value: String(v), label: `${v}×${v}` }))}
            />
          )}
        </>
      }
      readouts={
        mode === 'tiles' ? (
          <>
            <Readout label={en ? "Tile products $(n/b)^3$" : "Productos de teselas $(n/b)^3$"} value={`${total}`} />
            <Readout label={en ? "Fast memory needed $3b^2$" : "Memoria rápida necesaria $3b^2$"} value={`${fastWords} ${en ? "numbers" : "números"}`} />
            <Readout label={en ? "Slow memory reads" : "Lecturas de memoria lenta"} value={`${Math.round(loadsTiled)} (${en ? "without tiling" : "sin teselas"}: ${2 * N ** 3 + N * N})`} />
            <Readout label={en ? "Operations per number read" : "Operaciones por número leído"} value={`${intensity.toFixed(2)} ≈ b`} emphasis />
          </>
        ) : mode === 'col' ? (
          <>
            <Readout label={en ? "Each GPU stores" : "Cada GPU guarda"} value={(en ? `all of A + ½ of B and C` : `A entera + ½ de B y de C`)} />
            <Readout label={en ? "Communication" : "Comunicación"} value={en ? "none" : "ninguna"} emphasis />
            <Readout label={en ? "Output" : "Salida"} value={en ? "distributed by columns" : "repartida por columnas"} />
          </>
        ) : (
          <>
            <Readout label={en ? "Each GPU stores" : "Cada GPU guarda"} value={en ? "½ of A, ½ of B, partial C" : "½ de A, ½ de B, C parcial"} />
            <Readout label={en ? "Communication" : "Comunicación"} value={`all-reduce ${en ? "of" : "de"} n² = ${N * N} ${en ? "numbers" : "números"}`} emphasis />
            <Readout label={en ? "Output" : "Salida"} value={en ? "complete on both GPUs" : "completa en las dos GPU"} />
          </>
        )
      }
    >
      <div ref={wrapRef} style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '2px 2px 4px' }}>
        {mode === 'tiles' && <Player locale={locale} stepper={stepper} label={(st) => `${st + 1} / ${total}`} />}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', gap: Math.max(6, Math.min(16, width / 60)) }}>
          <Labeled tex="\mat{A}" sub={mode === 'tiles' ? (en ? "tile row $I$" : "fila de teselas $I$") : mode === 'col' ? (en ? "full copy on each GPU" : "copia completa en cada GPU") : (en ? "split by columns" : "partida por columnas")}>
            {grids.A}
          </Labeled>
          <Op>
            <Tex>{'\\cdot'}</Tex>
          </Op>
          <Labeled tex="\mat{B}" sub={mode === 'tiles' ? (en ? "tile column $J$" : "columna de teselas $J$") : mode === 'col' ? (en ? "split by columns" : "partida por columnas") : (en ? "split by rows" : "partida por filas")}>
            {grids.B}
          </Labeled>
          <Op>=</Op>
          <Labeled tex="\mat{C}" sub={mode === 'tiles' ? (en ? "accumulated fraction" : "fracción acumulada") : mode === 'col' ? (en ? "each GPU, its half" : "cada GPU, su mitad") : (en ? "sum of two partial results" : "suma de dos parciales")}>
            {grids.C}
          </Labeled>
        </div>
        <div style={{ minHeight: width < 560 ? '7.2em' : '4.6em', fontSize: 'var(--text-sm)', lineHeight: 1.55, color: 'var(--ink-2)' }}>
          <RichText text={banner} />
        </div>
        <Legend
          items={
            mode === 'tiles'
              ? [
                  { label: (en ? 'tile of ' : 'tesela de ') + '$\\mat{A}$' + (en ? ' in use' : ' en uso'), color: COL.A, kind: 'area' },
                  { label: (en ? 'tile of ' : 'tesela de ') + '$\\mat{B}$' + (en ? ' in use' : ' en uso'), color: COL.B, kind: 'area' },
                  { label: (en ? '$\\mat{C}$ accumulated' : '$\\mat{C}$ acumulada'), color: COL.C, kind: 'area' },
                ]
              : [
                  { label: 'GPU 1', color: COL.g1, kind: 'area' },
                  { label: 'GPU 2', color: COL.g2, kind: 'area' },
                  ...(mode === 'col' ? [{ label: (en ? "replicated" : "replicada"), color: 'var(--ink-3)', kind: 'area' as const }] : []),
                ]
          }
        />
      </div>
    </Widget>
  );
}
