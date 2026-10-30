import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Label, Slider, Segmented, Toggle, Button, Readout, Legend, Callout, RichText, useNarrow } from '@/widgets/kit';
import { asym, bec, bsc, capBEC, capBSC, capZ, condEnt, ent, mutualInfo, num, outDist, px, zch, type Mat } from './lib';

/*
  Interactivo 1 de m07-l09: la capacidad como máximo de I(X;Y) sobre la entrada.
  Pregunta: dado un canal fijo, ¿qué distribución de entrada transmite más información, y es siempre la uniforme?
  Izquierda: diagrama de flujo. El alto de cada nodo es p(x) o q(y); el grosor de cada banda, p(x) W(y|x).
  Derecha: la curva I(p) frente a P(X = 1); con «Descomponer», H(Y) (cóncava) y H(Y|X) (recta), cuya resta es I.
  El máximo de la curva es la capacidad C; en el canal Z no está en p = 1/2.
*/

type Kind = 'bsc' | 'bec' | 'z' | 'asym';

const X_COL = ['var(--viz-1)', 'var(--viz-2)'];
const P0 = 0.2;

function buildW(kind: Kind, e: number, al: number, d: number, a: number, b: number): Mat {
  if (kind === 'bsc') return bsc(e);
  if (kind === 'bec') return bec(al);
  if (kind === 'z') return zch(d);
  return asym(a, b);
}

/** Máximo de la curva cóncava I(p) en [0, 1] por búsqueda ternaria. */
function argmaxBinary(W: Mat): number {
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 70; k++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    if (mutualInfo([1 - m1, m1], W) < mutualInfo([1 - m2, m2], W)) lo = m1;
    else hi = m2;
  }
  return (lo + hi) / 2;
}

// diagrama de flujo (unidades del viewBox)
const VB_W = 320;
const VB_H = 262;
const NX0 = 82;
const NX1 = 232;
const NW = 14;
const TOP = 26;
const AVAIL = 196;

