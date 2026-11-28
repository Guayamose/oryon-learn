import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Widget, Select, Segmented, Readout, Callout, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { contrib, crossBits, entBits, klBits, num, px, setMass, signed } from './lib';

/*
  Interactivo 1 de m07-l02: «Arrastra q y mira el exceso de sorpresa».
  Pregunta: ¿dónde se paga y dónde se ahorra cuando describes los datos de p con el modelo q?
  Arriba, dos histogramas de 6 barras editables (p azul, q naranja; al mover una barra, el resto se reescala para
  que la suma siga siendo 1). Debajo, la contribución p_i log2(p_i / q_i) de cada categoría, con signo, y su suma.
  El lector descubre que hay contribuciones negativas pero el total nunca lo es, y que bajar una barra de q hacia
  cero donde p tiene masa dispara la divergencia hasta ∞.
*/

const N = 6;
type Dir = 'pq' | 'qp';
type PresetKey = 'base' | 'same' | 'uniform' | 'hole' | 'sharp';

const PRESETS: Record<PresetKey, { label: string; p: number[]; q: number[] }> = {
  base: { label: 'Punto de partida', p: [0.05, 0.15, 0.35, 0.25, 0.15, 0.05], q: [0.2, 0.2, 0.2, 0.15, 0.15, 0.1] },
  same: { label: 'q = p', p: [0.05, 0.15, 0.35, 0.25, 0.15, 0.05], q: [0.05, 0.15, 0.35, 0.25, 0.15, 0.05] },
  uniform: { label: 'q uniforme', p: [0.05, 0.15, 0.35, 0.25, 0.15, 0.05], q: Array(N).fill(1 / N) },
  hole: { label: 'q con un hueco', p: [0.05, 0.15, 0.35, 0.25, 0.15, 0.05], q: [0.25, 0.25, 0.25, 0, 0.15, 0.1] },
  sharp: { label: 'q demasiado segura', p: [0.05, 0.15, 0.35, 0.25, 0.15, 0.05], q: [0.01, 0.04, 0.6, 0.3, 0.04, 0.01] },
};

const C_P = 'var(--viz-1)';
const C_Q = 'var(--viz-2)';
const C_POS = 'var(--viz-8)';
const C_NEG = 'var(--viz-3)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

