import { useCallback, useId, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Draggable,
  Slider,
  Segmented,
  Select,
  Readout,
  Callout,
  RichText,
  LineChart,
  Legend,
  PointMark,
  usePlot,
  useNarrow,
  rng,
  type Vec2,
} from '@/widgets/kit';
import { ClientOnly, PlotText, bary, clampSimplex, fromBary, iProjection, klBits, log2SumExp2, log2TypeClassProb, meanOf, num, px, sci, toInterior } from './lib';

/*
  Interactivo 2 de m07-l16: Sanov, la forma más barata de lo improbable.
  Pregunta: si la media empírica cae en una región atípica E, ¿con qué probabilidad ocurre y de qué manera?
  E = {P : E_P[g] ≥ α} es un semiplano del símplex. Se marca la I-proyección P* (el punto de E con menor
  D(P‖Q), donde la curva de nivel de la KL toca el borde de E). A la izquierda, los tipos de E para el n elegido
  con área proporcional a su probabilidad condicionada a E: se agolpan junto a P* (condicional límite). A la
  derecha, Qⁿ(E) exacta (suma sobre clases de tipo), la cota 2^{−nD*} y una estimación de Monte Carlo ingenuo.
*/

type EvKey = 'mean' | 'freq3';
const EVENTS: Record<EvKey, { label: string; g: number[]; min: number; max: number; a0: number; tex: string }> = {
  mean: { label: 'Media de las caras (1, 2, 3)', g: [1, 2, 3], min: 1.05, max: 2.95, a0: 2.3, tex: '\\bar{x}_n \\ge \\alpha' },
  freq3: { label: 'Frecuencia de la cara 3', g: [0, 0, 1], min: 0.02, max: 0.98, a0: 0.45, tex: 'P_{x^n}(3) \\ge \\alpha' },
};
const Q0 = [0.5, 0.3, 0.2];
const N0 = 40;
const NGRID = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300];
const MC = 1000;
const LEVELS = [0.05, 0.15, 0.3, 0.6, 1, 1.6, 2.5];
const SUPD: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** Marca de eje logarítmico como potencia de 10: 10⁻¹³. */
const pow10 = (v: number) => {
  const e = Math.round(Math.log10(v));
  return e === 0 ? '1' : `10${String(e).split('').map((c) => SUPD[c] ?? c).join('')}`;
};
const TRI: number[][] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

/** Polígono E ∩ símplex (recorte de Sutherland-Hodgman en barícentricas) y segmento frontera. */
function clipHalfplane(g: number[], alpha: number): { poly: number[][]; edge: number[][] } {
  const val = (p: number[]) => meanOf(p, g) - alpha;
  const poly: number[][] = [];
  const edge: number[][] = [];
  for (let i = 0; i < 3; i++) {
    const a = TRI[i];
    const b = TRI[(i + 1) % 3];
    const va = val(a);
    const vb = val(b);
    if (va >= 0) poly.push(a);
    if ((va >= 0) !== (vb >= 0)) {
      const t = va / (va - vb);
      const c = a.map((x, j) => x + t * (b[j] - x));
      poly.push(c);
      edge.push(c);
    }
  }
  return { poly, edge };
}

function SimplexLayer({ q, g, alpha, pStar, dStar, cloud, condMean }: { q: number[]; g: number[]; alpha: number; pStar: number[] | null; dStar: number; cloud: { at: Vec2; w: number }[]; condMean: number[] | null }) {
  const { sx, sy, unit } = usePlot();
  const uid = useId().replace(/:/g, '');
  const tri = TRI.map((v) => fromBary(v));
  const triPts = tri.map((v) => `${px(sx(v[0]))},${px(sy(v[1]))}`).join(' ');
  const { poly, edge } = useMemo(() => clipHalfplane(g, alpha), [g, alpha]);
  const ePts = poly.map((v) => fromBary(v)).map((v) => `${px(sx(v[0]))},${px(sy(v[1]))}`).join(' ');
  const f = useCallback((x: number, y: number) => Math.min(40, klBits(clampSimplex(bary(x, y)), q)), [q]);
  const lineCol = useCallback(() => 'var(--ink-3)', []);
  const star = useMemo(() => (dStar > 1e-4 ? [dStar] : []), [dStar]);
  const rMax = Math.max(4, unit * 0.03);
  return (
    <g>
      <defs>
        <clipPath id={`sv${uid}`}>
          <polygon points={triPts} />
        </clipPath>
      </defs>
      <polygon points={triPts} fill="var(--viz-surface)" />
      {poly.length >= 3 && <polygon points={ePts} fill="var(--viz-5)" opacity={0.13} />}
      <g clipPath={`url(#sv${uid})`}>
        <Contours f={f} levels={LEVELS} color={lineCol} width={0.7} resolution={110} />
        {star.length > 0 && <Contours f={f} levels={star} color="var(--accent-strong)" width={2.4} resolution={140} />}
      </g>
      {edge.length === 2 && (
        <line x1={px(sx(fromBary(edge[0])[0]))} y1={px(sy(fromBary(edge[0])[1]))} x2={px(sx(fromBary(edge[1])[0]))} y2={px(sy(fromBary(edge[1])[1]))} stroke="var(--viz-5)" strokeWidth={2.2} />
      )}
      <polygon points={triPts} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeLinejoin="round" />
      {cloud.map((c, i) => (
        <circle key={i} cx={px(sx(c.at[0]))} cy={px(sy(c.at[1]))} r={px(Math.max(0.8, Math.sqrt(c.w) * rMax))} fill="var(--viz-5)" opacity={0.75} />
      ))}
      {condMean && <PointMark at={fromBary(condMean)} color="var(--viz-5)" r={5} hollow />}
      {pStar && <PointMark at={fromBary(pStar)} color="var(--ink)" r={5} label="P*" labelOffset={[10, -10]} />}
    </g>
  );
}