export default function ChannelCapacityCurve() {
  const narrow = useNarrow();
  const [kind, setKind] = useState<Kind>('bsc');
  const [eps, setEps] = useState(0.11);
  const [alpha, setAlpha] = useState(0.3);
  const [delta, setDelta] = useState(0.5);
  const [ga, setGa] = useState(0.1);
  const [gb, setGb] = useState(0.4);
  const [p1, setP1] = useState(P0);
  const [decomp, setDecomp] = useState(false);

  const W = useMemo(() => buildW(kind, eps, alpha, delta, ga, gb), [kind, eps, alpha, delta, ga, gb]);
  const m = W[0].length;
  const pStar = useMemo(() => argmaxBinary(W), [W]);
  const C = mutualInfo([1 - pStar, pStar], W);
  const curve = useMemo(() => {
    const I: [number, number][] = [];
    const HY: [number, number][] = [];
    const HYX: [number, number][] = [];
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      const pp = [1 - t, t];
      I.push([t, mutualInfo(pp, W)]);
      HY.push([t, ent(outDist(pp, W))]);
      HYX.push([t, condEnt(pp, W)]);
    }
    return { I, HY, HYX };
  }, [W]);

  const p = [1 - p1, p1];
  const q = outDist(p, W);
  const I = mutualInfo(p, W);
  const HY = ent(q);
  const HYX = condEnt(p, W);
  const Iuni = mutualInfo([0.5, 0.5], W);
  const useless = C < 1e-9;

  // diagrama de flujo
  const gapOut = m === 3 ? 18 : 26;
  const gapIn = 26;
  const sIn = AVAIL - gapIn;
  const sOut = AVAIL - gapOut * (m - 1);
  const yIn = [TOP, TOP + p[0] * sIn + gapIn];
  const yOut = Array.from({ length: m }, (_, y) => TOP + q.slice(0, y).reduce((s, v) => s + v, 0) * sOut + gapOut * y);
  const bands: { x: number; y: number; d: string }[] = [];
  const offOut = new Array(m).fill(0);
  const xm = (NX0 + NW + NX1) / 2;
  const offIn = [0, 0];
  for (let y = 0; y < m; y++) {
    for (let x = 0; x < 2; x++) {
      const flow = p[x] * W[x][y];
      if (flow < 1e-9) continue;
      const hIn = flow * sIn;
      const hOut = flow * sOut;
      const l0 = yIn[x] + offIn[x];
      const r0 = yOut[y] + offOut[y];
      offIn[x] += hIn;
      offOut[y] += hOut;
      const xa = NX0 + NW;
      const d = `M${px(xa)},${px(l0)} C${px(xm)},${px(l0)} ${px(xm)},${px(r0)} ${px(NX1)},${px(r0)} L${px(NX1)},${px(r0 + hOut)} C${px(xm)},${px(r0 + hOut)} ${px(xm)},${px(l0 + hIn)} ${px(xa)},${px(l0 + hIn)} Z`;
      bands.push({ x, y, d });
    }
  }
  const outNames = m === 3 ? ['0', 'e', '1'] : ['0', '1'];
  const halo = { paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 } as const;

  const formula: string | null = kind === 'bsc' ? String.raw`1-h_2(\varepsilon)` : kind === 'bec' ? String.raw`1-\alpha` : kind === 'z' ? String.raw`\log_2\!\big(1+2^{-h_2(\delta)/(1-\delta)}\big)` : null;
  const closed = kind === 'bsc' ? capBSC(eps) : kind === 'bec' ? capBEC(alpha) : kind === 'z' ? capZ(delta) : null;

  const note = useless
    ? { tone: 'warn' as const, text: 'Las dos filas de $\\mat{W}$ son iguales: la salida no depende de la entrada y $I(X;Y) = 0$ para toda $p$. La capacidad es 0.' }
    : Math.abs(p1 - pStar) < 0.008
      ? { tone: 'good' as const, text: `Estás en la entrada óptima, $p^* = ${num(pStar, 3)}$: aquí $I = C$.` }
      : Math.abs(pStar - 0.5) > 0.0015
        ? { tone: 'info' as const, text: `La entrada óptima no es uniforme: $p^* = ${num(pStar, 3)}$. Con $p = 1/2$ se transmiten $${num(Iuni, 4)}$ bits en vez de $${num(C, 4)}$.` }
        : kind === 'bec'
          ? { tone: 'info' as const, text: 'Canal de borrado: $I = (1 - \\alpha)H(X)$, máxima con la entrada uniforme, $p^* = 1/2$.' }
          : { tone: 'info' as const, text: 'Canal simétrico: el máximo está en la entrada uniforme, $p^* = 1/2$.' };

  const reset = () => {
    setKind('bsc');
    setEps(0.11);
    setAlpha(0.3);
    setDelta(0.5);
    setGa(0.1);
    setGb(0.4);
    setP1(P0);
    setDecomp(false);
  };

  const ymax = decomp && kind === 'bec' ? 1.7 : 1.08;
  const clampP = (v: number) => Math.min(1, Math.max(0, v));

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Mueve $p$ (o pulsa «Ir a la entrada óptima») y cambia de canal. Activa «Descomponer» para ver $I = H(Y) - H(Y \mid X)$."
      controls={
        <>
          <Segmented
            label="Canal"
            value={kind}
            onChange={(k) => setKind(k)}
            options={[
              { value: 'bsc', label: 'Simétrico' },
              { value: 'bec', label: 'Borrado' },
              { value: 'z', label: 'Z' },
              { value: 'asym', label: 'Asimétrico' },
            ]}
          />
          {kind === 'bsc' && <Slider label="Probabilidad de error, $\varepsilon$" value={eps} min={0} max={1} step={0.01} onChange={setEps} format={(v) => num(v, 2)} />}
          {kind === 'bec' && <Slider label="Probabilidad de borrado, $\alpha$" value={alpha} min={0} max={1} step={0.01} onChange={setAlpha} format={(v) => num(v, 2)} />}
          {kind === 'z' && <Slider label="El 1 se recibe como 0 con prob. $\delta$" value={delta} min={0} max={1} step={0.01} onChange={setDelta} format={(v) => num(v, 2)} />}
          {kind === 'asym' && (
            <>
              <Slider label="$W(1 \mid 0)$" value={ga} min={0} max={1} step={0.01} onChange={setGa} format={(v) => num(v, 2)} color={X_COL[0]} />
              <Slider label="$W(0 \mid 1)$" value={gb} min={0} max={1} step={0.01} onChange={setGb} format={(v) => num(v, 2)} color={X_COL[1]} />
            </>
          )}
          <Slider label="Entrada: $p = \Pr(X = 1)$" value={p1} min={0} max={1} step={0.005} onChange={(v) => setP1(clampP(v))} format={(v) => num(v, 3)} color="var(--viz-5)" />
          <Toggle label="Descomponer $I$ en $H(Y)$ y $H(Y \mid X)$" checked={decomp} onChange={setDecomp} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setP1(Math.round(pStar * 1000) / 1000)} variant="primary">
              Ir a la entrada óptima
            </Button>
            <Button onClick={() => setP1(0.5)}>Entrada uniforme</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$I(X;Y)$ con esta $p$" value={`${num(I, 3)} bits`} emphasis color="var(--viz-5)" />
          <Readout label="$H(Y)$" value={`${num(HY, 3)} bits`} color="var(--viz-1)" />
          <Readout label="$H(Y \mid X)$" value={`${num(HYX, 3)} bits`} color="var(--viz-8)" />
          <Readout label="Capacidad $C = \max_p I$" value={`${num(C, 4)} bits`} emphasis />
          <Readout label="Entrada óptima $p^*$" value={useless ? 'cualquiera' : num(pStar, 3)} />
          <Readout label="Con la uniforme se pierde" value={`${num(Math.max(0, C - Iuni), 4)} bits`} />
          {formula && closed !== null && <Readout label={`Fórmula cerrada (${num(closed, 4)})`} value={formula} tex />}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.92fr) minmax(0, 1.08fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Diagrama de flujo del canal: entradas a la izquierda, salidas a la derecha, grosor de cada banda igual a la probabilidad conjunta">
            {bands.map((b, i) => (
              <path key={i} d={b.d} fill={X_COL[b.x]} opacity={0.5} stroke={X_COL[b.x]} strokeWidth={0.6} strokeOpacity={0.8} />
            ))}
            {[0, 1].map((x) => (
              <g key={x}>
                <rect x={NX0} y={px(yIn[x])} width={NW} height={px(Math.max(1.5, p[x] * sIn))} fill={X_COL[x]} rx={2} />
                <text x={NX0 - 8} y={px(yIn[x] + Math.max(1.5, p[x] * sIn) / 2 - 2)} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--ink)">
                  X = {x}
                </text>
                <text x={NX0 - 8} y={px(yIn[x] + Math.max(1.5, p[x] * sIn) / 2 + 12)} textAnchor="end" fontSize={11} fill="var(--ink-2)">
                  p = {num(p[x], 2)}
                </text>
              </g>
            ))}
            {Array.from({ length: m }, (_, y) => (
              <g key={y}>
                <rect x={NX1} y={px(yOut[y])} width={NW} height={px(Math.max(1.5, q[y] * sOut))} fill="var(--ink-3)" rx={2} />
                <text x={NX1 + NW + 8} y={px(yOut[y] + Math.max(1.5, q[y] * sOut) / 2 - 2)} fontSize={12} fontWeight={600} fill="var(--ink)">
                  Y = {outNames[y]}
                </text>
                <text x={NX1 + NW + 8} y={px(yOut[y] + Math.max(1.5, q[y] * sOut) / 2 + 12)} fontSize={11} fill="var(--ink-2)">
                  q = {num(q[y], 2)}
                </text>
              </g>
            ))}
            <text x={VB_W / 2} y={VB_H - 8} textAnchor="middle" fontSize={11} fill="var(--ink-2)" style={halo}>
              grosor de cada banda = p(x) · W(y | x)
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, 1]} y={[0, ymax]} equal={false} height={narrow ? 250 : 330} grid="major" xStep={0.25} margin={{ left: 44, bottom: 36, top: 12, right: 14 }} xLabel="p" yLabel="bits" ariaLabel="Información mutua en función de la distribución de entrada">
            {decomp && <Curve points={curve.HY} color="var(--viz-1)" width={2} dashed />}
            {decomp && <Curve points={curve.HYX} color="var(--viz-8)" width={2} dashed />}
            <Segment from={[0, C]} to={[1, C]} color="var(--ink-2)" width={1.25} dashed />
            <Curve points={curve.I} color="var(--viz-5)" width={3.25} />
            <Segment from={[p1, 0]} to={[p1, I]} color="var(--ink-3)" width={1} dashed />
            <PointMark at={[pStar, C]} color="var(--ink)" r={5} hollow />
            <PointMark at={[p1, I]} color="var(--viz-5)" r={6.5} />
            <Label at={[1, C]} tex={`C = ${num(C, 3)}`} offset={[-48, -14]} color="var(--ink-2)" size={12} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$I(p)$', color: 'var(--viz-5)', kind: 'line' },
            ...(decomp ? [{ label: '$H(Y)$ (cóncava)', color: 'var(--viz-1)', kind: 'dash' as const }, { label: '$H(Y \\mid X)$ (recta)', color: 'var(--viz-8)', kind: 'dash' as const }] : []),
            { label: 'capacidad $C$ y $p^*$', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
