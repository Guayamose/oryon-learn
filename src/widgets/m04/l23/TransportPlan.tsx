import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent, type KeyboardEvent as RKeyboardEvent } from 'react';
import { Widget, Segmented, Select, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, solveOT, fx, p2, panelTitle, twoCols, cellStyle, mixColor, SvgText, TXT } from './lib';

/*
  Interactivo 1 de m04-l23: planes de transporte.
  Pregunta: ¿qué acoplamiento elige el transporte óptimo y cómo depende del coste?
  El lector edita dos histogramas P (arriba) y Q (abajo) sobre {0, ..., 7} arrastrando las barras. El plan óptimo
  π se dibuja como bandas que llevan la masa de cada barra de P a las de Q (grosor ∝ masa) y como matriz de calor
  con sus marginales. Con costes convexos (|x − y|, |x − y|²) el plan es monótono; con 1{x ≠ y} aparece el
  acoplamiento maximal, que deja quieta la masa min(p, q) y mueve solo el exceso; con el cóncavo √|x − y| también
  compensa dejar la masa compartida en su sitio. El acoplamiento independiente sirve de referencia.
*/

const K = 8;
const XS = Array.from({ length: K }, (_, i) => i);
const PMAX = 0.45; // masa que corresponde a la altura completa de una barra

type CostKey = 'abs' | 'sq' | 'sqrt' | 'zero';
type PresetKey = 'shift' | 'split' | 'close';
type CouplingKey = 'opt' | 'indep';

const COSTS: Record<CostKey, { label: string; f: (d: number) => number; tie: (d: number) => number }> = {
  abs: { label: '|x − y|', f: (d) => d, tie: (d) => d * d },
  sq: { label: '|x − y|²', f: (d) => d * d, tie: () => 0 },
  sqrt: { label: '√|x − y|', f: (d) => Math.sqrt(d), tie: (d) => d * d },
  zero: { label: '1{x ≠ y}', f: (d) => (d > 0 ? 1 : 0), tie: (d) => d },
};

const norm = (a: number[]) => {
  const s = a.reduce((x, y) => x + y, 0);
  return a.map((x) => x / s);
};

const PRESETS: Record<PresetKey, { label: string; p: number[]; q: number[] }> = {
  shift: { label: 'Uniformes desplazadas', p: norm([1, 1, 1, 1, 1, 1, 1, 0]), q: norm([0, 1, 1, 1, 1, 1, 1, 1]) },
  split: { label: 'Una moda contra dos', p: norm([0, 0.3, 1.6, 3, 2.2, 0.8, 0.1, 0]), q: norm([1.2, 2.8, 1, 0, 0, 0.6, 2.4, 1.6]) },
  close: { label: 'Casi iguales', p: norm([0.4, 1.2, 2.2, 2.6, 1.8, 1, 0.5, 0.3]), q: norm([0.3, 0.9, 1.7, 2.4, 2.3, 1.4, 0.7, 0.3]) },
};

/** Cambia la masa i a v y reescala las demás para que todo sume 1. */
function setMass(a: number[], i: number, v: number): number[] {
  const vv = Math.max(0, Math.min(PMAX, v));
  const rest = 1 - a[i];
  const out = a.slice();
  out[i] = vv;
  if (rest < 1e-9) {
    for (let j = 0; j < a.length; j++) if (j !== i) out[j] = (1 - vv) / (a.length - 1);
  } else for (let j = 0; j < a.length; j++) if (j !== i) out[j] = (a[j] * (1 - vv)) / rest;
  return out;
}

const C_P = 'var(--viz-1)';
const C_Q = 'var(--viz-2)';
const C_MOVE = 'var(--viz-5)';
const C_STAY = 'var(--ink-3)';