export default function SanovRareEvent({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ev, setEv] = useState<EvKey>('mean');
  const [alpha, setAlpha] = useState(EVENTS.mean.a0);
  const [q, setQ] = useState<number[]>(Q0);
  const [n, setN] = useState(N0);
  const [view, setView] = useState<'prob' | 'exp'>('prob');
  const narrow = useNarrow();
  const g = EVENTS[ev].g;

  const proj = useMemo(() => iProjection(q, g, alpha), [q, g, alpha]);
  const pStar = proj?.p ?? null;
  const dStar = pStar ? klBits(pStar, q) : Infinity;
  const inE = (k: number[], m: number) => meanOf(k, g) / m >= alpha - 1e-12;

  // probabilidad exacta de E para cada n de la rejilla (suma sobre clases de tipo)
  const exact = useMemo(
    () =>
      NGRID.map((m) => {
        const terms: number[] = [];
        for (let k1 = 0; k1 <= m; k1++)
          for (let k2 = 0; k2 <= m - k1; k2++) {
            const k = [k1, k2, m - k1 - k2];
            if (inE(k, m)) terms.push(log2TypeClassProb(k, q));
          }
        return log2SumExp2(terms);
      }),
    [q, g, alpha], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Monte Carlo ingenuo: MC muestras de longitud m por cada n
  const naive = useMemo(() => {
    const r = rng(7).uniform;
    const c1 = q[0];
    const c2 = q[0] + q[1];
    return NGRID.map((m) => {
      let hits = 0;
      for (let s = 0; s < MC; s++) {
        let sg = 0;
        for (let i = 0; i < m; i++) {
          const u = r();
          sg += u < c1 ? g[0] : u < c2 ? g[1] : g[2];
        }
        if (sg / m >= alpha - 1e-12) hits++;
      }
      return hits / MC;
    });
  }, [q, g, alpha]);

  // nube condicional para el n elegido y marginal de X₁ dado E
  const { cloud, condMean, lpn } = useMemo(() => {
    const items: { k: number[]; lp: number }[] = [];
    for (let k1 = 0; k1 <= n; k1++)
      for (let k2 = 0; k2 <= n - k1; k2++) {
        const k = [k1, k2, n - k1 - k2];
        if (inE(k, n)) items.push({ k, lp: log2TypeClassProb(k, q) });
      }
    if (!items.length) return { cloud: [], condMean: null, lpn: -Infinity };
    const tot = log2SumExp2(items.map((t) => t.lp));
    const cm = [0, 0, 0];
    const cl: { at: Vec2; w: number }[] = [];
    let wmax = 0;
    for (const t of items) wmax = Math.max(wmax, 2 ** (t.lp - tot));
    for (const t of items) {
      const w = 2 ** (t.lp - tot);
      for (let j = 0; j < 3; j++) cm[j] += (w * t.k[j]) / n;
      if (w > 2e-3 * wmax) cl.push({ at: fromBary(t.k.map((v) => v / n)), w: w / wmax });
    }
    return { cloud: cl, condMean: cm, lpn: tot };
  }, [n, q, g, alpha]); // eslint-disable-line react-hooks/exhaustive-deps

  const notRare = dStar < 1e-6;
  const reset = () => {
    setEv('mean');
    setAlpha(EVENTS.mean.a0);
    setQ(Q0);
    setN(N0);
    setView('prob');
  };

  const series =
    view === 'prob'
      ? [
          { name: en ? 'Exact Qⁿ(E)' : 'Qⁿ(E) exacta', color: 'var(--viz-5)', points: NGRID.map((m, i) => [m, 2 ** exact[i]] as [number, number]) },
          { name: '2^(−n D*)', color: 'var(--ink-2)', dashed: true, points: NGRID.map((m) => [m, 2 ** (-m * dStar)] as [number, number]) },
          { name: en ? `Naive Monte Carlo (${MC} samples)` : `Monte Carlo ingenuo (${MC} muestras)`, color: 'var(--viz-1)', points: NGRID.map((m, i) => [m, naive[i] > 0 ? naive[i] : NaN] as [number, number]) },
        ]
      : [
          { name: '−(1/n) log₂ Qⁿ(E)', color: 'var(--viz-5)', points: NGRID.map((m, i) => [m, -exact[i] / m] as [number, number]) },
          { name: 'D* = D(P*‖Q)', color: 'var(--ink-2)', dashed: true, points: NGRID.map((m) => [m, dStar] as [number, number]) },
          { name: en ? `Naive Monte Carlo (${MC} samples)` : `Monte Carlo ingenuo (${MC} muestras)`, color: 'var(--viz-1)', points: NGRID.map((m, i) => [m, naive[i] > 0 ? -Math.log2(naive[i]) / m : NaN] as [number, number]) },
        ];

  const minProb = Math.min(...exact.map((l) => 2 ** l).filter((v) => v > 0), 2 ** (-300 * dStar));
  const lastHit = NGRID.filter((_, i) => naive[i] > 0).pop() ?? 0;

  const status = notRare
    ? { tone: 'warn' as const, text: en ? 'Q is already in E: the event is not rare, $D^* = 0$ and $Q^n(E)$ does not decay exponentially (it tends to 1 or a constant). Move $\\alpha$ or $Q$.' : 'Q ya está dentro de E: el suceso no es raro, $D^* = 0$ y $Q^n(E)$ no decae exponencialmente (tiende a 1 o a una constante). Mueve $\\alpha$ o $Q$.' }
    : { tone: 'info' as const, text: en ? `The highest-weight types in $E$ (magenta dots) cluster near $P^*$: if the event occurs, it almost certainly occurs “in the manner of $P^*$”. Naive Monte Carlo last sees the event at $n = ${lastHit}$ and estimates 0 thereafter.` : `Los tipos de $E$ que más pesan (puntos magenta) se agolpan junto a $P^*$: si el suceso ocurre, ocurre casi seguro «a la manera de $P^*$». El Monte Carlo ingenuo ve el suceso por última vez en $n = ${lastHit}$ y a partir de ahí estima 0.` };

  const f3 = (v: number[]) => `(${v.map((x) => num(x, 3)).join(', ')})`;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Move $\\alpha$ to make the event rarer and drag $Q$. Increase $n$ and watch the conditional cloud close around $P^*$." : "Mueve $\\alpha$ para hacer el suceso más raro y arrastra $Q$. Sube $n$ y mira cómo la nube condicionada se cierra sobre $P^*$."}
      controls={
        <>
          <Select label={en ? "Event" : "Suceso"} value={ev} options={(Object.keys(EVENTS) as EvKey[]).map((k) => ({ value: k, label: en ? (k === 'mean' ? 'Mean of faces (1, 2, 3)' : 'Frequency of face 3') : EVENTS[k].label }))} onChange={(k) => { setEv(k); setAlpha(EVENTS[k].a0); }} />
          <Slider label={en ? "Threshold $\\alpha$" : "Umbral $\\alpha$"} value={alpha} min={EVENTS[ev].min} max={EVENTS[ev].max} step={0.01} onChange={setAlpha} />
          <Slider label={en ? "$n$ for the conditional cloud" : "$n$ de la nube condicionada"} value={n} min={5} max={150} step={1} onChange={setN} format={(v) => String(v)} />
          <Segmented label={en ? "Plot" : "Gráfica"} value={view} options={[{ value: 'prob', label: en ? 'Probability' : 'Probabilidad' }, { value: 'exp', label: en ? 'Exponent' : 'Exponente' }]} onChange={setView} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Event $E$" : "Suceso $E$"} value={`${en ? 'mean of g' : 'media de g'} ≥ ${num(alpha, 2)},  g = (${g.join(', ')})`} />
          <Readout label={en ? "$Q$ and its mean" : "$Q$ y su media"} value={`${f3(q)},  ${num(meanOf(q, g), 3)}`} color="var(--viz-2)" />
          <Readout label={en ? "$P^*$ (I-projection)" : "$P^*$ (I-proyección)"} value={pStar ? f3(pStar) : (en ? 'n/a' : 'n/d')} />
          <Readout label="$D^* = \KL(P^*\,\|\,Q)$" value={`${num(dStar, 4)} bits`} emphasis />
          <Readout label={en ? "Tilt $\\lambda$" : "$\\lambda$ de la inclinación"} value={proj ? `${num(proj.lam, 3)} nats` : (en ? 'n/a' : 'n/d')} />
          <Readout label={`$Q^n(E)$ ${en ? 'with' : 'con'} $n = ${n}$`} value={sci(lpn)} />
          <Readout label={en ? "$-\\tfrac1n\\log_2 Q^n(E)$ versus $D^*$" : "$-\\tfrac1n\\log_2 Q^n(E)$ frente a $D^*$"} value={`${num(-lpn / n, 4)}  ${en ? 'versus' : 'frente a'}  ${num(dStar, 4)}`} />
          <Readout label={en ? "Exact $\\Pr(X_1 = \\cdot \\mid E)$" : "$\\Pr(X_1 = \\cdot \\mid E)$ exacta"} value={condMean ? f3(condMean) : (en ? 'n/a' : 'n/d')} color="var(--viz-5)" />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.1fr)', gap: narrow ? '0.75rem' : '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-0.07, 1.07]} y={[-0.08, 0.94]} grid={false} axes={false} ticks={false} height={narrow ? 320 : 380} margin={{ left: 2, right: 2, top: 2, bottom: 2 }} ariaLabel={en ? "Simplex with event E, I-projection and conditional types" : "Símplex con el suceso E, la I-proyección y los tipos condicionados"}>
            <SimplexLayer q={q} g={g} alpha={alpha} pStar={notRare ? null : pStar} dStar={dStar} cloud={notRare ? [] : cloud} condMean={notRare ? null : condMean} />
            <PlotText at={fromBary([1, 0, 0])} offset={[4, 14]} anchor="start">{en ? 'face 1' : 'cara 1'}</PlotText>
            <PlotText at={fromBary([0, 1, 0])} offset={[-4, 14]} anchor="end">{en ? 'face 2' : 'cara 2'}</PlotText>
            <PlotText at={fromBary([0, 0, 1])} offset={[0, -12]}>{en ? 'face 3' : 'cara 3'}</PlotText>
            <Draggable value={fromBary(q)} onChange={(pt) => setQ(toInterior(pt, 0.04))} color="var(--viz-2)" r={7} label="Q" labelOffset={[12, -14]} name={en ? "distribution Q" : "distribución Q"} constrain={(pt) => fromBary(toInterior(pt, 0.04))} />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'event $E$ and its boundary' : 'suceso $E$ y su frontera', color: 'var(--viz-5)', kind: 'line' },
                { label: en ? 'contour $\\KL(P\\,\\|\\,Q) = D^*$' : 'curva de nivel $\\KL(P\\,\\|\\,Q) = D^*$', color: 'var(--accent-strong)', kind: 'line' },
                { label: en ? 'types in $E$, area ∝ conditional probability' : 'tipos de $E$, área ∝ probabilidad condicionada', color: 'var(--viz-5)', kind: 'dot' },
                { label: en ? 'conditional mean $\\Pr(X_1 = \\cdot \\mid E)$ (hollow circle)' : 'media condicionada $\\Pr(X_1 = \\cdot \\mid E)$ (círculo hueco)', color: 'var(--viz-5)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' }}>
            {view === 'prob' ? (en ? 'Event probability versus n (log scale)' : 'Probabilidad del suceso según n (escala logarítmica)') : (en ? 'Exponent per symbol versus n, in bits' : 'Exponente por símbolo según n, en bits')}
          </div>
          <ClientOnly minHeight={300}>
            {notRare ? (
              <Callout tone="warn">
                <RichText text={en ? "Without a rare event there is no exponent to show." : "Sin suceso raro no hay exponente que mostrar."} />
              </Callout>
            ) : (
              <LineChart
                key={view}
                series={series}
                height={narrow ? 260 : 320}
                x={{ label: 'n', log: true, domain: [1, 300], format: (v) => String(Math.round(v)) }}
                y={view === 'prob' ? { log: true, domain: [Math.max(1e-300, minProb * 0.5), 1], format: pow10 } : { label: en ? 'bits per symbol' : 'bits por símbolo', domain: [0, Math.max(0.05, Math.min(4, Math.max(...series[0].points.map((p) => p[1]).filter(Number.isFinite)) * 1.1))] }}
              />
            )}
          </ClientOnly>
        </div>
      </div>
    </Widget>
  );
}
