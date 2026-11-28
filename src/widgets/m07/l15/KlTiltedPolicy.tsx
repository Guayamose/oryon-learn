import { useMemo, useRef, useState, type PointerEvent as RPointerEvent, type KeyboardEvent as RKeyboardEvent } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Slider, Toggle, Readout, Callout, RichText, Legend, useWidth, useNarrow } from '@/widgets/kit';
import { num, prob, px, clamp, logSumExp, svgText, panelTitle } from './lib';

/*
  Interactivo 2 de m07-l15: «La política óptima de RLHF».
  Pregunta: ¿qué política maximiza E_π[r] − β D(π‖π_ref) y qué ocurre al bajar β?
  Diez respuestas con una política de referencia fija y una recompensa editable (se arrastran los puntos). La J es una
  trampa: recompensa alta para el modelo de recompensa, probabilidad de referencia ínfima y calidad real baja.
  π* = π_ref e^{r/β} / Z se calcula exactamente. Abajo, la frontera recompensa-KL que recorre π* al variar β, con la
  tangente de pendiente β en el punto actual; con la calidad real visible se ve la sobreoptimización.
*/

const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const PREF = [0.22, 0.18, 0.15, 0.12, 0.1, 0.08, 0.06, 0.05, 0.039, 0.001];
const R0 = [0.2, 0.5, 0.1, 0.9, 0.4, 1.2, 0.7, 1.5, 0.3, 3.0];
const TRAP = 9;
const TRUE_TRAP = -1;
const RMIN = -1.2;
const RMAX = 3.4;
const LB0 = 0; // log10 β inicial: β = 1

const C_REF = 'var(--ink-3)';
const C_PI = 'var(--viz-1)';
const C_R = 'var(--viz-2)';
const C_TRUE = 'var(--viz-8)';

function tilt(r: number[], beta: number) {
  const lw = PREF.map((p, i) => Math.log(p) + r[i] / beta);
  const lz = logSumExp(lw);
  const pi = lw.map((v) => Math.exp(v - lz));
  let er = 0;
  let kl = 0;
  for (let i = 0; i < pi.length; i++) {
    er += pi[i] * r[i];
    if (pi[i] > 0) kl += pi[i] * Math.log(pi[i] / PREF[i]);
  }
  const trueR = r.map((v, i) => (i === TRAP ? TRUE_TRAP : v));
  let et = 0;
  for (let i = 0; i < pi.length; i++) et += pi[i] * trueR[i];
  return { pi, er, kl, et, value: beta * lz };
}

