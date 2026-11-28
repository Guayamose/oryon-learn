import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Widget, Segmented, Select, Toggle, Button, Readout, Callout, RichText, Legend, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { broadcastPair, numpyError, shapeStr, intGrid, useElementWidth, prod } from './lib';

/*
  ¿Qué eje estoy reduciendo?
  Un array 3D (4, 3, 5) dibujado como lo imprime NumPy: el eje 0 son los bloques (profundidad), el eje 1 las
  filas (hacia abajo) y el eje 2 las columnas (hacia la derecha); x[0, 0, 0] es la esquina delantera superior
  izquierda. El lector elige los ejes, la operación y keepdims: las celdas viajan a lo largo de los ejes
  reducidos hasta colapsar en el resultado, que queda donde estaría con keepdims=True. Las lecturas dan la
  forma y comprueban la operación siguiente, x − r. El modo «Lote de imágenes» (N, C, H, W) muestra la media
  por canal y por qué, sin keepdims, la normalización falla.
*/

type Mode = 'cubo' | 'imagenes';
type Op = 'sum' | 'mean' | 'max' | 'argmax';

const CFG: Record<Mode, { shape: number[]; names: string[]; seed: number }> = {
  cubo: { shape: [4, 3, 5], names: ['eje 0', 'eje 1', 'eje 2'], seed: 7 },
  imagenes: { shape: [2, 3, 4, 5], names: ['N', 'C', 'H', 'W'], seed: 11 },
};
const AXIS_OPTS: Record<Mode, { value: string; label: string; labelEn?: string }[]> = {
  cubo: [
    { value: '0', label: 'axis=0' },
    { value: '1', label: 'axis=1' },
    { value: '2', label: 'axis=2' },
    { value: '0,1', label: 'axis=(0, 1)' },
    { value: '0,2', label: 'axis=(0, 2)' },
    { value: '1,2', label: 'axis=(1, 2)' },
    { value: 'none', label: 'axis=None (todos)', labelEn: 'axis=None (all)' },
  ],
  imagenes: [
    { value: '0,2,3', label: 'axis=(0, 2, 3): por canal', labelEn: 'axis=(0, 2, 3): per channel' },
    { value: '0', label: 'axis=0: media del lote', labelEn: 'axis=0: batch mean' },
    { value: '1', label: 'axis=1: por píxel', labelEn: 'axis=1: per pixel' },
    { value: '2,3', label: 'axis=(2, 3): por imagen y canal', labelEn: 'axis=(2, 3): per image and channel' },
    { value: 'none', label: 'axis=None (todos)', labelEn: 'axis=None (all)' },
  ],
};
const INIT = { mode: 'cubo' as Mode, axis: '1', op: 'sum' as Op, keep: false };
const GAP_N = 1.4; // separación entre imágenes del lote

const parseAxes = (s: string, nd: number) => (s === 'none' ? Array.from({ length: nd }, (_, k) => k) : s.split(',').map(Number));

/** Desplazamiento del índice idx en la escena (eje z hacia arriba). */
function place(mode: Mode, idx: number[]): Vec3 {
  if (mode === 'cubo') {
    const [D, R, W] = CFG.cubo.shape;
    const [i, j, k] = idx;
    return [k - (W - 1) / 2, i - (D - 1) / 2, -(j - (R - 1) / 2)];
  }
  const [N, C, H, W] = CFG.imagenes.shape;
  const [n, c, h, w] = idx;
  const span = N * W + (N - 1) * GAP_N;
  return [n * (W + GAP_N) + w - (span - 1) / 2, c - (C - 1) / 2, -(h - (H - 1) / 2)];
}

function allIndices(shape: number[]): number[][] {
  const out: number[][] = [];
  const total = prod(shape);
  for (let f = 0; f < total; f++) {
    const idx: number[] = [];
    let r = f;
    for (let k = shape.length - 1; k >= 0; k--) {
      idx.unshift(r % shape[k]);
      r = Math.floor(r / shape[k]);
    }
    out.push(idx);
  }
  return out;
}

