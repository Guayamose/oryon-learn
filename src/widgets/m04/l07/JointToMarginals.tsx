import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Callout, Legend, RichText, rng } from '@/widgets/kit';
import { type Grid, colSums, fx, mutualInfoBits, normalize, posCorr, productOf, rowSums, sinkhorn, svgHalo, svgText, tvToProduct, r2, useNarrow, useWidth, zeros } from './lib';

/*
  Interactivo 1 de m04-l07: muchas conjuntas, mismas marginales.
  Pregunta: ¿las marginales determinan la ley conjunta? ¿Cuál de todas las conjuntas con esas marginales es la independiente?
  Una rejilla 8×8 es la ley conjunta de (X, Y). Cada casilla es un cuadrado de área proporcional a su probabilidad
  (diagrama de Hinton) y el cuadrado punteado es lo que valdría si X e Y fueran independientes, p_X(x) p_Y(y). Arriba y a la derecha,
  las marginales: las medidas imagen por las dos proyecciones. Al fijar las marginales, cada trazo se corrige con un ajuste
  proporcional iterativo (Sinkhorn) que conserva las barras: el usuario puede cambiar la conjunta sin tocar las marginales y
  ve que solo el producto hace cero la información mutua.
*/

const N = 8;
type Preset = 'diag' | 'anti' | 'block' | 'tri' | 'unif' | 'custom';

function preset(kind: Preset): Grid {
  const g = zeros(N, N);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      switch (kind) {
        case 'diag':
          g[i][j] = 0.3 / (N * N) + (i === j ? 0.7 / N : 0);
          break;
        case 'anti':
          g[i][j] = 0.3 / (N * N) + (i === N - 1 - j ? 0.7 / N : 0);
          break;
        case 'block':
          g[i][j] = i < N / 2 === j < N / 2 ? 1.6 / (N * N) : 0.4 / (N * N);
          break;
        case 'tri':
          g[i][j] = j >= i ? 1 : 0.04;
          break;
        default:
          g[i][j] = 1;
      }
    }
  return normalize(g);
}

const PAINT = 0.04;

