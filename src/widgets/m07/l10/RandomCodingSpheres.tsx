import { useId, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Label, Slider, Button, Readout, Legend, Callout, RichText, rng, useNarrow, type Vec2 } from '@/widgets/kit';
import { PlotText, ballStats, capBSC, h2, log2Rho, num, perrRandom, px } from './lib';

/*
  Interactivo 1 de m07-l10: esferas de ruido en el espacio de Hamming.
  Pregunta: ¿cuántas palabras de código caben en {0,1}^n si alrededor de cada una hay que reservar su bola de ruido?
  Izquierda: mapa de densidad. Una ventana del espacio con (como mucho) K palabras de código; cada disco ocupa en la
  ventana la misma fracción que su bola de Hamming de radio r = ⌊n(ε + δ)⌋ ocupa en el espacio. Lo recibido, y, cae en
  la bola de la palabra enviada; las bolas ajenas que también lo contienen son confusiones.
  Derecha: la probabilidad de error exacta (promediada sobre el código aleatorio) del decodificador de bola frente a R,
  para varias longitudes: al crecer n se convierte en un escalón en 1 − h2(ε + δ), y la capacidad es su límite δ → 0.
  Debajo: el presupuesto de volumen en bits, nR + log2 V frente a n.
*/

const K = 48;
const SEED0 = 7;
const REF_N = [50, 200, 1000];
const N_MIN = 20;
const N_MAX = 2000;
const toN = (t: number) => Math.round(N_MIN * (N_MAX / N_MIN) ** t);
const fromN = (n: number) => Math.log(n / N_MIN) / Math.log(N_MAX / N_MIN);
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶' };
const pow10 = (k: number) => (k === 0 ? '1' : `10${String(k).split('').map((c) => SUP[c]).join('')}`);
const Y_MIN = -6;

/** Distancia en el toro unidad. */
function torusDist(a: Vec2, b: Vec2): number {
  let dx = Math.abs(a[0] - b[0]);
  let dy = Math.abs(a[1] - b[1]);
  dx = Math.min(dx, 1 - dx);
  dy = Math.min(dy, 1 - dy);
  return Math.hypot(dx, dy);
}

function makeCenters(seed: number): Vec2[] {
  const g = rng(seed);
  const pts: Vec2[] = [[0.5, 0.5]];
  for (let i = 1; i < K; i++) pts.push([g.uniform(), g.uniform()]);
  return pts;
}

