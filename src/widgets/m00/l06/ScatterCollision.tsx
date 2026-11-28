import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Select, Button, ControlGroup, Readout, Callout, RichText, Player, useStepper, rng } from '@/widgets/kit';
import { r2, useElementWidth } from './lib';

const N = 6; // tamaño de a
const KMAX = 8;
type Mode = 'one' | 'w' | 'f32';

const PRESETS: Record<string, number[]> = {
  p1: [4, 1, 4, 0, 4, 1],
  p2: [1, 1, 3, 1],
  p3: [0, 1, 2, 3, 4, 5],
  p4: [2, 2, 2, 2, 2],
};
const PRESET_LABEL: Record<string, string> = {
  p1: '[4, 1, 4, 0, 4, 1]',
  p2: '[1, 1, 3, 1]  (documentación de NumPy)',
  p3: '[0, 1, 2, 3, 4, 5]  (sin repetidos)',
  p4: '[2, 2, 2, 2, 2]  (todos al mismo sitio)',
};
/** pesos en float32: dos valores enormes que se cancelan y unos pequeños que se pierden según el orden */
const F32W = [1e8, 1, 1, -1e8, 1, 1, 1, 1];

const weightsFor = (mode: Mode, K: number) => Array.from({ length: K }, (_, k) => (mode === 'one' ? 1 : mode === 'w' ? k + 1 : F32W[k]));

/** formato compacto con signo menos tipográfico; en float32 los valores grandes van en notación científica */
function fmtV(x: number): string {
  if (Math.abs(x) >= 1e5) {
    const [m, e] = x.toExponential().split('e');
    const mm = String(Number(Number(m).toPrecision(9)));
    return `${mm}e${Number(e)}`.replace('-', '−');
  }
  return String(Math.round(x * 1e6) / 1e6).replace('-', '−');
}

const f32 = Math.fround;

interface Sim {
  /** lane A (buffered): a tras cada paso; tmp leído; quién sobrescribe a quién */
  aA: number[][];
  tmp: number[];
  lostBy: number[]; // lostBy[k] = paso k' que sobrescribe la escritura k (−1 si sobrevive)
  /** lane B (add.at, en el orden `order`): a tras cada contribución */
  aB: number[][];
  exact: number[];
  sequential: number[];
}

function simulate(idx: number[], v: number[], mode: Mode, order: number[]): Sim {
  const K = idx.length;
  const round = mode === 'f32' ? f32 : (x: number) => x;
  // a[idx] += v: lee todo, suma, escribe en orden
  const tmp = idx.map((_, k) => round(0 + v[k]));
  const aA: number[][] = [new Array(N).fill(0)];
  const lostBy = new Array(K).fill(-1);
  const lastWriter = new Array(N).fill(-1);
  for (let k = 0; k < K; k++) {
    const a = [...aA[aA.length - 1]];
    a[idx[k]] = tmp[k];
    if (lastWriter[idx[k]] >= 0) lostBy[lastWriter[idx[k]]] = k;
    lastWriter[idx[k]] = k;
    aA.push(a);
  }
  // add.at: cada contribución lee el valor actual
  const aB: number[][] = [new Array(N).fill(0)];
  for (let t = 0; t < K; t++) {
    const k = order[t];
    const a = [...aB[aB.length - 1]];
    a[idx[k]] = round(a[idx[k]] + v[k]);
    aB.push(a);
  }
  const exact = new Array(N).fill(0);
  idx.forEach((i, k) => (exact[i] += v[k]));
  const sequential = new Array(N).fill(0);
  idx.forEach((i, k) => (sequential[i] = round(sequential[i] + v[k])));
  return { aA, tmp, lostBy, aB, exact, sequential };
}

const mono = 'var(--font-mono)';
const C_A = 'var(--viz-8)';
const C_B = 'var(--viz-3)';
const C_IDX = 'var(--viz-1)';