export default function JointToMarginals() {
  const [p, setP] = useState<Grid>(() => preset('diag'));
  const [kind, setKind] = useState<Preset>('diag');
  const [lock, setLock] = useState<{ r: number[]; c: number[] } | null>(null);
  const [lockErr, setLockErr] = useState(0);
  const [brush, setBrush] = useState<'add' | 'erase'>('add');
  const [ghost, setGhost] = useState(true);
  const [seed, setSeed] = useState(1);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(560, 280);
  const drag = useRef<{ last: number; on: boolean }>({ last: -1, on: false });

  const rs = rowSums(p);
  const cs = colSums(p);
  const prod = productOf(p);
  const mi = mutualInfoBits(p);
  const tv = tvToProduct(p);
  const rho = posCorr(p);

  /* ------------------------- geometría ------------------------- */
  const barW = narrow ? 46 : 62;
  const gap = 8;
  const padL = 6;
  const S = Math.max(190, Math.min(W - padL - gap - barW - 4, 430));
  const cell = S / N;
  const gx = padL;
  const gy = barW + gap;
  const H = gy + S + 22;
  const cap = Math.max(...p.flat(), ...prod.flat());
  const margCap = Math.max(...cs, ...rs, 1.4 / N);
  const yScr = (i: number) => gy + (N - 1 - i) * cell;
  const xScr = (j: number) => gx + j * cell;

  /* ------------------------- edición ------------------------- */
  const commit = (w: Grid, l: typeof lock) => {
    if (l) {
      const { p: q, err } = sinkhorn(w, l.r, l.c);
      setP(q);
      setLockErr(err);
    } else {
      setP(normalize(w));
      setLockErr(0);
    }
  };

  const paintAt = (i: number, j: number) => {
    const w = p.map((row) => row.slice());
    if (brush === 'add') w[i][j] += PAINT;
    else w[i][j] = 0;
    if (total0(w) <= 0) return;
    commit(w, lock);
    setKind('custom');
  };
  const total0 = (w: Grid) => w.reduce((s, row) => s + row.reduce((a, b) => a + b, 0), 0);

  const cellAt = (e: RPointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const sx = (e.clientX - box.left) * (S / box.width);
    const sy = (e.clientY - box.top) * (S / box.height);
    const j = Math.min(N - 1, Math.max(0, Math.floor(sx / cell)));
    const i = N - 1 - Math.min(N - 1, Math.max(0, Math.floor(sy / cell)));
    return { i, j };
  };
  const onDown = (e: RPointerEvent<SVGRectElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { last: -1, on: true };
    const { i, j } = cellAt(e);
    drag.current.last = i * N + j;
    paintAt(i, j);
  };
  const onMove = (e: RPointerEvent<SVGRectElement>) => {
    if (!drag.current.on) return;
    const { i, j } = cellAt(e);
    if (drag.current.last === i * N + j) return;
    drag.current.last = i * N + j;
    paintAt(i, j);
  };
  const onUp = () => {
    drag.current.on = false;
  };

  const setPreset = (k: Preset) => {
    const g = preset(k);
    setKind(k);
    setP(g);
    setLockErr(0);
    if (lock) setLock({ r: rowSums(g), c: colSums(g) });
  };
  const toggleLock = (on: boolean) => {
    setLock(on ? { r: rs.slice(), c: cs.slice() } : null);
    setLockErr(0);
  };
  const replaceByProduct = () => {
    setP(productOf(p));
    setKind('custom');
    setLockErr(0);
  };
  const randomJoint = () => {
    const g = rng(seed * 7919 + 13);
    const w = zeros(N, N);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) w[i][j] = g.uniform() < 0.25 ? 0 : Math.exp(1.6 * g.normal());
    const target = lock ?? { r: rs, c: cs };
    let { p: q, err } = sinkhorn(w, target.r, target.c, 400);
    if (err > 1e-6) {
      // un soporte con ceros puede no admitir esas marginales: se añade una pizca del producto (soporte completo) y se reajusta
      const prodT = target.r.map((a) => target.c.map((b) => a * b));
      ({ p: q, err } = sinkhorn(
        normalize(w).map((row, i) => row.map((v, j) => v + 0.1 * prodT[i][j])),
        target.r,
        target.c,
        400,
      ));
    }
    setSeed((s) => s + 1);
    setKind('custom');
    setP(q);
    setLockErr(lock ? err : 0);
  };

  const wantsLockMsg = lock && lockErr > 2e-3;
  const status = (() => {
    if (wantsLockMsg) return { tone: 'warn' as const, text: `Con ese soporte no existe ninguna conjunta con las marginales fijadas (error máximo ${fx(lockErr, 3)}): borrar casillas puede dejar sin masa a una fila o a una columna que la necesita.` };
    if (tv < 1e-6) return { tone: 'good' as const, text: 'Esta es la conjunta independiente: cada cuadrado coincide con su punteado, $\\Pr(x, y) = p_X(x)\\,p_Y(y)$ en las 64 casillas y la información mutua es cero.' };
    if (lock) return { tone: 'info' as const, text: `Las marginales no se mueven (barras con su marca punteada), pero la conjunta sí: ahora $I(X; Y) = ${fx(mi, 3)}$ bits. De todas las conjuntas con estas marginales, solo el producto da $0$.` };
    return { tone: 'info' as const, text: `La conjunta tiene $I(X; Y) = ${fx(mi, 3)}$ bits. Fija las marginales y pinta: verás que se pueden cambiar la conjunta y su dependencia sin tocar las barras.` };
  })();

  const presetOpts: { value: Preset; label: string }[] = [
    { value: 'diag', label: 'diagonal' },
    { value: 'anti', label: 'anti' },
    { value: 'block', label: 'bloques' },
    { value: 'tri', label: 'triángulo' },
    { value: 'unif', label: 'uniforme' },
  ];

  return (
    <Widget
      layout="side"
      onReset={() => {
        setP(preset('diag'));
        setKind('diag');
        setLock(null);
        setLockErr(0);
        setBrush('add');
        setGhost(true);
        setSeed(1);
      }}
      hint="Arrastra sobre la rejilla para pintar masa. Activa «Fijar marginales», pinta de nuevo y observa las barras. Después pulsa «Sustituir por el producto»."
      controls={
        <>
          <Segmented<Preset> label="Conjunta de partida" value={kind} onChange={setPreset} options={presetOpts} />
          <Segmented<'add' | 'erase'>
            label="Pincel"
            value={brush}
            onChange={setBrush}
            options={[
              { value: 'add', label: 'añadir masa' },
              { value: 'erase', label: 'borrar casilla' },
            ]}
          />
          <Toggle label="Fijar las marginales actuales" checked={!!lock} onChange={toggleLock} color="var(--viz-2)" />
          <Toggle label="Mostrar el producto $p_X p_Y$ (punteado)" checked={ghost} onChange={setGhost} />
          <Button onClick={replaceByProduct} variant="primary">
            Sustituir por el producto de las marginales
          </Button>
          <Button onClick={randomJoint}>Otra conjunta con las mismas marginales</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Información mutua $I(X; Y)$" value={`${fx(mi, 3)} bits`} emphasis />
          <Readout label="Distancia al producto (variación total)" value={fx(tv, 3)} />
          <Readout label="Correlación de las posiciones" value={fx(rho, 3)} />
          <Readout label="¿$X \indep Y$?" value={tv < 1e-6 ? 'sí' : 'no'} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${r2(gx + S + gap + barW)} ${r2(H)}`} role="img" aria-label="Ley conjunta de X e Y en una rejilla de 8 por 8 con sus dos marginales" style={{ display: 'block', maxWidth: '100%', touchAction: 'none' }}>
          {/* marco de la rejilla */}
          <rect x={gx} y={gy} width={r2(S)} height={r2(S)} fill="var(--viz-surface)" stroke="var(--viz-axis)" />
          {Array.from({ length: N - 1 }, (_, k) => (
            <g key={k}>
              <line x1={r2(gx + (k + 1) * cell)} x2={r2(gx + (k + 1) * cell)} y1={gy} y2={r2(gy + S)} stroke="var(--viz-grid)" />
              <line x1={gx} x2={r2(gx + S)} y1={r2(gy + (k + 1) * cell)} y2={r2(gy + (k + 1) * cell)} stroke="var(--viz-grid)" />
            </g>
          ))}
          {/* cuadrados de Hinton: área proporcional a la probabilidad */}
          {p.map((row, i) =>
            row.map((v, j) => {
              const side = Math.sqrt(v / cap) * (cell - 3);
              const sideP = Math.sqrt(prod[i][j] / cap) * (cell - 3);
              const cx = xScr(j) + cell / 2;
              const cy = yScr(i) + cell / 2;
              return (
                <g key={`${i}-${j}`}>
                  <rect x={r2(cx - side / 2)} y={r2(cy - side / 2)} width={r2(side)} height={r2(side)} rx={1.5} fill="var(--viz-1)" fillOpacity={0.82} />
                  {ghost && <rect x={r2(cx - sideP / 2)} y={r2(cy - sideP / 2)} width={r2(sideP)} height={r2(sideP)} fill="none" stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="3 2" opacity={0.85} />}
                </g>
              );
            }),
          )}
          {/* marginal de X: columnas, barras hacia arriba */}
          {cs.map((v, j) => {
            const h = (v / margCap) * (barW - 6);
            const th = lock ? (lock.c[j] / margCap) * (barW - 6) : null;
            return (
              <g key={`cx${j}`}>
                <rect x={r2(xScr(j) + 3)} y={r2(barW - h)} width={r2(cell - 6)} height={r2(h)} rx={1.5} fill="var(--viz-2)" fillOpacity={0.9} />
                {th !== null && <line x1={r2(xScr(j) + 1)} x2={r2(xScr(j) + cell - 1)} y1={r2(barW - th)} y2={r2(barW - th)} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="3 2" />}
              </g>
            );
          })}
          {/* marginal de Y: filas, barras hacia la derecha */}
          {rs.map((v, i) => {
            const w = (v / margCap) * (barW - 6);
            const tw = lock ? (lock.r[i] / margCap) * (barW - 6) : null;
            return (
              <g key={`ry${i}`}>
                <rect x={r2(gx + S + gap)} y={r2(yScr(i) + 3)} width={r2(w)} height={r2(cell - 6)} rx={1.5} fill="var(--viz-3)" fillOpacity={0.9} />
                {tw !== null && <line x1={r2(gx + S + gap + tw)} x2={r2(gx + S + gap + tw)} y1={r2(yScr(i) + 1)} y2={r2(yScr(i) + cell - 1)} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="3 2" />}
              </g>
            );
          })}
          <text x={gx + 2} y={11} style={{ ...svgHalo, fontSize: 11, fontWeight: 700, fill: 'var(--viz-2)' }}>
            marginal de X
          </text>
          <text x={r2(gx + S + gap + barW)} y={r2(gy + S + 15)} textAnchor="end" style={{ ...svgHalo, fontSize: 11, fontWeight: 700, fill: 'var(--viz-3)' }}>
            marginal de Y
          </text>
          <text x={r2(gx + S / 2)} y={r2(gy + S + 15)} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fill: 'var(--ink-3)' }}>
            valor de X (columna)
          </text>
          {/* capa de pintura */}
          <rect x={gx} y={gy} width={r2(S)} height={r2(S)} fill="transparent" style={{ cursor: brush === 'add' ? 'crosshair' : 'cell' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        </svg>
        <Legend
          items={[
            { label: '$\\Pr(x, y)$ (área)', color: 'var(--viz-1)', kind: 'area' },
            { label: '$p_X(x)\\,p_Y(y)$', color: 'var(--ink)', kind: 'dash' },
            { label: 'marginal de $X$', color: 'var(--viz-2)', kind: 'area' },
            { label: 'marginal de $Y$', color: 'var(--viz-3)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