export default function RandomCodingSpheres({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const clip = useId().replace(/:/g, '');
  const [R, setR] = useState(0.42);
  const [t, setT] = useState(fromN(200));
  const [eps, setEps] = useState(0.11);
  const [delta, setDelta] = useState(0.03);
  const [seed, setSeed] = useState(SEED0);

  const n = toN(t);
  const C = capBSC(eps);
  const Rd = Math.max(0, 1 - h2(Math.min(0.5, eps + delta)));
  const b = useMemo(() => ballStats(n, eps, delta), [n, eps, delta]);
  const centers = useMemo(() => makeCenters(seed), [seed]);
  const pe = perrRandom(b, R);
  const l2rho = log2Rho(b, R);

  // ventana: c palabras de código; cada disco ocupa (V / 2^n)(M / c) del cuadrado unidad
  const nR = n * R;
  const shown = nR < Math.log2(K) ? Math.max(1, Math.round(2 ** nR)) : K;
  const log2Area = b.log2V - n + nR - Math.log2(shown);
  const area = 2 ** Math.min(4, log2Area);
  const rad = Math.sqrt(area / Math.PI);
  const ang = 0.7;
  const y: Vec2 = [0.5 + 0.82 * Math.min(rad, 0.3) * Math.cos(ang), 0.5 + 0.82 * Math.min(rad, 0.3) * Math.sin(ang)];
  const hitIdx = centers.slice(1, shown).map((c, i) => (torusDist(c, y) < rad ? i + 1 : -1)).filter((i) => i > 0);

  // curvas Pe(R)
  const curves = useMemo(() => {
    const ns = [...REF_N.filter((m) => Math.abs(m - n) > 2), n];
    return ns.map((m) => {
      const bs = m === n ? b : ballStats(m, eps, delta);
      const pts: Vec2[] = [];
      for (let i = 0; i <= 160; i++) {
        const r = i / 160;
        const p = perrRandom(bs, r);
        pts.push([r, Math.max(Y_MIN, Math.log10(Math.max(p, 1e-300)))]);
      }
      return { n: m, pts, current: m === n };
    });
  }, [n, eps, delta, b]);

  const reset = () => {
    setR(0.42);
    setT(fromN(200));
    setEps(0.11);
    setDelta(0.03);
    setSeed(SEED0);
  };

  // presupuesto de volumen (bits)
  const used = nR + b.log2V;
  const scaleMax = Math.max(n, used) * 1.04;
  const BW = 300;
  const bx = (v: number) => px((v / scaleMax) * BW);

  const regime =
    R < Rd
      ? { tone: 'good' as const, text: en ? `$R$ is below $1 - h_2(\\varepsilon + \\delta) = ${num(Rd, 3)}$: the budget has room and mean coverage $\\rho$ decays exponentially with $n$. Both collisions and noise outside the ball contribute to error; which dominates depends on their decay rates.` : `$R$ está por debajo de $1 - h_2(\\varepsilon + \\delta) = ${num(Rd, 3)}$: el presupuesto cabe con margen y la cobertura media $\\rho$ decae exponencialmente con $n$. El error recibe contribuciones tanto de colisiones como de ruido fuera de la bola; cuál domina depende de sus ritmos de decaimiento.` }
      : R <= C
        ? { tone: 'info' as const, text: en ? `Between $1 - h_2(\\varepsilon + \\delta) = ${num(Rd, 3)}$ and $C = ${num(C, 3)}$: at this length the budget may barely fit, but with this slack above the threshold coverage $\\rho$ grows exponentially with $n$; at the threshold this exponential conclusion does not apply. The rate is achievable: reduce $\\delta$ (and increase $n$ to keep noise inside the ball).` : `Entre $1 - h_2(\\varepsilon + \\delta) = ${num(Rd, 3)}$ y $C = ${num(C, 3)}$: a esta longitud el presupuesto puede cuadrar aún por poco, pero con esta holgura por encima del umbral la cobertura $\\rho$ crece exponencialmente con $n$; en el umbral esa conclusión exponencial no se aplica. La tasa es alcanzable: baja $\\delta$ (y sube $n$ para que el ruido siga dentro de la bola).` }
        : { tone: 'warn' as const, text: en ? `$R > C = ${num(C, 3)}$: they cannot fit with any slack. Noise occupies at least $2^{n h_2(\\varepsilon)}$ sequences per word and $nR + n h_2(\\varepsilon) > n$. Error tends to 1.` : `$R > C = ${num(C, 3)}$: no caben con ninguna holgura. El ruido ocupa al menos $2^{n h_2(\\varepsilon)}$ secuencias por palabra y $nR + n h_2(\\varepsilon) > n$. El error tiende a 1.` };

  const W = 300;
  const sq = (v: number) => px(v * W);
  const discs = centers.slice(0, shown);
  const offsets: Vec2[] = [];
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) offsets.push([dx, dy]);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Increase rate $R$ until balls overlap; then increase $n$ with $R$ on each side of the dashed threshold and compare." : "Sube la tasa $R$ hasta que las bolas se solapen; después sube $n$ con $R$ a cada lado del umbral discontinuo y compara."}
      controls={
        <>
          <Slider label={en ? "Rate $R$ (bits per use)" : "Tasa $R$ (bits por uso)"} value={R} min={0.02} max={0.98} step={0.01} onChange={setR} format={(v) => num(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? "Length $n$" : "Longitud $n$"} value={t} min={0} max={1} step={0.005} onChange={setT} format={() => String(n)} />
          <Slider label={en ? "Channel noise, $\\varepsilon$" : "Ruido del canal, $\\varepsilon$"} value={eps} min={0.01} max={0.3} step={0.01} onChange={setEps} format={(v) => num(v, 2)} />
          <Slider label={en ? "Radius slack, $\\delta$" : "Holgura del radio, $\\delta$"} value={delta} min={0.005} max={0.1} step={0.005} onChange={setDelta} format={(v) => num(v, 3)} color="var(--viz-3)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another random code' : 'Otro código aleatorio'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Capacity $C$" : "Capacidad $C$"} value={`${num(C, 3)} bits`} emphasis />
          <Readout label={en ? "Ball radius $r$" : "Radio de la bola $r$"} value={String(b.r)} color="var(--viz-3)" />
          <Readout label={en ? "Words $M = 2^{nR}$" : "Palabras $M = 2^{nR}$"} value={nR < 13 ? String(Math.round(2 ** nR)) : `2^{${num(nR, 0)}}`} tex={nR >= 13} color="var(--viz-1)" />
          <Readout label={en ? "Ball volume $V$" : "Volumen de una bola $V$"} value={`2^{${num(b.log2V, 1)}}`} tex color="var(--viz-3)" />
          <Readout label={en ? "Mean coverage $\\rho$" : "Cobertura media $\\rho$"} value={Number.isFinite(l2rho) ? `2^{${num(l2rho, 1)}}` : '0'} tex />
          <Readout label={en ? "Noise outside the ball" : "Ruido fuera de la bola"} value={b.pOut < 1e-4 ? b.pOut.toExponential(1).replace('-', '−') : num(b.pOut, 4)} />
          <Readout label={en ? "Mean error $\\bar{P}_e$" : "Error medio $\\bar{P}_e$"} value={pe < 1e-4 ? pe.toExponential(1).replace('-', '−') : num(pe, 4)} emphasis color="var(--viz-5)" />
          <Callout tone={regime.tone}>
            <RichText text={regime.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.1rem' }}>
            {shown < K ? (en ? `The full space: ${shown} codewords` : `El espacio entero: ${shown} palabras de código`) : (en ? `A window with ${K} of the M words` : `Una ventana con ${K} de las M palabras`)}
          </div>
          <svg viewBox={`0 0 ${W} ${W}`} style={{ display: 'block', width: '100%', maxWidth: 360, height: 'auto', margin: '0 auto' }} role="img" aria-label={en ? "Density map: discs represent aggregate coverage; outlines distinguish sent, other and conflicting balls" : "Mapa de densidad: discos de cobertura agregada; los contornos distinguen la bola enviada, las ajenas y las conflictivas"}>
            <defs>
              <clipPath id={`win-${clip}`}>
                <rect x={0} y={0} width={W} height={W} />
              </clipPath>
            </defs>
            <rect x={0.5} y={0.5} width={W - 1} height={W - 1} fill="var(--viz-surface)" stroke="var(--line-strong)" />
            <g clipPath={`url(#win-${clip})`}>
              {discs.map((c, i) => {
                const hit = hitIdx.includes(i);
                const sent = i === 0;
                const col = sent ? 'var(--viz-3)' : hit ? 'var(--viz-8)' : 'var(--viz-1)';
                return offsets
                  .filter(([dx, dy]) => (dx === 0 && dy === 0) || rad > 0.5 || (Math.abs(c[0] + dx - 0.5) < 0.5 + rad && Math.abs(c[1] + dy - 0.5) < 0.5 + rad))
                  .map(([dx, dy]) => (
                    <circle
                      key={`${i}-${dx}-${dy}`}
                      cx={sq(c[0] + dx)}
                      cy={sq(1 - (c[1] + dy))}
                      r={px(Math.min(rad, 3) * W)}
                      fill={col}
                      fillOpacity={sent ? 0.28 : hit ? 0.22 : 0.13}
                      stroke={col}
                      strokeOpacity={0.75}
                      strokeWidth={sent || hit ? 1.6 : 0.9}
                      strokeDasharray={sent ? undefined : hit ? '5 2' : '1 3'}
                    />
                  ));
              })}
              {discs.map((c, i) => (
                <circle key={`p${i}`} cx={sq(c[0])} cy={sq(1 - c[1])} r={i === 0 ? 4 : 2.4} fill={i === 0 ? 'var(--viz-3)' : 'var(--ink-2)'} />
              ))}
              <g transform={`translate(${sq(y[0])} ${sq(1 - y[1])})`}>
                <path d="M-5,-5 L5,5 M-5,5 L5,-5" stroke="var(--viz-5)" strokeWidth={2.6} strokeLinecap="round" />
              </g>
            </g>
            <text x={sq(y[0]) + 8} y={sq(1 - y[1]) - 8} fontSize={12} fontWeight={700} fill="var(--viz-5)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              y
            </text>
          </svg>
          <div style={{ marginTop: '0.5rem' }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.1rem' }}>{en ? 'Volume budget, in bits' : 'Presupuesto de volumen, en bits'}</div>
            <svg viewBox={`0 0 ${BW} 44`} style={{ display: 'block', width: '100%', maxWidth: 360, height: 'auto', margin: '0 auto' }} role="img" aria-label={en ? "Stacked bar: bits used by codewords and balls versus n bits of space" : "Barra apilada: bits que gastan las palabras de código y las bolas frente a los n bits del espacio"}>
              <rect x={0} y={6} width={bx(nR)} height={16} fill="var(--viz-1)" opacity={0.75} />
              <rect x={bx(nR)} y={6} width={px(Math.max(0, bx(used) - bx(nR)))} height={16} fill="var(--viz-3)" opacity={0.75} />
              {used > n && <rect x={bx(n)} y={6} width={px(bx(used) - bx(n))} height={16} fill="none" stroke="var(--viz-8)" strokeWidth={2} />}
              <line x1={bx(n)} x2={bx(n)} y1={1} y2={27} stroke="var(--ink)" strokeWidth={2} />
              <text x={Math.min(bx(n), BW - 2)} y={40} textAnchor={bx(n) > BW - 40 ? 'end' : 'middle'} fontSize={11} fill="var(--ink-2)">
                n = {n}
              </text>
              <text x={2} y={40} fontSize={11} fill="var(--ink-2)">
                nR + log₂V = {num(used, 0)}
              </text>
            </svg>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, 1]} y={[Y_MIN, 0.15]} equal={false} height={narrow ? 250 : 320} grid={false} ticks={false} axes={false} margin={{ left: 40, bottom: 34, top: 10, right: 12 }} ariaLabel={en ? "Random-code error probability versus rate on a logarithmic scale" : "Probabilidad de error del código aleatorio frente a la tasa, en escala logarítmica"}>
            {[0, -1, -2, -3, -4, -5, -6].map((k) => (
              <g key={k}>
                <Segment from={[0, k]} to={[1, k]} color="var(--viz-grid)" width={1} />
                <Label at={[0, k]} text={pow10(k)} offset={[-19, 0]} size={11} color="var(--viz-text)" />
              </g>
            ))}
            {[0, 0.25, 0.5, 0.75, 1].map((r) => (
              <Label key={r} at={[r, Y_MIN]} text={num(r, 2)} offset={[r === 0 ? 8 : r === 1 ? -8 : 0, 12]} size={11} color="var(--viz-text)" />
            ))}
            <Label at={[0.5, Y_MIN]} text={en ? "rate R (bits per use)" : "tasa R (bits por uso)"} offset={[0, 27]} size={11.5} color="var(--ink-2)" />
            <Segment from={[C, Y_MIN]} to={[C, 0]} color="var(--ink)" width={1.6} />
            <Segment from={[Rd, Y_MIN]} to={[Rd, 0]} color="var(--viz-3)" width={1.4} dashed />
            {curves.map((c) => (
              <Curve key={c.n} points={c.pts} color={c.current ? 'var(--viz-5)' : 'var(--ink-3)'} width={c.current ? 3 : 1.4} opacity={c.current ? 1 : 0.7} dashed={!c.current} />
            ))}
            {curves
              .filter((c) => !c.current)
              .map((c) => {
                const p = c.pts[4];
                return (
                  <PlotText key={`l${c.n}`} at={p} anchor="start" offset={[2, p[1] < -5.4 ? -9 : 9]} style={{ fontWeight: 400, fontSize: 10, fill: 'var(--ink-3)' }}>
                    {`n=${c.n}`}
                  </PlotText>
                );
              })}
            <PointMark at={[R, Math.max(Y_MIN, Math.log10(Math.max(pe, 1e-300)))]} color="var(--viz-5)" r={6} />
            <PlotText at={[C, 0]} anchor="start" offset={[4, 6]} style={{ fill: 'var(--ink)' }}>
              C
            </PlotText>
            <PlotText at={[Rd, 0]} anchor="end" offset={[-4, 6]} style={{ fill: 'var(--viz-3)' }}>
              {'1 − h₂(ε+δ)'}
            </PlotText>
          </Plot>
          <Legend
            items={[
              { label: `${en ? 'mean error with' : 'error medio con'} n = ${n}`, color: 'var(--viz-5)', kind: 'line' },
              { label: en ? 'other lengths' : 'otras longitudes', color: 'var(--ink-3)', kind: 'dash' },
              { label: en ? 'capacity $C$' : 'capacidad $C$', color: 'var(--ink)', kind: 'line' },
              { label: en ? 'threshold with slack $\\delta$' : 'umbral con holgura $\\delta$', color: 'var(--viz-3)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'sent-word ball (solid outline)' : 'bola enviada (contorno continuo)', color: 'var(--viz-3)', kind: 'dot' },
            { label: en ? 'other balls (dotted outline)' : 'bolas ajenas (contorno punteado)', color: 'var(--viz-1)', kind: 'dot' },
            { label: `${en ? 'other balls containing y (dashed outline)' : 'bolas ajenas que contienen y (contorno discontinuo)'}: ${hitIdx.length}`, color: 'var(--viz-8)', kind: 'dot' },
            { label: en ? '$nR$ bits (words)' : '$nR$ bits (palabras)', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? '$\\log_2 V$ bits (ball)' : '$\\log_2 V$ bits (bola)', color: 'var(--viz-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