function Box({ x, y, w, h, text, fill, stroke, sw = 1, dim = false, strike = false, onClick, title }: { x: number; y: number; w: number; h: number; text: string; fill?: string; stroke?: string; sw?: number; dim?: boolean; strike?: boolean; onClick?: () => void; title?: string }) {
  const fs = text.length > 5 ? 9 : text.length > 3 ? 10.5 : 12;
  return (
    <g onClick={onClick} style={{ cursor: onClick ? 'pointer' : undefined }}>
      {title && <title>{title}</title>}
      <rect x={r2(x)} y={r2(y)} width={r2(w)} height={r2(h)} rx={5} fill={fill ? `color-mix(in srgb, ${fill} 22%, var(--viz-surface))` : 'var(--surface-2)'} stroke={stroke ?? 'var(--line-strong)'} strokeWidth={sw} />
      <text x={r2(x + w / 2)} y={r2(y + h / 2 + fs * 0.36)} textAnchor="middle" fontFamily={mono} fontSize={fs} fontWeight={600} fill={dim ? 'var(--ink-3)' : 'var(--ink)'}>
        {text}
      </text>
      {strike && <line x1={r2(x + 4)} x2={r2(x + w - 4)} y1={r2(y + h - 5)} y2={r2(y + 5)} stroke={C_A} strokeWidth={2} />}
    </g>
  );
}

/**
 * Interactivo 2 de m00-l06: colisiones en scatter.
 * Arriba, a[idx] += v: NumPy lee todos los a[idx] a la vez, suma y escribe en orden, de modo que con índices repetidos
 * cada escritura pisa a la anterior y se pierden incrementos. Abajo, np.add.at(a, idx, v): cada contribución lee el valor
 * actual. Con pesos float32 y un orden de llegada barajado (como las sumas atómicas de una GPU) el resultado cambia.
 */