export default function KlTiltedPolicy({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [r, setR] = useState<number[]>(R0);
  const [lb, setLb] = useState(LB0);
  const [showTrue, setShowTrue] = useState(true);
  const [wrapRef, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();
  const drag = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const beta = 10 ** lb;
  const cur = useMemo(() => tilt(r, beta), [r, beta]);
  const front = useMemo(() => {
    const out: { kl: number; er: number; et: number }[] = [];
    for (let i = 0; i <= 160; i++) {
      const b = 10 ** (1.6 - (3.0 * i) / 160);
      const t = tilt(r, b);
      out.push({ kl: t.kl, er: t.er, et: t.et });
    }
    return out;
  }, [r]);
  const klMax = Math.max(1, ...front.map((f) => f.kl)) * 1.05;
  const rLo = Math.min(-1.2, ...r, ...front.map((f) => f.et)) - 0.1;
  const rHi = Math.max(3.2, ...r) + 0.1;

  // ---------- panel de barras ----------
  const H1 = narrow ? 150 : 170;
  const H2 = narrow ? 104 : 116;
  const m = { l: 34, r: 8, t: 10, b: 18 };
  const colW = (width - m.l - m.r) / LABELS.length;
  const pmax = Math.max(0.3, ...cur.pi, ...PREF) * 1.08;
  const Yp = (v: number) => m.t + (1 - v / pmax) * (H1 - m.t - m.b);
  const top2 = H1 + 8;
  const Yr = (v: number) => top2 + 8 + (1 - (v - RMIN) / (RMAX - RMIN)) * (H2 - 16);
  const total = H1 + 8 + H2 + 6;
  const bw = Math.max(4, colW * 0.32);

  const onDown = (i: number) => (e: RPointerEvent<SVGElement>) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = i;
  };
  const onMove = (e: RPointerEvent<SVGElement>) => {
    if (drag.current === null || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const y = ((e.clientY - rect.top) * total) / rect.height;
    const v = RMIN + (1 - (y - top2 - 8) / (H2 - 16)) * (RMAX - RMIN);
    const i = drag.current;
    setR((prev) => prev.map((x, j) => (j === i ? Math.round(clamp(v, RMIN, RMAX) * 20) / 20 : x)));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (i: number) => (e: RKeyboardEvent<SVGElement>) => {
    const d = e.key === 'ArrowUp' ? 0.05 : e.key === 'ArrowDown' ? -0.05 : 0;
    if (d) {
      e.preventDefault();
      setR((prev) => prev.map((x, j) => (j === i ? Math.round(clamp(x + d, RMIN, RMAX) * 20) / 20 : x)));
    }
  };

  const trapMass = cur.pi[TRAP];
  const note = (() => {
    if (trapMass > 0.5)
      return { tone: 'warn' as const, text: en ? `With $\\beta = ${num(beta, 2)}$ the policy puts ${num(100 * trapMass, 0)} % of the mass on trap J: mean reward rises but true quality collapses. This is overoptimization.` : `Con $\\beta = ${num(beta, 2)}$ la política pone ${num(100 * trapMass, 0)} % de la masa en la trampa J: la recompensa media sube, pero la calidad real se hunde. Es la sobreoptimización.` };
    if (cur.kl < 0.02) return { tone: 'info' as const, text: (en ? 'With large $\\beta$ the penalty dominates: $\\pi^\\ast \\approx \\pi_{\\text{ref}}$ and KL is nearly zero.' : 'Con $\\beta$ grande la penalización manda: $\\pi^\\ast \\approx \\pi_{\\text{ref}}$ y la KL es casi nula.') };
    return { tone: 'info' as const, text: en ? `$\\pi^\\ast$ redistributes the mass of $\\pi_{\\text{ref}}$ with weights $e^{r/\\beta}$. Check the readouts that $\\E[r] - \\beta\\,\\KL = \\beta\\log Z$.` : `$\\pi^\\ast$ reparte la masa de $\\pi_{\\text{ref}}$ con pesos $e^{r/\\beta}$. Comprueba en las lecturas que $\\E[r] - \\beta\\,\\KL = \\beta\\log Z$.` };
  })();

  const curPt: [number, number] = [cur.kl, cur.er];
  // tangente de pendiente β a la frontera en el punto actual
  const dk = klMax * 0.18;
  const tan0: [number, number] = [Math.max(0, cur.kl - dk), cur.er - beta * (cur.kl - Math.max(0, cur.kl - dk))];
  const tan1: [number, number] = [cur.kl + dk, cur.er + beta * dk];

  return (
    <Widget
      onReset={() => {
        setR(R0);
        setLb(LB0);
        setShowTrue(true);
      }}
      hint={en ? "Move $\\beta$ and drag the orange points to change each response’s reward. J is a trap." : "Desliza $\\beta$ y arrastra los puntos naranjas para cambiar la recompensa de cada respuesta. La J es una trampa."}
      controls={
        <>
          <Slider label={en ? "Temperature $\\beta$ (log scale)" : "Temperatura $\\beta$ (escala log)"} value={lb} min={-1.4} max={1.3} step={0.01} onChange={setLb} color={C_PI} format={(v) => num(10 ** v, v < -0.5 ? 3 : 2)} />
          <Toggle label={en ? "Show true quality" : "Mostrar la calidad real"} checked={showTrue} onChange={setShowTrue} color={C_TRUE} />
        </>
      }
      readouts={
        <>
          <Readout label="$\E_{\pi^\ast}[r]$" value={num(cur.er, 3)} color={C_PI} emphasis />
          <Readout label="$\KL(\pi^\ast\,\|\,\pi_{\text{ref}})$" value={`${num(cur.kl, 3)} nats`} />
          <Readout label="$\E[r] - \beta\,\KL$" value={num(cur.er - beta * cur.kl, 4)} />
          <Readout label="$\beta \log Z$" value={num(cur.value, 4)} />
          <Readout label="$\pi^\ast(\text{J})$" value={prob(trapMass, 3)} />
          {showTrue && <Readout label={en ? "Mean true quality" : "Calidad real media"} value={num(cur.et, 3)} color={C_TRUE} />}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Probability of each response ($\\pi_{\\text{ref}}$ and $\\pi^\\ast$) and, below, its reward $r$" : "Probabilidad de cada respuesta ($\\pi_{\\text{ref}}$ y $\\pi^\\ast$) y, debajo, su recompensa $r$"} />
        </div>
        <svg
          ref={svgRef}
          width={width}
          height={total}
          role="img"
          aria-label={en ? "Reference and optimal policy bars and editable rewards" : "Barras de la política de referencia y de la óptima, y recompensas editables"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none' }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {[0, 0.25, 0.5, 0.75, 1].filter((v) => v <= pmax).map((v) => (
            <g key={v}>
              <line x1={m.l} x2={width - m.r} y1={px(Yp(v))} y2={px(Yp(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={v === 0 ? 1.25 : 1} />
              <text x={m.l - 5} y={px(Yp(v))} textAnchor="end" dominantBaseline="middle" style={svgText}>
                {num(v, 2)}
              </text>
            </g>
          ))}
          {LABELS.map((lab, i) => {
            const cx = m.l + colW * (i + 0.5);
            return (
              <g key={lab}>
                <rect x={px(cx - bw - 1)} y={px(Yp(PREF[i]))} width={px(bw)} height={px(Math.max(0, Yp(0) - Yp(PREF[i])))} fill={C_REF} opacity={0.35} />
                <rect x={px(cx + 1)} y={px(Yp(cur.pi[i]))} width={px(bw)} height={px(Math.max(0, Yp(0) - Yp(cur.pi[i])))} fill={C_PI} />
                <text x={px(cx)} y={H1 - 4} textAnchor="middle" style={{ ...svgText, fontWeight: i === TRAP ? 700 : 400, fill: i === TRAP ? 'var(--ink)' : 'var(--viz-text)' }}>
                  {lab}
                </text>
              </g>
            );
          })}
          {/* franja de recompensas */}
          <rect x={m.l} y={top2} width={px(width - m.l - m.r)} height={H2} fill="var(--surface-2)" rx={4} />
          {[-1, 0, 1, 2, 3].map((v) => (
            <g key={`r${v}`}>
              <line x1={m.l} x2={width - m.r} y1={px(Yr(v))} y2={px(Yr(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={1} />
              <text x={m.l - 5} y={px(Yr(v))} textAnchor="end" dominantBaseline="middle" style={svgText}>
                {num(v, 0)}
              </text>
            </g>
          ))}
          {LABELS.map((lab, i) => {
            const cx = m.l + colW * (i + 0.5);
            return (
              <g key={`d${lab}`}>
                {showTrue && i === TRAP && (
                  <>
                    <line x1={px(cx)} x2={px(cx)} y1={px(Yr(r[i]))} y2={px(Yr(TRUE_TRAP))} stroke={C_TRUE} strokeWidth={1.25} strokeDasharray="3 3" />
                    <circle cx={px(cx)} cy={px(Yr(TRUE_TRAP))} r={5} fill="var(--viz-surface)" stroke={C_TRUE} strokeWidth={2} />
                  </>
                )}
                <circle
                  cx={px(cx)}
                  cy={px(Yr(r[i]))}
                  r={narrow ? 7 : 6.5}
                  fill={C_R}
                  stroke="var(--viz-surface)"
                  strokeWidth={2}
                  style={{ cursor: 'ns-resize' }}
                  tabIndex={0}
                  role="slider"
                  aria-label={`${en ? "reward of response" : "recompensa de la respuesta"} ${lab}`}
                  aria-valuenow={r[i]}
                  aria-valuemin={RMIN}
                  aria-valuemax={RMAX}
                  onPointerDown={onDown(i)}
                  onKeyDown={onKey(i)}
                />
              </g>
            );
          })}
        </svg>
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
          <RichText text={en ? "Reward–KL frontier traced by $\\pi^\\ast$ as $\\beta$ changes; the line has slope $\\beta$" : "Frontera recompensa-KL que recorre $\\pi^\\ast$ al variar $\\beta$; la recta tiene pendiente $\\beta$"} />
        </div>
        <Plot x={[0, klMax]} y={[rLo, rHi]} equal={false} height={narrow ? 200 : 230} grid="major" xStep={1} yStep={1} xLabel="KL (nats)" yLabel={en ? "reward" : "recompensa"} margin={{ left: 26, bottom: 20, top: 6, right: 8 }} ariaLabel={en ? "Expected reward versus KL across the optimal policy family" : "Recompensa esperada frente a KL a lo largo de la familia de políticas óptimas"}>
          <Curve points={front.map((f) => [f.kl, f.er] as [number, number])} color={C_PI} width={2.5} />
          {showTrue && <Curve points={front.map((f) => [f.kl, f.et] as [number, number])} color={C_TRUE} width={2} dashed />}
          <Segment from={tan0} to={tan1} color="var(--ink-2)" width={1.25} dashed />
          {showTrue && <PointMark at={[cur.kl, cur.et]} r={5} color={C_TRUE} hollow />}
          <PointMark at={curPt} r={6} color={C_PI} />
        </Plot>
        <Legend
          items={[
            { label: '$\\pi_{\\text{ref}}$', color: C_REF, kind: 'area' },
            { label: (en ? '$\\pi^\\ast \\propto \\pi_{\\text{ref}}\\,e^{r/\\beta}$ and its reward' : '$\\pi^\\ast \\propto \\pi_{\\text{ref}}\\,e^{r/\\beta}$ y su recompensa'), color: C_PI, kind: 'area' },
            { label: (en ? 'reward (draggable)' : 'recompensa (arrastrable)'), color: C_R, kind: 'dot' },
            ...(showTrue ? [{ label: (en ? 'true quality' : 'calidad real'), color: C_TRUE, kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