function WheelZoomWithModifier() {
  const controls = useThree((s) => s.controls) as unknown as { enableZoom: boolean } | null;
  useEffect(() => {
    if (!controls) return;
    controls.enableZoom = false;
    const onWheel = (e: WheelEvent) => {
      controls.enableZoom = e.ctrlKey || e.metaKey;
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    return () => window.removeEventListener('wheel', onWheel, { capture: true });
  }, [controls]);
  return null;
}

function Cell({ at, size, color, opacity, edge, edgeOpacity = 0.9 }: { at: Vec3; size: number; color: string; opacity: number; edge: string; edgeOpacity?: number }) {
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const edges = useMemo(() => new THREE.EdgesGeometry(geom), [geom]);
  if (size < 0.02 || opacity < 0.01) return null;
  return (
    <group position={at} scale={[size, size, size]}>
      <mesh geometry={geom}>
        <meshStandardMaterial color={color} transparent opacity={opacity} roughness={0.75} depthWrite={opacity > 0.6} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={edge} transparent opacity={edgeOpacity * Math.min(1, opacity * 1.6)} />
      </lineSegments>
    </group>
  );
}

export default function ReductionCube({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const [mode, setMode] = useState<Mode>(INIT.mode);
  const [axisKey, setAxisKey] = useState(INIT.axis);
  const [op, setOp] = useState<Op>(INIT.op);
  const [keep, setKeep] = useState(INIT.keep);
  const [tau, setTau] = useState(1);
  const [run, setRun] = useState(0);
  const anim = useRef(0);
  const [ref, w] = useElementWidth<HTMLDivElement>(640);
  const narrow = w < 520;

  // cada cambio relevante vuelve a reproducir el colapso
  useEffect(() => {
    if (run === 0) return;
    cancelAnimationFrame(anim.current);
    const t0 = performance.now();
    const D = 1300;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0 - 250) / D);
      const e = u <= 0 ? 0 : u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      setTau(e);
      if (u < 1) anim.current = requestAnimationFrame(step);
    };
    setTau(0);
    anim.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(anim.current);
  }, [run]);
  const replay = () => setRun((r) => r + 1);

  const { shape, names, seed } = CFG[mode];
  const nd = shape.length;
  const axes = parseAxes(axisKey, nd);
  const reduced = (k: number) => axes.includes(k);
  const argmaxBad = op === 'argmax' && axes.length > 1 && axisKey !== 'none';

  const idxs = useMemo(() => allIndices(shape), [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const vals = useMemo(() => intGrid(idxs.length, seed, 0, 9), [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const flat = (idx: number[]) => idx.reduce((acc, v, k) => acc * shape[k] + v, 0);

  // forma del resultado
  const keptShape = shape.map((s, k) => (reduced(k) ? 1 : s));
  const outShape = op === 'argmax' && axisKey === 'none' ? (keep ? shape.map(() => 1) : []) : keep ? keptShape : shape.filter((_, k) => !reduced(k));

  // valores reducidos, indexados por el índice con los ejes reducidos a 0
  const groups = useMemo(() => {
    const m = new Map<string, { vals: number[]; flats: number[]; members: number[][] }>();
    for (const idx of idxs) {
      const key = idx.map((v, k) => (reduced(k) ? 0 : v)).join(',');
      const g = m.get(key) ?? { vals: [], flats: [], members: [] };
      g.vals.push(vals[flat(idx)]);
      g.flats.push(flat(idx));
      g.members.push(idx);
      m.set(key, g);
    }
    return m;
  }, [mode, axisKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const reduceVal = (g: { vals: number[] }) => {
    const v = g.vals;
    if (op === 'sum') return v.reduce((a, b) => a + b, 0);
    if (op === 'mean') return v.reduce((a, b) => a + b, 0) / v.length;
    if (op === 'max') return Math.max(...v);
    // argmax: posición (en el orden de los ejes reducidos) del primer máximo
    let best = 0;
    for (let i = 1; i < v.length; i++) if (v[i] > v[best]) best = i;
    return best;
  };
  // ganadores del argmax o del max (para resaltarlos en el array original)
  const winners = useMemo(() => {
    const s = new Set<string>();
    if (op !== 'argmax' && op !== 'max') return s;
    for (const g of groups.values()) {
      let best = 0;
      for (let i = 1; i < g.vals.length; i++) if (g.vals[i] > g.vals[best]) best = i;
      s.add(g.members[best].join(','));
    }
    return s;
  }, [groups, op]);

  const resultVals = [...groups.entries()].map(([key, g]) => ({ idx: key.split(',').map(Number), v: reduceVal(g), n: g.vals.length }));
  const rmin = Math.min(...resultVals.map((r) => r.v));
  const rmax = Math.max(...resultVals.map((r) => r.v));
  const fmtV = (v: number) => (op === 'mean' ? (Math.round(v * 100) / 100).toFixed(Number.isInteger(v) ? 0 : 2) : String(v));

  // color de una celda original por su valor (rampa secuencial del tema)
  const ramp = t.seq.slice(1, 7);
  const rampColor = (v: number, lo: number, hi: number) => {
    const u = hi > lo ? (v - lo) / (hi - lo) : 0.5;
    const x = u * (ramp.length - 1);
    const i = Math.min(ramp.length - 2, Math.floor(x));
    return new THREE.Color(ramp[i]).lerp(new THREE.Color(ramp[i + 1]), x - i).getStyle();
  };
  const axisColors = mode === 'cubo' ? [t.viz[1], t.viz[2], t.viz[6]] : [t.viz[1], t.viz[2], t.viz[6], t.viz[0]];

  // comprobación de la operación siguiente: x − r
  const nextCheck = (() => {
    if (op === 'argmax' || argmaxBad) return null;
    const e = numpyError([shape, outShape]);
    if (e) return { tone: 'warn' as const, text: e };
    const r = broadcastPair(shape, outShape).shape as number[];
    if (r.join() === shape.join()) return { tone: 'good' as const, text: (en ? `x − r has shape ${shapeStr(r)}. Each value combines with its own group result.` : `x − r tiene forma ${shapeStr(r)}: cada valor se combina con el resultado de su grupo.`) };
    return { tone: 'warn' as const, text: (en ? `The operation runs, but x − r has shape ${shapeStr(r)} because the dimensions were paired incorrectly.` : `Sin error, pero x − r tiene forma ${shapeStr(r)}: las dimensiones se han emparejado mal.`) };
  })();

  const axisArg = axisKey === 'none' ? 'None' : axes.length === 1 ? String(axes[0]) : `(${axes.join(', ')})`;
  const opName = op === 'sum' ? 'sum' : op === 'mean' ? 'mean' : op === 'max' ? 'max' : 'argmax';
  const call = `x.${opName}(axis=${axisArg}${keep ? ', keepdims=True' : ''})`;

  const reset = () => {
    cancelAnimationFrame(anim.current);
    setMode(INIT.mode);
    setAxisKey(INIT.axis);
    setOp(INIT.op);
    setKeep(INIT.keep);
    setTau(1);
  };

  // geometría
  const cam: Vec3 = mode === 'cubo' ? (narrow ? [6.5, -9.7, 5.75] : [5.5, -8.3, 4.85]) : narrow ? [8.4, -17, 8.6] : [5.6, -12.4, 6.2];
  const origin0 = (() => {
    const p = place(mode, shape.map(() => 0));
    return [p[0] - 0.5, p[1] - 0.5, p[2] + 0.5] as Vec3;
  })();
  const axisDir = (k: number): Vec3 => {
    if (mode === 'cubo') return ([[0, 1, 0], [0, 0, -1], [1, 0, 0]] as Vec3[])[k];
    return ([[1, 0, 0], [0, 1, 0], [0, 0, -1], [1, 0, 0]] as Vec3[])[k];
  };
  const axisLen = (k: number) => (mode === 'imagenes' && k === 0 ? CFG.imagenes.shape[3] + GAP_N : shape[k]);
  const axisStart = (k: number): Vec3 => {
    if (mode === 'imagenes' && k === 0) return [origin0[0] + 2.5, origin0[1], origin0[2] + 0.9];
    if (mode === 'cubo') {
      // cada flecha se separa un poco de la arista que recorre, hacia fuera del cubo, para que las celdas no la tapen
      const off = ([[-0.28, 0, 0.28], [-0.28, -0.28, 0], [0, -0.28, 0.28]] as Vec3[])[k];
      return [origin0[0] + off[0], origin0[1] + off[1], origin0[2] + off[2]];
    }
    return origin0;
  };

  const after = tau > 0.985;
  // las etiquetas de valor van en la cara del resultado que mira a la cámara: arriba si se ha reducido el eje
  // vertical (las filas), delante en otro caso
  const zAxis = mode === 'cubo' ? 1 : 2;
  const labelOff: Vec3 = axes.includes(zAxis) ? [0, 0, 0.62] : [0, -0.62, 0];
  // etiquetas en 3D solo si el resultado no se apila en profundidad (eje de profundidad reducido o de tamaño 1)
  const depthAxis = mode === 'cubo' ? 0 : 1;
  const showLabels = after && resultVals.length <= (narrow ? 12 : 20) && !argmaxBad && (axes.includes(depthAxis) || axes.includes(zAxis));

  const children: ReactNode[] = [];
  idxs.forEach((idx) => {
    const v = vals[flat(idx)];
    const from = place(mode, idx);
    const target = place(mode, idx.map((x, k) => (reduced(k) ? 0 : x)));
    const moving = !argmaxBad && idx.some((x, k) => reduced(k) && x > 0);
    const p: Vec3 = argmaxBad ? from : [from[0] + (target[0] - from[0]) * tau, from[1] + (target[1] - from[1]) * tau, from[2] + (target[2] - from[2]) * tau];
    const col = rampColor(v, 0, 9);
    const win = winners.has(idx.join(',')) && after && !argmaxBad;
    // fantasma en la posición original
    children.push(<Cell key={`g${idx.join()}`} at={from} size={0.86} color={col} opacity={argmaxBad ? 0.85 : 0.85 - 0.72 * tau} edge={win ? t.viz[4] : t.ink3} edgeOpacity={win ? 1 : 0.55} />);
    if (!argmaxBad && tau > 0.001 && tau < 0.999 && moving) children.push(<Cell key={`m${idx.join()}`} at={p} size={0.7} color={col} opacity={0.75 * (1 - tau * 0.6)} edge={t.ink3} />);
  });
  if (!argmaxBad && tau > 0.6) {
    const a = Math.min(1, (tau - 0.6) / 0.35);
    resultVals.forEach((r) => {
      const at = place(mode, r.idx);
      const u = rmax > rmin ? (r.v - rmin) / (rmax - rmin) : 0.6;
      children.push(<Cell key={`r${r.idx.join()}`} at={at} size={0.92} color={t.viz[4]} opacity={a * (0.35 + 0.55 * u)} edge={t.viz[4]} />);
    });
  }

  const legend = [
    { label: (en ? "x (darker means larger)" : "x (más oscuro, mayor valor)"), color: t.seq[4] || 'var(--seq-500)', kind: 'area' as const },
    { label: op === 'argmax' ? (en ? "r: index of the maximum" : "r: índice del máximo") : (en ? "r: result" : "r: resultado"), color: 'var(--viz-5)', kind: 'area' as const },
    ...(op === 'argmax' || op === 'max' ? [{ label: (en ? "winning cell" : "celda ganadora"), color: 'var(--viz-5)', kind: 'line' as const }] : []),
  ];

  return (
    <Widget locale={locale}
      hint={en ? "Choose the axes and operation. Cells move along the reduced axes to the result. Drag to rotate." : "Elige los ejes y la operación: las celdas viajan por los ejes reducidos hasta el resultado. Gira la escena arrastrando."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label="Array"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setAxisKey(m === 'cubo' ? '1' : '0,2,3');
              setOp(m === 'cubo' ? 'sum' : 'mean');
              setKeep(false);
              replay();
            }}
            options={[
              { value: 'cubo', label: '(4, 3, 5)' },
              { value: 'imagenes', label: (en ? "Images" : "Imágenes") },
            ]}
          />
          <Select
            label={en ? "Reduced axes" : "Ejes reducidos"}
            value={axisKey}
            onChange={(v) => {
              setAxisKey(v);
              replay();
            }}
            options={AXIS_OPTS[mode].map(({ value, label, labelEn }) => ({ value, label: en ? labelEn ?? label : label }))}
          />
          <Segmented
            label={en ? "Operation" : "Operación"}
            value={op}
            onChange={(v) => {
              setOp(v);
              replay();
            }}
            options={[
              { value: 'sum', label: 'sum' },
              { value: 'mean', label: 'mean' },
              { value: 'max', label: 'max' },
              { value: 'argmax', label: 'argmax' },
            ]}
          />
          <Toggle label="keepdims=True" checked={keep} onChange={setKeep} color="var(--viz-5)" />
          <Button onClick={replay}>{en ? 'Replay reduction' : 'Repetir el colapso'}</Button>
        </>
      }
      readouts={
        <>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', padding: '0.4rem 0.5rem', borderRadius: 'var(--r-sm)', background: 'var(--surface)', border: '1px solid var(--line)', overflowWrap: 'anywhere' }}>
            r = {call}
          </div>
          <Readout label={en ? "Shape of x" : "Forma de x"} value={shapeStr(shape)} />
          <Readout label={en ? "Shape of r" : "Forma de r"} value={argmaxBad ? 'TypeError' : shapeStr(outShape)} emphasis color="var(--viz-5)" />
          {!argmaxBad && <Readout label={en ? "Values per output" : "Valores por salida"} value={String(resultVals[0]?.n ?? 0)} />}
          {!argmaxBad && resultVals.length <= 6 && <Readout label={en ? "Values of r" : "Valores de r"} value={resultVals.map((r) => fmtV(r.v)).join(', ')} />}
          {argmaxBad && (
            <Callout tone="warn">
              <RichText text={en ? "np.argmax accepts one axis or None. Reducing across several axes would require more than one index coordinate." : "np.argmax solo acepta un eje (o None): con varios, el índice del máximo no tendría una sola coordenada."} />
            </Callout>
          )}
          {op === 'argmax' && axisKey === 'none' && !argmaxBad && (
            <Callout tone="info">
              <RichText text={en ? "With axis=None, argmax returns a flat index into x.ravel(). np.unravel_index converts it to coordinates." : "Con axis=None, argmax devuelve un índice plano sobre x.ravel(); np.unravel_index lo convierte en coordenadas."} />
            </Callout>
          )}
          {nextCheck && (
            <Callout tone={nextCheck.tone}>
              <div style={{ fontFamily: nextCheck.text.startsWith('ValueError') ? 'var(--font-mono)' : undefined, fontSize: 'var(--text-xs)', overflowWrap: 'anywhere' }}>
                <span style={{ fontFamily: 'var(--font-mono)' }}>x − r</span>: {nextCheck.text}
              </div>
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend items={legend} />
      </div>
      <div ref={ref} style={{ position: 'relative' }}>
        <Scene3D height={narrow ? 340 : 440} camera={cam} grid={false} axes={false} ariaLabel={en ? "Three-dimensional array collapsing along its reduced axes" : "Array tridimensional cuyas celdas colapsan a lo largo de los ejes reducidos"}>
          <WheelZoomWithModifier />
          {children}
          {shape.map((s, k) => {
            const dir = axisDir(k);
            const st = axisStart(k);
            const L = axisLen(k) + 0.55;
            const end: Vec3 = [st[0] + dir[0] * L, st[1] + dir[1] * L, st[2] + dir[2] * L];
            const lab: Vec3 = [end[0] + dir[0] * 0.45, end[1] + dir[1] * 0.45, end[2] + dir[2] * 0.45 + (dir[2] === 0 ? 0.25 : 0)];
            const hot = reduced(k) && !argmaxBad;
            return (
              <group key={`ax${k}`}>
                <Arrow3D from={st} to={end} color={axisColors[k]} width={hot ? 0.05 : 0.028} />
                <Label3D at={lab} text={`${en && mode === 'cubo' ? `axis ${k}` : names[k]} (${s})${hot ? ' ✕' : ''}`} color={hot ? 'var(--ink)' : 'var(--ink-2)'} />
              </group>
            );
          })}
          {showLabels &&
            resultVals.map((r) => {
              const at = place(mode, r.idx);
              return <Label3D key={`l${r.idx.join()}`} at={[at[0] + labelOff[0], at[1] + labelOff[1], at[2] + labelOff[2]]} text={fmtV(r.v)} color="var(--ink)" />;
            })}
        </Scene3D>
      </div>
    </Widget>
  );
}