export default function TransportPlan({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [preset, setPreset] = useState<PresetKey>('shift');
  const [p, setP] = useState<number[]>(PRESETS.shift.p);
  const [q, setQ] = useState<number[]>(PRESETS.shift.q);
  const [cost, setCost] = useState<CostKey>('sq');
  const [coupling, setCoupling] = useState<CouplingKey>('opt');
  const narrow = useNarrow();
  const [refL, wL] = useWidth<HTMLDivElement>(420);
  const [refR, wR] = useWidth<HTMLDivElement>(320);
  const drag = useRef<{ which: 'p' | 'q'; i: number } | null>(null);

  const reset = (k: PresetKey = preset) => {
    setP(PRESETS[k].p);
    setQ(PRESETS[k].q);
    setCost('sq');
    setCoupling('opt');
  };

  const res = useMemo(() => {
    const f = COSTS[cost].f;
    const Ctrue = XS.map((i) => XS.map((j) => f(Math.abs(i - j))));
    const Ctie = XS.map((i) => XS.map((j) => Ctrue[i][j] + 1e-7 * COSTS[cost].tie(Math.abs(i - j))));
    const opt = solveOT(p, q, Ctie).plan;
    const indep = p.map((pi) => q.map((qj) => pi * qj));
    const plan = coupling === 'opt' ? opt : indep;
    let c = 0;
    let cOpt = 0;
    let stay = 0;
    for (let i = 0; i < K; i++)
      for (let j = 0; j < K; j++) {
        c += plan[i][j] * Ctrue[i][j];
        cOpt += opt[i][j] * Ctrue[i][j];
      }
    for (let i = 0; i < K; i++) stay += plan[i][i];
    // W₁ por funciones de distribución (soporte con separación 1), W₂ con el plan monótono, TV
    let F = 0;
    let G = 0;
    let w1 = 0;
    for (let i = 0; i < K - 1; i++) {
      F += p[i];
      G += q[i];
      w1 += Math.abs(F - G);
    }
    const sqC = XS.map((i) => XS.map((j) => (i - j) ** 2));
    const w2 = Math.sqrt(Math.max(0, solveOT(p, q, sqC).cost));
    let tv = 0;
    for (let i = 0; i < K; i++) tv += Math.abs(p[i] - q[i]) / 2;
    // coste del acoplamiento maximal (exceso llevado al punto más cercano) con el coste elegido
    const zeroC = XS.map((i) => XS.map((j) => (i !== j ? 1 : 0) + 1e-7 * Math.abs(i - j)));
    const maxPlan = solveOT(p, q, zeroC).plan;
    let cMax = 0;
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) cMax += maxPlan[i][j] * Ctrue[i][j];
    let mono = true;
    for (let i = 0; i < K && mono; i++)
      for (let j = 0; j < K && mono; j++)
        if (opt[i][j] > 1e-6)
          for (let k = i + 1; k < K && mono; k++)
            for (let l = 0; l < j; l++)
              if (opt[k][l] > 1e-6) {
                mono = false;
                break;
              }
    let indepCost = 0;
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) indepCost += indep[i][j] * Ctrue[i][j];
    return { plan, c, cOpt, stay, w1, w2, tv, cMax, mono, indepCost };
  }, [p, q, cost, coupling]);

  /* ---------- panel de flujos ---------- */
  const H = narrow ? 290 : 330;
  const mL = 30;
  const mR = 8;
  const colW = (wL - mL - mR) / K;
  const bw = Math.min(colW * 0.62, 44);
  const cx = (i: number) => mL + (i + 0.5) * colW;
  const barH = narrow ? 70 : 84;
  const yPb = 16 + barH; // base de las barras de P
  const yQb = H - 22 - barH; // base de las barras de Q
  const kW = bw / 0.36; // anchura de banda por unidad de masa
  const scaleW = Math.min(kW, bw / Math.max(...p, ...q, 1e-9));

  const ribbons = useMemo(() => {
    const out: { d: string; stay: boolean; m: number }[] = [];
    const offP = XS.map((i) => cx(i) - (p[i] * scaleW) / 2);
    const offQ = XS.map((j) => cx(j) - (q[j] * scaleW) / 2);
    const plan = res.plan;
    const ym = (yPb + yQb) / 2;
    // orden de apilado: en el origen por destino creciente, en el destino por origen creciente
    for (let i = 0; i < K; i++)
      for (let j = 0; j < K; j++) {
        const m = plan[i][j];
        const wdt = m * scaleW;
        if (m < 2e-4) {
          offP[i] += wdt;
          continue;
        }
        let qo = offQ[j];
        for (let ii = 0; ii < i; ii++) qo += plan[ii][j] * scaleW;
        const a0 = p2(offP[i]);
        const a1 = p2(offP[i] + wdt);
        const b0 = p2(qo);
        const b1 = p2(qo + wdt);
        offP[i] += wdt;
        const y0 = yPb + 2;
        const y1 = yQb - 2;
        out.push({ d: `M${a0},${y0}C${a0},${p2(ym)} ${b0},${p2(ym)} ${b0},${y1}L${b1},${y1}C${b1},${p2(ym)} ${a1},${p2(ym)} ${a1},${y0}Z`, stay: i === j, m });
      }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res.plan, p, q, wL, H]);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const locate = (e: RPointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const applyDrag = (which: 'p' | 'q', i: number, y: number) => {
    if (which === 'p') setP((a) => setMass(a, i, ((yPb - y) / barH) * PMAX));
    else setQ((a) => setMass(a, i, ((y - yQb) / barH) * PMAX));
  };
  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    const { x, y } = locate(e);
    const i = Math.floor((x - mL) / colW);
    if (i < 0 || i >= K) return;
    let which: 'p' | 'q' | null = null;
    if (y <= yPb + 8) which = 'p';
    else if (y >= yQb - 8) which = 'q';
    if (!which) return;
    drag.current = { which, i };
    (e.target as Element).setPointerCapture?.(e.pointerId);
    applyDrag(which, i, y);
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    const { y } = locate(e);
    applyDrag(drag.current.which, drag.current.i, y);
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (which: 'p' | 'q', i: number) => (e: RKeyboardEvent) => {
    const d = e.key === 'ArrowUp' ? 0.02 : e.key === 'ArrowDown' ? -0.02 : 0;
    if (!d) return;
    e.preventDefault();
    if (which === 'p') setP((a) => setMass(a, i, a[i] + d));
    else setQ((a) => setMass(a, i, a[i] + d));
  };

  /* ---------- matriz de calor ---------- */
  const lab = 18; // espacio para rótulos
  const marg = narrow ? 34 : 40; // espacio para las marginales
  const cs = Math.max(16, Math.min(34, (Math.min(wR, narrow ? 340 : 400) - lab - marg - 8) / K));
  const gx0 = lab + marg;
  const gy0 = lab + marg;
  const HM = gy0 + cs * K + 22;
  const WM = gx0 + cs * K + 6;
  const pmax = Math.max(...res.plan.flat(), 1e-9);
  const mmax = Math.max(...p, ...q, 1e-9);

  const status = (() => {
    if (coupling === 'indep')
      return { tone: 'warn' as const, text: en ? `The independent coupling $\\pi = P \\otimes Q$ always exists but moves almost all mass: cost ${fx(res.c, 3)} versus the optimal ${fx(res.cOpt, 3)}.` : `El acoplamiento independiente $\\pi = P \\otimes Q$ siempre existe, pero mueve casi toda la masa: coste ${fx(res.c, 3)} frente a ${fx(res.cOpt, 3)} del óptimo.` };
    if (cost === 'zero')
      return { tone: 'good' as const, text: en ? `Maximal coupling: at each point mass $\\min(p, q)$ stays and only the excess moves. $\\Pr(X \\neq Y) = ${fx(1 - res.stay, 3)} = \\mathrm{TV}$. Jump length does not matter.` : `Acoplamiento maximal: en cada punto se queda quieta la masa $\\min(p, q)$ y solo se mueve el exceso. $\\Pr(X \\neq Y) = ${fx(1 - res.stay, 3)} = \\mathrm{TV}$. La longitud de los saltos no cuenta.` };
    if (cost === 'sqrt')
      return { tone: 'info' as const, text: res.mono ? (en ? "Concave cost: here the optimal plan remains monotone." : 'Coste cóncavo: aquí el plan óptimo sigue siendo monótono.') : (en ? "Concave cost: it pays to leave shared mass in place and make a few long jumps. The optimal plan is no longer monotone (there are crossings)." : 'Coste cóncavo: compensa dejar quieta la masa compartida y dar pocos saltos largos. El plan óptimo ya no es monótono (hay cruces).') };
    if (cost === 'abs' && Math.abs(res.cMax - res.cOpt) < 1e-6)
      return { tone: 'info' as const, text: en ? `With $|x - y|$ the monotone plan is optimal but not unique: maximal coupling also costs ${fx(res.cOpt, 3)}.` : `Con $|x - y|$ el plan monótono es óptimo, pero no el único: el acoplamiento maximal también cuesta ${fx(res.cOpt, 3)}.` };
    return { tone: 'info' as const, text: (en ? "Convex cost: the optimal plan is monotone. Mass is matched in order, without crossings, like quantiles." : 'Coste convexo: el plan óptimo es monótono. La masa se empareja por orden, sin cruces, como los cuantiles.') };
  })();

  return (
    <Widget locale={localeOverride}
      onReset={() => reset()}
      hint={en ? "Drag the bars of $P$ (top) and $Q$ (bottom) to change masses; change the cost and compare plans." : "Arrastra las barras de $P$ (arriba) y de $Q$ (abajo) para cambiar las masas; cambia el coste y compara los planes."}
      controls={
        <>
          <Select
            label={en ? "Histograms" : "Histogramas"}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ shift: "Shifted uniforms", split: "One mode versus two", close: "Nearly equal" } as Record<PresetKey, string>)[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setPreset(k);
              setP(PRESETS[k].p);
              setQ(PRESETS[k].q);
            }}
          />
          <Segmented label={en ? "Cost $c(x, y)$" : "Coste $c(x, y)$"} value={cost} options={(Object.keys(COSTS) as CostKey[]).map((k) => ({ value: k, label: COSTS[k].label }))} onChange={setCost} />
          <Segmented
            label={en ? "Coupling" : "Acoplamiento"}
            value={coupling}
            options={[
              { value: 'opt', label: (en ? "optimal" : 'óptimo') },
              { value: 'indep', label: (en ? "independent" : 'independiente') },
            ]}
            onChange={setCoupling}
          />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? "Plan cost" : "Coste"} $\\E[c(X, Y)]$${en ? "" : " del plan"}`} value={fx(res.c, 3)} emphasis />
          <Readout label="$W_1(P, Q)$" value={fx(res.w1, 3)} color={C_MOVE} />
          <Readout label="$W_2(P, Q)$" value={fx(res.w2, 3)} />
          <Readout label="$\mathrm{TV}(P, Q)$" value={fx(res.tv, 3)} />
          <Readout label={en ? "Stationary mass $\\sum_x \\pi(x, x)$" : "Masa quieta $\\sum_x \\pi(x, x)$"} value={fx(res.stay, 3)} />
          <Readout label={en ? "$1 - \\mathrm{TV}$ (maximum possible)" : "$1 - \\mathrm{TV}$ (la máxima posible)"} value={fx(1 - res.tv, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.2)}>
        <div style={cellStyle} ref={refL}>
          <div style={panelTitle}>
            <RichText text={en ? "Mass from $P$ travels to $Q$: band thickness $\\propto \\pi(x, y)$" : "La masa de $P$ viaja hacia $Q$: grosor de cada banda $\\propto \\pi(x, y)$"} />
          </div>
          <svg
            ref={svgRef}
            width={wL}
            height={H}
            viewBox={`0 0 ${wL} ${H}`}
            role="img"
            aria-label={en ? "Histograms of P and Q with bands representing the transport plan" : "Histogramas de P y Q con bandas que representan el plan de transporte"}
            style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'ns-resize', userSelect: 'none' }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {ribbons.map((r, k) => (
              <path key={k} d={r.d} fill={r.stay ? C_STAY : C_MOVE} opacity={r.stay ? 0.32 : 0.5} />
            ))}
            {XS.map((i) => {
              const hp = p2((Math.min(p[i], PMAX) / PMAX) * barH);
              const hq = p2((Math.min(q[i], PMAX) / PMAX) * barH);
              return (
                <g key={i}>
                  <rect x={p2(cx(i) - bw / 2)} y={p2(yPb - barH)} width={p2(bw)} height={barH} fill="var(--viz-grid)" opacity={0.35} />
                  <rect x={p2(cx(i) - bw / 2)} y={p2(yQb)} width={p2(bw)} height={barH} fill="var(--viz-grid)" opacity={0.35} />
                  <rect
                    x={p2(cx(i) - bw / 2)}
                    y={p2(yPb - hp)}
                    width={p2(bw)}
                    height={hp}
                    fill={C_P}
                    rx={2}
                    tabIndex={0}
                    role="slider"
                    aria-label={`${en ? "mass of P at x" : "masa de P en x"} = ${i}`}
                    aria-valuenow={Number(p[i].toFixed(3))}
                    aria-valuemin={0}
                    aria-valuemax={PMAX}
                    onKeyDown={onKey('p', i)}
                  />
                  <rect
                    x={p2(cx(i) - bw / 2)}
                    y={p2(yQb)}
                    width={p2(bw)}
                    height={hq}
                    fill={C_Q}
                    rx={2}
                    tabIndex={0}
                    role="slider"
                    aria-label={`${en ? "mass of Q at y" : "masa de Q en y"} = ${i}`}
                    aria-valuenow={Number(q[i].toFixed(3))}
                    aria-valuemin={0}
                    aria-valuemax={PMAX}
                    onKeyDown={onKey('q', i)}
                  />
                  {!narrow && p[i] > 0.004 && <SvgText x={cx(i)} y={yPb - hp - 4} anchor="middle" size={10} weight={500} color="var(--ink-2)">{p[i].toFixed(2).replace(/^0/, '')}</SvgText>}
                  {!narrow && q[i] > 0.004 && <SvgText x={cx(i)} y={yQb + hq + 11} anchor="middle" size={10} weight={500} color="var(--ink-2)">{q[i].toFixed(2).replace(/^0/, '')}</SvgText>}
                  <text x={p2(cx(i))} y={H - 4} textAnchor="middle" style={TXT}>
                    {i}
                  </text>
                </g>
              );
            })}
            <SvgText x={4} y={yPb - barH / 2 + 4} color={C_P} size={13} weight={700}>
              P
            </SvgText>
            <SvgText x={4} y={yQb + barH / 2 + 4} color={C_Q} size={13} weight={700}>
              Q
            </SvgText>
          </svg>
        </div>
        <div style={cellStyle} ref={refR}>
          <div style={panelTitle}>
            <RichText text={en ? "Plan $\\pi$: rows $x$ (from $P$), columns $y$ (from $Q$)" : "El plan $\\pi$: filas $x$ (de $P$), columnas $y$ (de $Q$)"} />
          </div>
          <svg width={WM} height={HM} viewBox={`0 0 ${WM} ${HM}`} role="img" aria-label={en ? "Transport-plan matrix with its marginals" : "Matriz del plan de transporte con sus marginales"} style={{ display: 'block', maxWidth: '100%' }}>
            {/* marginales: P a la izquierda (horizontales), Q arriba (verticales) */}
            {XS.map((i) => {
              const L = p2((p[i] / mmax) * (marg - 6));
              return <rect key={`mp${i}`} x={p2(gx0 - 4 - L)} y={p2(gy0 + i * cs + cs * 0.18)} width={L} height={p2(cs * 0.64)} fill={C_P} rx={1.5} />;
            })}
            {XS.map((j) => {
              const L = p2((q[j] / mmax) * (marg - 6));
              return <rect key={`mq${j}`} x={p2(gx0 + j * cs + cs * 0.18)} y={p2(gy0 - 4 - L)} width={p2(cs * 0.64)} height={L} fill={C_Q} rx={1.5} />;
            })}
            {XS.map((i) => (
              <text key={`rl${i}`} x={8} y={p2(gy0 + (i + 0.5) * cs + 4)} textAnchor="middle" style={TXT}>
                {i}
              </text>
            ))}
            {XS.map((j) => (
              <text key={`cl${j}`} x={p2(gx0 + (j + 0.5) * cs)} y={11} textAnchor="middle" style={TXT}>
                {j}
              </text>
            ))}
            {XS.map((i) =>
              XS.map((j) => {
                const v = res.plan[i][j];
                const t = v > 1e-6 ? 0.12 + 0.88 * Math.sqrt(v / pmax) : 0;
                return (
                  <g key={`c${i}-${j}`}>
                    <rect x={p2(gx0 + j * cs)} y={p2(gy0 + i * cs)} width={p2(cs - 1)} height={p2(cs - 1)} fill={v > 1e-6 ? mixColor(i === j ? 'var(--ink-2)' : C_MOVE, t) : 'var(--viz-surface)'} stroke="var(--viz-grid)" strokeWidth={0.75} />
                    {cs >= 28 && v >= 0.01 && (
                      <text x={p2(gx0 + (j + 0.5) * cs)} y={p2(gy0 + (i + 0.5) * cs + 3.5)} textAnchor="middle" style={{ ...TXT, fontSize: 9.5, fill: t > 0.6 ? 'var(--viz-surface)' : 'var(--ink-2)' }}>
                        {v.toFixed(2).replace(/^0/, '')}
                      </text>
                    )}
                  </g>
                );
              }),
            )}
            {/* diagonal: masa que no se mueve */}
            <path d={`M${gx0},${gy0}L${p2(gx0 + K * cs)},${p2(gy0 + K * cs)}`} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
            <text x={p2(gx0 + (K * cs) / 2)} y={p2(gy0 + K * cs + 16)} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              {coupling === 'opt' ? `${en ? "optimal cost" : "coste óptimo"} ${fx(res.c, 3)} · ${en ? "independent" : "independiente"} ${fx(res.indepCost, 3)}` : `${en ? "cost" : "coste"} ${fx(res.c, 3)} · ${en ? "optimal" : "óptimo"} ${fx(res.cOpt, 3)}`}
            </text>
          </svg>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$P$', color: C_P, kind: 'area' },
            { label: '$Q$', color: C_Q, kind: 'area' },
            { label: (en ? "mass that moves ($x \\neq y$)" : 'masa que se mueve ($x \\neq y$)'), color: C_MOVE, kind: 'area' },
            { label: (en ? "mass that stays ($x = y$)" : 'masa que se queda ($x = y$)'), color: C_STAY, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