export default function TwoHistograms({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState<number[]>(PRESETS.base.p);
  const [q, setQ] = useState<number[]>(PRESETS.base.q);
  const [dir, setDir] = useState<Dir>('pq');
  const [preset, setPreset] = useState<PresetKey>('base');
  const [active, setActive] = useState<number>(2);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const svgTop = useRef<SVGSVGElement>(null);
  const drag = useRef<{ s: 'p' | 'q'; i: number } | null>(null);

  const [A, B] = dir === 'pq' ? [p, q] : [q, p];
  const nameA = dir === 'pq' ? 'p' : 'q';
  const nameB = dir === 'pq' ? 'q' : 'p';
  const cs = A.map((a, i) => contrib(a, B[i]));
  const total = klBits(A, B);
  const other = klBits(B, A);
  const posSum = cs.reduce((s, c) => (c > 0 ? s + c : s), 0);
  const negSum = cs.reduce((s, c) => (c < 0 ? s + c : s), 0);
  const hasInf = cs.some((c) => c === Infinity);
  const hasNeg = cs.some((c) => c < -1e-9);

  // ---------- geometría común ----------
  const padL = 36;
  const padR = narrow ? 44 : 58;
  const cw = (w - padL - padR) / N;
  const colX = (i: number) => padL + cw * (i + 0.5);
  const bw = Math.min(cw * 0.4, 30);

  // ---------- panel superior: probabilidades ----------
  const H1 = 168;
  const top1 = 12;
  const base1 = H1 - 24;
  const maxP = Math.max(...p, ...q);
  const yMax1 = maxP <= 0.55 ? 0.6 : 1.0;
  const ticks1 = yMax1 === 0.6 ? [0, 0.2, 0.4, 0.6] : [0, 0.25, 0.5, 0.75, 1];
  const y1 = (v: number) => base1 - (v / yMax1) * (base1 - top1);
  const inv1 = (py: number) => ((base1 - py) / (base1 - top1)) * yMax1;

  const setSeries = (s: 'p' | 'q', i: number, v: number) => {
    const vv = Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
    if (s === 'p') setP((old) => setMass(old, i, vv));
    else setQ((old) => setMass(old, i, vv));
    setPreset((k) => k);
  };
  const fromPointer = (e: PointerEvent<SVGElement>) => {
    const r = svgTop.current!.getBoundingClientRect();
    return inv1(e.clientY - r.top);
  };
  const onDown = (s: 'p' | 'q', i: number) => (e: PointerEvent<SVGRectElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { s, i };
    setActive(i);
    setSeries(s, i, fromPointer(e));
  };
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const d = drag.current;
    if (d) setSeries(d.s, d.i, fromPointer(e));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (s: 'p' | 'q', i: number) => (e: KeyboardEvent<SVGGElement>) => {
    const cur = (s === 'p' ? p : q)[i];
    const st = e.shiftKey ? 0.01 : 0.05;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      setSeries(s, i, cur + st);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setSeries(s, i, cur - st);
    }
  };

  // ---------- panel inferior: contribuciones ----------
  const H2 = 176;
  const top2 = 14;
  const bot2 = H2 - 26;
  const finite = cs.filter((c) => Number.isFinite(c));
  const maxFin = Math.max(0.3, ...finite, Number.isFinite(total) ? total : 0);
  const minFin = Math.min(-0.2, ...finite);
  const yMax2 = Math.min(3, Math.ceil(maxFin * 4 + 0.001) / 4);
  const yMin2 = Math.max(-1.5, Math.floor(minFin * 4 - 0.001) / 4);
  const y2 = (v: number) => top2 + ((yMax2 - Math.min(Math.max(v, yMin2), yMax2)) / (yMax2 - yMin2)) * (bot2 - top2);
  const zero2 = y2(0);
  const ticks2 = (() => {
    const step = yMax2 - yMin2 > 2.2 ? 1 : yMax2 - yMin2 > 1.1 ? 0.5 : 0.25;
    const t: number[] = [];
    for (let v = Math.ceil(yMin2 / step) * step; v <= yMax2 + 1e-9; v += step) t.push(Math.round(v * 100) / 100);
    return t;
  })();
  const sumX = w - padR / 2 - 2;
  const sumW = Math.min(30, padR - 14);

  const reset = (k: PresetKey = 'base') => {
    setP(PRESETS[k].p);
    setQ(PRESETS[k].q);
    setPreset(k);
    setDir('pq');
    setActive(2);
  };

  const status = (() => {
    if (hasInf)
      return {
        tone: 'warn' as const,
        text: en ? `${nameB} assigns probability 0 to a category produced by ${nameA}: the code for ${nameB} has no word for it and $\\KL(${nameA}\\,\\|\\,${nameB}) = \\infty$.` : `${nameB} da probabilidad 0 a una categoría que ${nameA} produce: el código de ${nameB} no tiene palabra para ella y $\\KL(${nameA}\\,\\|\\,${nameB}) = \\infty$.`,
      };
    if (A.every((a, i) => Math.abs(a - B[i]) < 1e-9))
      return { tone: 'good' as const, text: en ? `$${nameB} = ${nameA}$: there is no excess surprise. This is the only case with $\\KL = 0$.` : `$${nameB} = ${nameA}$: no hay exceso de sorpresa. Es el único caso en que $\\KL = 0$.` };
    if (total < 0.005)
      return { tone: 'good' as const, text: en ? `$${nameB}$ and $${nameA}$ almost match: excess surprise is nearly 0, but exactly 0 only if they are equal.` : `$${nameB}$ y $${nameA}$ casi coinciden: el exceso de sorpresa es casi 0, pero no exactamente (solo es 0 si son iguales).` };
    if (hasNeg)
      return {
        tone: 'info' as const,
        text: en ? `Green categories contribute negatively (where $${nameB}$ assigns more mass than $${nameA}$), but the red contributions always outweigh them: the total is nonnegative.` : `Las categorías en verde contribuyen con signo negativo (donde $${nameB}$ da más masa que $${nameA}$), pero lo que se paga en rojo siempre las supera: el total no baja de 0.`,
      };
    return { tone: 'info' as const, text: en ? 'All contributions are positive. Move the q bars until a category becomes negative.' : 'Todas las contribuciones son positivas. Mueve las barras de q hasta que alguna categoría pase a negativa.' };
  })();

  const act = Math.min(active, N - 1);
  const ca = cs[act];

  return (
    <Widget locale={locale}
      onReset={() => reset('base')}
      hint={en ? 'Drag the $p$ (blue) and $q$ (orange) bars: the others rescale to sum to 1. Try lowering a $q$ bar to 0 where $p$ has mass.' : 'Arrastra las barras de $p$ (azul) y de $q$ (naranja): el resto se reescala para sumar 1. Prueba a bajar una barra de $q$ hasta 0 donde $p$ tiene masa.'}
      controls={
        <>
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ base: 'Starting point', same: 'q = p', uniform: 'Uniform q', hole: 'q with a gap', sharp: 'Overconfident q' } as const)[k] : PRESETS[k].label }))}
            onChange={(k) => reset(k)}
          />
          <Segmented
            label={en ? 'Direction' : 'Dirección'}
            value={dir}
            onChange={setDir}
            options={[
              { value: 'pq', label: '$\\KL(p\\,\\|\\,q)$' },
              { value: 'qp', label: '$\\KL(q\\,\\|\\,p)$' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={`$\\KL(${nameA}\\,\\|\\,${nameB})$`} value={`${num(total, 3)} bits`} emphasis />
          <Readout label={`$\\KL(${nameB}\\,\\|\\,${nameA})$`} value={`${num(other, 3)} bits`} />
          <Readout label={en ? 'Sum of positive terms' : 'Suma de positivas'} value={signed(posSum, 3)} color={C_POS} />
          <Readout label={en ? 'Sum of negative terms' : 'Suma de negativas'} value={hasInf && negSum === 0 ? '0.000' : signed(negSum, 3)} color={C_NEG} />
          <Readout label={`$\\Ent(${nameA})$`} value={`${num(entBits(A), 3)} bits`} />
          <Readout label={`$H(${nameA}, ${nameB})$`} value={`${num(crossBits(A, B), 3)} bits`} />
          <Readout label={`${en ? 'Category' : 'Categoría'} ${act + 1} (${nameA} = ${num(A[act], 2)}, ${nameB} = ${num(B[act], 2)})`} value={Number.isFinite(ca) ? signed(ca, 3) : '∞'} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        {/* ---------------- probabilidades ---------------- */}
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>{en ? 'Probabilities of the 6 categories (drag the bars)' : 'Probabilidades de las 6 categorías (arrastra las barras)'}</div>
        <svg ref={svgTop} width={w} height={H1} role="group" aria-label={en ? 'Histograms of p and q' : 'Histogramas de p y q'} style={{ display: 'block', touchAction: 'none', maxWidth: '100%' }}>
          {ticks1.map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR + 6} y1={px(y1(t))} y2={px(y1(t))} stroke="var(--viz-grid)" strokeWidth={t === 0 ? 1.25 : 1} />
              <text x={padL - 6} y={px(y1(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {t.toFixed(t * 100 % 10 === 0 ? 1 : 2)}
              </text>
            </g>
          ))}
          {Array.from({ length: N }, (_, i) => {
            const isAct = i === act;
            return (
              <g key={i}>
                {isAct && <rect x={px(colX(i) - cw / 2 + 2)} y={top1 - 4} width={px(cw - 4)} height={base1 - top1 + 4} rx={6} fill="var(--accent-softer)" />}
                {(['p', 'q'] as const).map((s) => {
                  const v = (s === 'p' ? p : q)[i];
                  const x0 = s === 'p' ? colX(i) - bw - 1 : colX(i) + 1;
                  const color = s === 'p' ? C_P : C_Q;
                  const h = Math.max(0, base1 - y1(v));
                  return (
                    <g
                      key={s}
                      tabIndex={0}
                      role="slider"
                      aria-label={en ? `Probability of ${s} in category ${i + 1}` : `Probabilidad de ${s} en la categoría ${i + 1}`}
                      aria-valuemin={0}
                      aria-valuemax={1}
                      aria-valuenow={Math.round(v * 100) / 100}
                      onKeyDown={onKey(s, i)}
                      onFocus={() => setActive(i)}
                      style={{ outline: 'none', cursor: 'ns-resize' }}
                    >
                      <rect x={px(x0)} y={px(y1(v))} width={bw} height={px(h)} rx={3} fill={color} opacity={0.88} />
                      {v === 0 && <rect x={px(x0)} y={base1 - 3} width={bw} height={3} rx={1.5} fill={color} />}
                      <circle cx={px(x0 + bw / 2)} cy={px(y1(v))} r={4.2} fill="var(--viz-surface)" stroke={color} strokeWidth={2} />
                      {cw >= 52 && (
                        <text x={px(x0 + bw / 2)} y={px(y1(v) - 9)} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)', fontSize: 10.5 }}>
                          {num(v, 2)}
                        </text>
                      )}
                      <rect
                        x={px(x0 - 2)}
                        y={0}
                        width={bw + 4}
                        height={base1}
                        fill="transparent"
                        onPointerDown={onDown(s, i)}
                        onPointerMove={onMove}
                        onPointerUp={onUp}
                        onPointerCancel={onUp}
                      />
                    </g>
                  );
                })}
                <text x={px(colX(i))} y={base1 + 15} textAnchor="middle" style={{ ...txt, fontWeight: isAct ? 700 : 400, fill: isAct ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {i + 1}
                </text>
              </g>
            );
          })}
          {/* leyenda en el margen derecho */}
          <g transform={`translate(${px(w - padR + 14)} ${top1 + 4})`}>
            <rect width={10} height={10} rx={2} fill={C_P} />
            <text x={15} y={5} dominantBaseline="middle" style={{ ...txt, fill: 'var(--ink-2)', fontStyle: 'italic' }}>
              p
            </text>
            <rect y={18} width={10} height={10} rx={2} fill={C_Q} />
            <text x={15} y={23} dominantBaseline="middle" style={{ ...txt, fill: 'var(--ink-2)', fontStyle: 'italic' }}>
              q
            </text>
          </g>
        </svg>

        {/* ---------------- contribuciones ---------------- */}
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? `Contribution of each category, $${nameA}_i\\log_2(${nameA}_i/${nameB}_i)$, and their sum, in bits` : `Contribución de cada categoría, $${nameA}_i\\log_2(${nameA}_i/${nameB}_i)$, y su suma, en bits`} />
        </div>
        <svg width={w} height={H2} role="img" aria-label={en ? 'Contribution to divergence by category' : 'Contribuciones por categoría a la divergencia'} style={{ display: 'block', maxWidth: '100%' }}>
          {ticks2.map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR + 6} y1={px(y2(t))} y2={px(y2(t))} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={padL - 6} y={px(y2(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, t % 1 === 0 ? 0 : 2)}
              </text>
            </g>
          ))}
          <line x1={padL} x2={w - padR + 6} y1={px(zero2)} y2={px(zero2)} stroke="var(--viz-axis)" strokeWidth={1.5} />
          {Array.from({ length: N }, (_, i) => {
            const c = cs[i];
            const isAct = i === act;
            const inf = c === Infinity;
            const yv = y2(c);
            const bw2 = Math.min(cw * 0.52, 36);
            const rectY = c >= 0 ? yv : zero2;
            const rectH = Math.abs(yv - zero2);
            const color = c > 0 ? C_POS : C_NEG;
            return (
              <g key={i} onPointerEnter={() => setActive(i)} style={{ cursor: 'default' }}>
                {isAct && <rect x={px(colX(i) - cw / 2 + 2)} y={top2 - 6} width={px(cw - 4)} height={bot2 - top2 + 18} rx={6} fill="var(--accent-softer)" />}
                {Math.abs(c) > 1e-9 && (
                  <rect x={px(colX(i) - bw2 / 2)} y={px(rectY)} width={bw2} height={px(Math.max(rectH, 1))} rx={3} fill={color} opacity={0.9} />
                )}
                {inf && <text x={px(colX(i))} y={top2 - 2} textAnchor="middle" style={{ ...txt, fontSize: 15, fontWeight: 700, fill: C_POS }}>∞</text>}
                {!inf && cw >= 42 && Math.abs(c) > 0.004 && (
                  <text x={px(colX(i))} y={px(c >= 0 ? yv - 6 : yv + 12)} textAnchor="middle" style={{ ...txt, fontSize: 10.5, fill: 'var(--ink-2)' }}>
                    {signed(c, 2)}
                  </text>
                )}
                <text x={px(colX(i))} y={H2 - 8} textAnchor="middle" style={{ ...txt, fontWeight: isAct ? 700 : 400, fill: isAct ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {i + 1}
                </text>
              </g>
            );
          })}
          {/* separador y barra de la suma */}
          <line x1={px(w - padR + 6)} x2={px(w - padR + 6)} y1={top2 - 6} y2={bot2 + 4} stroke="var(--line)" strokeDasharray="3 3" />
          {Number.isFinite(total) ? (
            <rect x={px(sumX - sumW / 2)} y={px(y2(total))} width={sumW} height={px(Math.max(1, zero2 - y2(total)))} rx={3} fill="var(--ink-2)" opacity={0.85} />
          ) : (
            <>
              <rect x={px(sumX - sumW / 2)} y={top2} width={sumW} height={px(zero2 - top2)} rx={3} fill="var(--ink-2)" opacity={0.85} />
              <text x={px(sumX)} y={top2 - 2} textAnchor="middle" style={{ ...txt, fontSize: 15, fontWeight: 700, fill: 'var(--ink-2)' }}>∞</text>
            </>
          )}
          {Number.isFinite(total) && (
            <text x={px(sumX)} y={px(y2(total) - 6)} textAnchor="middle" style={{ ...txt, fontWeight: 700, fill: 'var(--ink)' }}>
              {num(total, 2)}
            </text>
          )}
          <text x={px(sumX)} y={H2 - 8} textAnchor="middle" style={{ ...txt, fontWeight: 700, fill: 'var(--ink-2)' }}>
            Σ
          </text>
        </svg>
        <div style={{ display: 'flex', gap: '1.1rem', flexWrap: 'wrap', margin: '0.2rem 0 0 0.25rem', font: '400 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_POS, marginRight: 6 }} aria-hidden="true" />{en ? `${nameB} assigns less mass than ${nameA}: cost` : `${nameB} da menos masa que ${nameA}: se paga`}</span>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_NEG, marginRight: 6 }} aria-hidden="true" />{en ? `${nameB} assigns more mass than ${nameA}: saving` : `${nameB} da más masa que ${nameA}: se ahorra`}</span>
        </div>
      </div>
    </Widget>
  );
}
