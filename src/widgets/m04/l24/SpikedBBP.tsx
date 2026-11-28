import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  rng,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  linePath,
  histDensity,
  symEigvals,
  topEigvec,
  gram,
  mpDensity,
  mpEdges,
  bbp,
  twEdge,
  fix,
} from './lib';

/*
  Interactivo 3 de m04-l24: la transición BBP.
  Pregunta: ¿cuándo detecta PCA una dirección con más varianza que el resto?
  n = 400 datos gaussianos con Σ = I + β e₁e₁ᵀ en dimensión d = γn. Se usa el mismo ruido para todos los β (solo se
  reescala la primera coordenada), así que al mover β se ve evolucionar el mismo espectro. Izquierda: histograma de
  autovalores de Σ̂, densidad de Marchenko-Pastur, el mayor autovalor (rojo) y su predicción. Derecha: solapamiento
  ⟨v̂₁, e₁⟩² frente a β con la curva límite (1 − γ/β²)/(1 + γ/β), nula por debajo de √γ; cada β visitado deja un punto.
*/

const N = 400;
const BETA_MAX = 3;
const X_MAX = 5.6;

interface Base {
  key: string;
  S0: Float64Array;
  d: number;
}

interface Pt {
  beta: number;
  ov: number;
  lam: number;
}

function makeBase(g: number, seed: number): Omit<Base, 'key'> {
  const d = Math.max(4, Math.round(g * N));
  const r = rng(424242 + seed * 977 + d);
  const Z = new Float64Array(N * d);
  for (let i = 0; i < Z.length; i++) Z[i] = r.normal();
  return { S0: gram(Z, N, d), d };
}

function spectrumAt(base: Base, beta: number) {
  const { S0, d } = base;
  const S = Float64Array.from(S0);
  const c = Math.sqrt(1 + beta);
  for (let j = 0; j < d; j++) {
    S[j] *= c;
    S[j * d] *= c;
  }
  const eig = symEigvals(Float64Array.from(S), d);
  const lam = eig[d - 1];
  const v = topEigvec(S, d, lam);
  return { eig, lam, ov: v[0] * v[0] };
}

const BXS = Array.from({ length: 301 }, (_, i) => (BETA_MAX * i) / 300);