export default function ScatterCollision({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [idx, setIdx] = useState<number[]>(PRESETS.p1);
  const [preset, setPreset] = useState('p1');
  const [mode, setMode] = useState<Mode>('one');
  const [shuffle, setShuffle] = useState(0);
  const K = idx.length;
  const total = K + 3;
  const stepper = useStepper(total, { interval: 900, startAtEnd: true });
  const s = Math.min(stepper.step, total - 1);
  const [ref, W] = useElementWidth<HTMLDivElement>(600);

  const v = weightsFor(mode, K);
  const order = useMemo(() => {
    const o = Array.from({ length: K }, (_, k) => k);
    if (shuffle === 0) return o;
    const rand = rng(1000 + shuffle * 7919).uniform;
    for (let i = K - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    return o;
  }, [K, shuffle]);
  const sim = useMemo(() => simulate(idx, v, mode, order), [idx.join(','), mode, order.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const toEnd = () => {
    stepper.setPlaying(false);
    stepper.setStep(Number.MAX_SAFE_INTEGER);
  };
  const update = (next: number[], keepPreset = false) => {
    setIdx(next);
    if (!keepPreset) setPreset('custom');
    setShuffle(0);
    toEnd();
  };

  /* ------------------------------ geometría ------------------------------ */
  const labelW = W < 420 ? 36 : 46;
  const avail = W - labelW - 4;
  const pitch = Math.min(52, Math.floor(avail / Math.max(K, N)));
  const cw = Math.max(26, pitch - 6);
  const ch = 26;
  const chipX = (k: number) => labelW + (avail - (K * pitch - (pitch - cw))) / 2 + k * pitch;
  const boxPitch = Math.min(64, Math.floor(avail / N));
  const bw = Math.max(cw, Math.min(boxPitch - 8, 46));
  const boxX = (i: number) => labelW + (avail - (N * boxPitch - (boxPitch - bw))) / 2 + i * boxPitch;
  const showV = mode !== 'one';

  // fase de cada carril en el paso s
  const writesDone = Math.max(0, s - 2); // escrituras (A) y contribuciones (B) ya hechas
  const activeT = s >= 3 ? s - 3 : -1;

  const rowLabel = (y: number, text: string) => (
    <text x={2} y={r2(y + ch / 2 + 4)} fontFamily={mono} fontSize={11} fill="var(--ink-3)">
      {text}
    </text>
  );

  const nodes: ReactNode[] = [];
  let y = 0;
  /* ------------------------------ carril A ------------------------------ */
  nodes.push(
    <text key="ta" x={2} y={y + 13} fontSize={12} fontWeight={650} fill={C_A}>
      a[idx] += v
      <tspan fill="var(--ink-3)" fontWeight={400} fontSize={11}>{W < 460 ? '' : tr("   lee todo, suma, escribe")}</tspan>
    </text>,
  );
  y += 22;
  const yIdxA = y;
  nodes.push(<g key="row-la1">{rowLabel(y, 'idx')}</g>);
  idx.forEach((i, k) =>
    nodes.push(<Box key={`ia${k}`} x={chipX(k)} y={y} w={cw} h={ch} text={String(i)} fill={C_IDX} stroke={k === activeT ? 'var(--ink)' : undefined} sw={k === activeT ? 2 : 1} onClick={() => update(idx.map((x, j) => (j === k ? (x + 1) % N : x)))} title={tr("Pulsa para cambiar el índice")} />),
  );
  y += ch + 6;
  if (showV) {
    nodes.push(<g key="row-lva">{rowLabel(y, 'v')}</g>);
    v.forEach((w, k) => nodes.push(<Box key={`va${k}`} x={chipX(k)} y={y} w={cw} h={ch} text={fmtV(w)} dim />));
    y += ch + 6;
  }
  const yTmp = y;
  nodes.push(<g key="row-lt">{rowLabel(y, 'tmp')}</g>);
  idx.forEach((i, k) => {
    const known = s >= 1;
    const val = s >= 2 ? sim.tmp[k] : 0;
    const lost = sim.lostBy[k] >= 0 && sim.lostBy[k] < writesDone;
    nodes.push(<Box key={`t${k}`} x={chipX(k)} y={y} w={cw} h={ch} text={known ? fmtV(val) : '·'} fill={known ? C_A : undefined} stroke={lost ? C_A : k === activeT ? 'var(--ink)' : undefined} sw={lost || k === activeT ? 2 : 1} strike={lost} dim={!known} />);
  });
  y += ch + 44;
  const yA = y;
  // líneas tmp_k → a[idx_k]
  idx.forEach((i, k) => {
    const x1 = chipX(k) + cw / 2;
    const x2 = boxX(i) + bw / 2;
    const act = k === activeT;
    const done = k < writesDone;
    nodes.push(<line key={`la${k}`} x1={r2(x1)} y1={r2(yTmp + ch)} x2={r2(x2)} y2={r2(yA)} stroke={act ? C_A : 'var(--ink-3)'} strokeWidth={act ? 2.4 : 1} strokeDasharray={done || act ? undefined : '3 3'} opacity={act ? 1 : done ? 0.55 : 0.35} />);
  });
  nodes.push(<g key="row-laa">{rowLabel(y, 'a')}</g>);
  const aNow = sim.aA[writesDone];
  const overwrittenAt = activeT >= 0 && idx.slice(0, activeT).includes(idx[activeT]) ? idx[activeT] : -1;
  for (let i = 0; i < N; i++) {
    const tgt = activeT >= 0 && idx[activeT] === i;
    nodes.push(<Box key={`aa${i}`} x={boxX(i)} y={y} w={bw} h={ch + 4} text={fmtV(aNow[i])} fill={aNow[i] !== 0 ? C_A : undefined} stroke={tgt ? 'var(--ink)' : undefined} sw={tgt ? 2.2 : 1} />);
    nodes.push(
      <text key={`ai${i}`} x={r2(boxX(i) + bw / 2)} y={r2(y + ch + 18)} textAnchor="middle" fontSize={9.5} fontFamily={mono} fill="var(--ink-3)">
        {i}
      </text>,
    );
  }
  if (overwrittenAt >= 0)
    nodes.push(
      <text key="ow" x={r2(Math.min(W - 4, Math.max(4, boxX(overwrittenAt) + bw / 2)))} y={r2(y - 6)} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C_A} stroke="var(--viz-surface)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
        {""}{tr("pisa")}{"\n      "}</text>,
    );
  y += ch + 34;

  /* ------------------------------ carril B ------------------------------ */
  nodes.push(<line key="sep" x1={0} x2={W} y1={r2(y - 8)} y2={r2(y - 8)} stroke="var(--line)" />);
  nodes.push(
    <text key="tb" x={2} y={y + 13} fontSize={12} fontWeight={650} fill={C_B}>
      {mode === 'f32' && shuffle > 0 ? tr("scatter_add en GPU (orden de llegada barajado)") : 'np.add.at(a, idx, v)'}
      <tspan fill="var(--ink-3)" fontWeight={400} fontSize={11}>{W < 460 || (mode === 'f32' && shuffle > 0) ? '' : tr("   cada suma lee el valor actual")}</tspan>
    </text>,
  );
  y += order.some((o, t) => o !== t) ? 32 : 22;
  const yIdxB = y;
  nodes.push(<g key="row-lb1">{rowLabel(y, 'idx')}</g>);
  const activeB = activeT >= 0 ? order[activeT] : -1;
  const doneB = new Set(order.slice(0, writesDone));
  idx.forEach((i, k) => nodes.push(<Box key={`ib${k}`} x={chipX(k)} y={y} w={cw} h={ch} text={String(i)} fill={C_IDX} stroke={k === activeB ? 'var(--ink)' : undefined} sw={k === activeB ? 2 : 1} />));
  if (order.some((o, t) => o !== t))
    order.forEach((k, t) =>
      nodes.push(
        <text key={`ob${k}`} x={r2(chipX(k) + cw / 2)} y={r2(y - 3)} textAnchor="middle" fontSize={8.5} fontFamily={mono} fill="var(--ink-3)">
          {`${t + 1}.º`}
        </text>,
      ),
    );
  y += ch + 6;
  let yLastB = y - 6;
  if (showV) {
    nodes.push(<g key="row-lvb">{rowLabel(y, 'v')}</g>);
    v.forEach((w, k) => nodes.push(<Box key={`vb${k}`} x={chipX(k)} y={y} w={cw} h={ch} text={fmtV(w)} dim />));
    y += ch + 6;
    yLastB = y - 6;
  }
  y += 38;
  idx.forEach((i, k) => {
    const x1 = chipX(k) + cw / 2;
    const x2 = boxX(i) + bw / 2;
    const act = k === activeB;
    const done = doneB.has(k);
    nodes.push(<line key={`lb${k}`} x1={r2(x1)} y1={r2(yLastB)} x2={r2(x2)} y2={r2(y)} stroke={act ? C_B : 'var(--ink-3)'} strokeWidth={act ? 2.4 : 1} strokeDasharray={done || act ? undefined : '3 3'} opacity={act ? 1 : done ? 0.55 : 0.35} />);
  });
  nodes.push(<g key="row-lab">{rowLabel(y, 'a')}</g>);
  const bNow = sim.aB[writesDone];
  for (let i = 0; i < N; i++) {
    const tgt = activeB >= 0 && idx[activeB] === i;
    nodes.push(<Box key={`ab${i}`} x={boxX(i)} y={y} w={bw} h={ch + 4} text={fmtV(bNow[i])} fill={bNow[i] !== 0 ? C_B : undefined} stroke={tgt ? 'var(--ink)' : undefined} sw={tgt ? 2.2 : 1} />);
    nodes.push(
      <text key={`bi${i}`} x={r2(boxX(i) + bw / 2)} y={r2(y + ch + 18)} textAnchor="middle" fontSize={9.5} fontFamily={mono} fill="var(--ink-3)">
        {i}
      </text>,
    );
  }
  if (activeB >= 0)
    nodes.push(
      <text key="plus" x={r2(Math.min(W - 4, Math.max(4, boxX(idx[activeB]) + bw / 2)))} y={r2(y - 6)} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C_B} stroke="var(--viz-surface)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
        {`+${fmtV(v[activeB])}`}
      </text>,
    );
  y += ch + 26;
  void yIdxA;
  void yIdxB;

  /* ------------------------------ lecturas ------------------------------ */
  const finalA = sim.aA[K];
  const finalB = sim.aB[K];
  const lost = sim.lostBy.filter((x) => x >= 0).length;
  const list = (a: number[]) => `[${a.map(fmtV).join(', ')}]`;
  const sameAsSeq = finalB.every((x, i) => x === sim.sequential[i]);
  const exactEq = finalB.every((x, i) => x === sim.exact[i]);

  const stepLabel = (st: number) => {
    if (st === 0) return tr("inicio");
    if (st === 1) return 'A: tmp = a[idx]';
    if (st === 2) return 'A: tmp = tmp + v';
    return order[st - 3] === st - 3 ? `k = ${st - 3}` : `A: k = ${st - 3} · B: k = ${order[st - 3]}`;
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Pulsa reproducir. Cambia un índice pulsándolo en la fila azul de arriba; en float32, baraja el orden de llegada.")}
      onReset={() => {
        setIdx(PRESETS.p1);
        setPreset('p1');
        setMode('one');
        setShuffle(0);
        toEnd();
      }}
      controls={
        <>
          <ControlGroup title={tr("Índices")}>
            <Select
              label="idx"
              value={preset}
              onChange={(p) => {
                setPreset(p);
                if (p !== 'custom') update(PRESETS[p], true);
              }}
              options={[...Object.keys(PRESETS).map((k) => ({ value: k, label: tr(PRESET_LABEL[k]) })), { value: 'custom', label: tr("Personalizado") }]}
            />
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <Button onClick={() => update([...idx, idx[idx.length - 1] ?? 0])} disabled={K >= KMAX}>
                {""}{tr("Añadir índice")}{"\n              "}</Button>
              <Button onClick={() => update(idx.slice(0, -1))} disabled={K <= 1}>
                {""}{tr("Quitar índice")}{"\n              "}</Button>
            </div>
          </ControlGroup>
          <ControlGroup title={tr("Valores que se suman")}>
            <Segmented
              value={mode}
              onChange={(m) => {
                setMode(m);
                setShuffle(0);
                if (m === 'f32' && mode !== 'f32') {
                  setIdx(PRESETS.p4);
                  setPreset('p4');
                }
                toEnd();
              }}
              options={[
                { value: 'one', label: '$+1$' },
                { value: 'w', label: '$v_k = k + 1$' },
                { value: 'f32', label: 'float32' },
              ]}
            />
            <Button
              onClick={() => {
                setShuffle((x) => x + 1);
                toEnd();
              }}
            >
              {""}{tr("Otro orden de llegada (GPU)")}{"\n            "}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="`a[idx] += v`" value={list(finalA)} color={C_A} />
          <Readout label={tr("`np.add.at` en este orden")} value={list(finalB)} color={C_B} emphasis />
          <Readout label="`np.bincount(idx, weights=v)`" value={list(sim.exact)} />
          <Readout label={tr("Escrituras pisadas")} value={`${lost} ${en ? "of" : "de"} ${K}`} />
          {mode === 'f32' ? (
            exactEq ? (
              <Callout tone="good">
                <RichText text={tr("En este orden, float32 da la suma exacta. Baraja otra vez: el resultado depende del orden en que lleguen las contribuciones.")} />
              </Callout>
            ) : (
              <Callout tone="warn">
                <RichText text={`${en ? 'In float32, $10^8 + 1 = 10^8$ (the spacing between floats there is 8). In this order' : 'En float32, $10^8 + 1 = 10^8$ (el espaciado entre floats allí es 8). Con este orden'} ${sameAsSeq ? tr("coincide con el secuencial, pero no con la suma exacta") : tr("el resultado ni siquiera coincide con el orden secuencial")}: ${en ? 'this is the nondeterminism of' : 'es el no determinismo de'} \`scatter_add_\` ${en ? 'on' : 'en'} GPU.`} />
              </Callout>
            )
          ) : lost > 0 ? (
            <Callout tone="warn">
              <RichText text={en ? 'With repeated indices, `a[idx] += v` applies one update per position (the last write). `add.at` and `bincount` accumulate all updates.' : 'Con índices repetidos, `a[idx] += v` aplica una sola actualización por posición (la última escritura). `add.at` y `bincount` acumulan todas.'} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={tr("Sin índices repetidos no hay colisiones: las tres operaciones coinciden.")} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={r2(y)} role="img" aria-label={tr("Comparación de a[idx] += v con np.add.at")} style={{ display: 'block', overflow: 'visible' }}>
          {nodes}
        </svg>
        <div style={{ marginTop: '0.4rem' }}>
          <Player locale={locale} stepper={stepper} label={stepLabel} />
        </div>
      </div>
    </Widget>
  );
}