export default function SpikedBBP({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [g, setG] = useState(0.5);
  const [beta, setBeta] = useState(1.5);
  const [seed, setSeed] = useState(1);
  const [base, setBase] = useState<Base | null>(null);
  const [hist, setHist] = useState<Pt[]>([]);
  const [cur, setCur] = useState<{ key: string; eig: Float64Array; lam: number; ov: number } | null>(null);
  const [sweeping, setSweeping] = useState(false);
  const sweepRef = useRef<number | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(440, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);
  const baseKey = `${g}-${seed}`;

  // ruido base (una vez por γ y semilla)
  useEffect(() => {
    if (base?.key === baseKey) return;
    const id = window.setTimeout(() => {
      setBase({ key: baseKey, ...makeBase(g, seed) });
      setHist([]);
    }, 30);
    return () => window.clearTimeout(id);
  }, [baseKey, base, g, seed]);

  // espectro en el β actual
  const curKey = `${baseKey}-${beta}`;
  useEffect(() => {
    if (!base || base.key !== baseKey || cur?.key === curKey) return;
    const id = window.setTimeout(() => {
      const s = spectrumAt(base, beta);
      setCur({ key: curKey, ...s });
      setHist((h) => (h.some((p) => Math.abs(p.beta - beta) < 1e-9) ? h : [...h, { beta, ov: s.ov, lam: s.lam }]));
    }, 15);
    return () => window.clearTimeout(id);
  }, [base, baseKey, beta, cur, curKey]);

  // barrido de β de 0 a 3
  useEffect(() => {
    if (!sweeping) return;
    let b = 0;
    const step = () => {
      setBeta(Number(b.toFixed(2)));
      b += 0.1;
      if (b <= BETA_MAX + 1e-9) sweepRef.current = window.setTimeout(step, 110);
      else setSweeping(false);
    };
    step();
    return () => {
      if (sweepRef.current) window.clearTimeout(sweepRef.current);
    };
  }, [sweeping]);

  const ready = cur?.key === curKey ? cur : null;
  const shown = ready ?? (cur && cur.key.startsWith(`${baseKey}-`) ? cur : null);
  const th = Math.sqrt(g);
  const pred = bbp(beta, g);
  const [lm, lp] = mpEdges(g);
  const d = Math.max(4, Math.round(g * N));
  const tw = twEdge(N, d);
  const zTW = shown ? (shown.lam - tw.mu) / tw.sd : NaN;

  const curve = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= 300; i++) {
      const x = lm + ((lp - lm) * i) / 300;
      xs.push(x);
      ys.push(mpDensity(x, g));
    }
    return { xs, ys };
  }, [g, lm, lp]);
  const ovCurve = useMemo(() => BXS.map((b) => bbp(b, g).overlap), [g]);

  const BINS = 56;
  const h = useMemo(() => (shown ? histDensity(shown.eig, 0, X_MAX, BINS) : null), [shown]);

  /* ---------- panel A ---------- */
  const hA = narrow ? 240 : 290;
  const mA = { l: 36, r: 10, t: 14, b: 34 };
  const yMax = 1.3;
  const sxA = scaleOf(0, X_MAX, mA.l, wA - mA.r);
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);

  /* ---------- panel B ---------- */
  const hB = narrow ? 220 : 290;
  const mB = { l: 36, r: 10, t: 14, b: 34 };
  const sxB = scaleOf(0, BETA_MAX, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);

  const reset = () => {
    setSweeping(false);
    setG(0.5);
    setBeta(1.5);
    setHist([]);
  };

  const red = 'var(--viz-8)';
  const lamLabelX = shown ? Math.min(wA - mA.r - 4, sxA(Math.min(shown.lam, X_MAX)) + 6) : 0;
  const lamLabelRight = shown ? sxA(Math.min(shown.lam, X_MAX)) > wA - 110 : false;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Lower $\\beta$ below $\\sqrt\\gamma$: the red eigenvalue sinks into the bulk edge and the leading eigenvector stops pointing toward the signal. Press “Sweep $\\beta$” to trace the transition with the same noise." : "Baja $\\beta$ por debajo de $\\sqrt\\gamma$: el autovalor rojo se hunde en el borde del bulk y el autovector superior deja de apuntar a la señal. Pulsa «Barrer $\\beta$» para trazar la transición entera con el mismo ruido."}
      controls={
        <>
          <Slider label={en ? "Spike strength $\\beta$" : "Intensidad de la espiga $\\beta$"} value={beta} min={0} max={BETA_MAX} step={0.02} onChange={(v) => { setSweeping(false); setBeta(v); }} format={(v) => fix(v, 2)} color={red} />
          <Slider label={en ? "Ratio $\\gamma = d/n$" : "Cociente $\\gamma = d/n$"} value={g} min={0.1} max={1} step={0.05} onChange={(v) => { setSweeping(false); setG(v); }} format={(v) => fix(v, 2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => { setHist([]); setSweeping(true); }} disabled={sweeping}>{en ? "Sweep β" : "\n              Barrer β\n            "}</Button>
            <Button onClick={() => { setSweeping(false); setSeed((s) => s + 1); }}>{en ? "New sample" : "Otra muestra"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Dimension and BBP threshold $\\sqrt\\gamma$" : "Dimensión y umbral BBP $\\sqrt\\gamma$"} value={`d = ${d};  ${fix(th, 3)}`} />
          <Readout label={en ? "Largest eigenvalue $\\hat\\lambda_1$; prediction" : "Mayor autovalor $\\hat\\lambda_1$; predicción"} value={shown ? `${fix(shown.lam, 3)};  ${fix(pred.lam, 3)}` : '…'} emphasis color={red} />
          <Readout label={en ? "Bulk edge $(1 + \\sqrt\\gamma)^2$" : "Borde del bulk $(1 + \\sqrt\\gamma)^2$"} value={fix(lp, 3)} />
          <Readout label={en ? "$(\\hat\\lambda_1 - \\mu_{TW})/\\sigma_{TW}$ (above 2 is rare without signal)" : "$(\\hat\\lambda_1 - \\mu_{TW})/\\sigma_{TW}$ (más de 2 es raro sin señal)"} value={shown ? fix(zTW, 1) : '…'} />
          <Readout label={en ? "Overlap $\\langle\\hat{\\vb{v}}_1, \\vb{e}_1\\rangle^2$; prediction" : "Solapamiento $\\langle\\hat{\\vb{v}}_1, \\vb{e}_1\\rangle^2$; predicción"} value={shown ? `${fix(shown.ov, 3)};  ${fix(pred.overlap, 3)}` : '…'} emphasis color="var(--viz-1)" />
          <Callout tone={pred.above ? 'good' : 'warn'}>
            <RichText
              text={
                pred.above
                  ? en ? `$\\beta = ${fix(beta, 2)} > \\sqrt\\gamma$: the spike leaves the bulk and PCA sees the signal, though with overlap ${fix(pred.overlap, 2)}, not 1.` : `$\\beta = ${fix(beta, 2)} > \\sqrt\\gamma$: la espiga sale del bulk y PCA ve la señal, aunque con solapamiento ${fix(pred.overlap, 2)}, no 1.`
                  : en ? `$\\beta = ${fix(beta, 2)} \\le \\sqrt\\gamma$: in the limit, the largest eigenvalue remains at the edge and the leading eigenvector is orthogonal to the signal. PCA cannot see it.` : `$\\beta = ${fix(beta, 2)} \\le \\sqrt\\gamma$: en el límite, el mayor autovalor se queda en el borde y el autovector superior es ortogonal a la señal. PCA no la ve.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.25)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Eigenvalues of $\\hat{\\mat{\\Sigma}}$ with $\\mat{\\Sigma} = \\mat{I} + \\beta\\,\\vb{e}_1\\vb{e}_1\\T$" : "Autovalores de $\\hat{\\mat{\\Sigma}}$ con $\\mat{\\Sigma} = \\mat{I} + \\beta\\,\\vb{e}_1\\vb{e}_1\\T$"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, X_MAX, 6)} yTicks={linearTicks(0, yMax, 3)} xLabel={en ? "eigenvalue" : "autovalor"} ariaLabel={en ? "Eigenvalue histogram with the largest highlighted" : "Histograma de autovalores con el mayor destacado"}>
              {h &&
                h.dens.map((dv, k) => {
                  const x0 = sxA(k * h.w);
                  const x1 = sxA((k + 1) * h.w);
                  const top = Math.max(mA.t - 2, syA(dv));
                  return dv > 0 ? <rect key={k} x={x0 + 0.4} y={top} width={Math.max(0.5, x1 - x0 - 0.8)} height={Math.max(0, syA(0) - top)} fill="var(--viz-1)" opacity={0.55} /> : null;
                })}
              <path d={linePath(curve.xs, curve.ys, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} />
              <line x1={sxA(lp)} x2={sxA(lp)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 4" />
              {/* predicción del mayor autovalor */}
              <line x1={sxA(Math.min(pred.lam, X_MAX))} x2={sxA(Math.min(pred.lam, X_MAX))} y1={syA(0.55)} y2={hA - mA.b} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="2 3" />
              <circle cx={sxA(Math.min(pred.lam, X_MAX))} cy={syA(0.55)} r={4.5} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1.6} />
              {/* mayor autovalor simulado */}
              {shown && (
                <g>
                  <line x1={sxA(Math.min(shown.lam, X_MAX))} x2={sxA(Math.min(shown.lam, X_MAX))} y1={syA(0.8)} y2={hA - mA.b} stroke={red} strokeWidth={2.4} />
                  <circle cx={sxA(Math.min(shown.lam, X_MAX))} cy={syA(0.8)} r={5.5} fill={red} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  <SvgText x={lamLabelRight ? sxA(Math.min(shown.lam, X_MAX)) - 8 : lamLabelX} y={syA(0.8) - 9} anchor={lamLabelRight ? 'end' : 'start'} color={red}>
                    {`λ̂₁ = ${fix(shown.lam, 2)}`}
                  </SvgText>
                </g>
              )}
              {!shown && (
                <SvgText x={(mA.l + wA - mA.r) / 2} y={hA / 2} anchor="middle" color="var(--ink-3)">{en ? "calculating…" : "\n                  calculando…\n                "}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "eigenvalues of $\\hat{\\mat{\\Sigma}}$" : 'autovalores de $\\hat{\\mat{\\Sigma}}$'), color: 'var(--viz-1)', kind: 'area' },
                { label: (en ? "Marchenko–Pastur and its edge" : 'Marchenko-Pastur y su borde'), color: 'var(--ink-2)', kind: 'line' },
                { label: (en ? "largest eigenvalue" : 'mayor autovalor'), color: red, kind: 'dot' },
                { label: (en ? "BBP prediction" : 'predicción BBP'), color: 'var(--ink-2)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Overlap $\\langle\\hat{\\vb{v}}_1, \\vb{e}_1\\rangle^2$ versus $\\beta$" : "Solapamiento $\\langle\\hat{\\vb{v}}_1, \\vb{e}_1\\rangle^2$ frente a $\\beta$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, BETA_MAX, 6)} yTicks={linearTicks(0, 1, 4)} xLabel={en ? "spike strength β" : "intensidad de la espiga β"} ariaLabel={en ? "Leading eigenvector overlap with signal versus strength" : "Solapamiento del primer autovector con la señal frente a la intensidad"}>
              <rect x={sxB(0)} y={mB.t} width={Math.max(0, sxB(th) - sxB(0))} height={hB - mB.b - mB.t} fill="var(--ink-3)" opacity={0.1} />
              <line x1={sxB(th)} x2={sxB(th)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
              <SvgText x={sxB(th) + 5} y={mB.t + 12} color="var(--ink-2)">
                √γ
              </SvgText>
              <SvgText x={(sxB(0) + sxB(th)) / 2} y={syB(0.5)} anchor="middle" color="var(--ink-3)" size={10.5}>
                invisible
              </SvgText>
              <path d={linePath(BXS, ovCurve, sxB, syB)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              {hist.map((p, i) => (
                <circle key={i} cx={sxB(p.beta)} cy={syB(p.ov)} r={3} fill="var(--viz-1)" opacity={0.8} />
              ))}
              {shown && <circle cx={sxB(beta)} cy={syB(shown.ov)} r={6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.8} />}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "simulation (each visited β)" : 'simulación (cada β visitado)'), color: 'var(--viz-1)', kind: 'dot' },
                { label: (en ? "limit $(1 - \\gamma/\\beta^2)/(1 + \\gamma/\\beta)$" : 'límite $(1 - \\gamma/\\beta^2)/(1 + \\gamma/\\beta)$'), color: 'var(--ink-2)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
