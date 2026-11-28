import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { SvgText, useNarrow, useWidth, panelTitle, scaleOf, invScaleOf, linearTicks, metaAnalysis, f2, pctf, pfmt, COL } from './lib';

/*
  Interactivo 3 de m05-l26: forest plot interactivo.
  Cada estudio (o semilla, o configuración) aporta una estimación y_i con error estándar s_i.
  Efecto fijo:       ponderación w_i = 1/s_i²,           ŷ_FE = Σ w_i y_i / Σ w_i,      EE = (Σ w_i)^(-1/2).
  Efectos aleatorios (DerSimonian-Laird): τ² = máx(0, (Q − (k−1)) / (Σw − Σw²/Σw)), w_i* = 1/(s_i² + τ²).
  Q = Σ w_i (y_i − ŷ_FE)²,  I² = máx(0, (Q − (k−1))/Q).  Intervalo de predicción: ŷ_RE ± t_{k−2} √(τ² + EE_RE²).
  Arrastra el cuadrado (estimación) o el extremo derecho del intervalo (error estándar).
*/

interface Study {
  y: number;
  s: number;
}
const START: Study[] = [
  { y: 1.1, s: 0.45 },
  { y: 0.3, s: 0.4 },
  { y: 1.8, s: 0.55 },
  { y: 0.7, s: 0.3 },
  { y: 1.4, s: 0.5 },
  { y: 0.0, s: 0.6 },
];
const XLO = -1.5;
const XHI = 4;
const KMAX = 12;
const SMIN = 0.05;
const SMAX = 1.2;
const clampY = (v: number) => Math.max(XLO + 0.1, Math.min(XHI - 0.1, v));
const clampS = (v: number) => Math.max(SMIN, Math.min(SMAX, v));

type Drag = { i: number; kind: 'y' | 's' } | null;

export default function ForestPlotMeta({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [studies, setStudies] = useState<Study[]>(START);
  const [sel, setSel] = useState(0);
  const [sizeBy, setSizeBy] = useState<'fe' | 're'>('fe');
  const [drag, setDrag] = useState<Drag>(null);
  const [ref, W] = useWidth<HTMLDivElement>(640, 280);
  const box = useRef<HTMLDivElement | null>(null);

  const meta = useMemo(() => metaAnalysis(studies.map((q) => q.y), studies.map((q) => q.s)), [studies]);
  const k = studies.length;

  /* geometría */
  const rowH = narrow ? 24 : 27;
  const top = 30;
  const nRows = k + 3;
  const H = top + nRows * rowH + 40;
  const labW = narrow ? 30 : 74;
  const rightW = narrow ? 0 : 200;
  const x0 = labW;
  const x1 = W - rightW - 8;
  const sx = scaleOf(XLO, XHI, x0, x1);
  const sxInv = invScaleOf(XLO, XHI, x0, x1);
  const ry = (i: number) => top + i * rowH + rowH / 2;
  const ticks = linearTicks(XLO, XHI, 5);

  const wUse = sizeBy === 'fe' ? meta.wFE : meta.wRE;
  const wmax = Math.max(...wUse);

  const update = (i: number, patch: Partial<Study>) => setStudies((a) => a.map((q, j) => (j === i ? { ...q, ...patch } : q)));

  const onMove = (e: React.PointerEvent) => {
    if (!drag || !box.current) return;
    const rect = box.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * W) / rect.width;
    const v = sxInv(px);
    if (drag.kind === 'y') update(drag.i, { y: Math.round(clampY(v) * 100) / 100 });
    else update(drag.i, { s: Math.round(clampS(Math.abs(v - studies[drag.i].y) / 1.96) * 100) / 100 });
  };

  const addStudy = (q: Study) => {
    if (k >= KMAX) return;
    setStudies((a) => [...a, q]);
    setSel(k);
  };
  const removeSel = () => {
    if (k <= 2) return;
    setStudies((a) => a.filter((_, j) => j !== sel));
    setSel(Math.max(0, Math.min(sel, k - 2)));
  };

  const diamond = (cy: number, c: number, lo: number, hi: number) =>
    `M${sx(lo)},${cy}L${sx(c)},${cy - 8}L${sx(hi)},${cy}L${sx(c)},${cy + 8}Z`;
  const rowFE = k;
  const rowRE = k + 1;
  const rowPI = k + 2;
  const fmt = (v: number) => f2(v, 2);
  const ci = (c: number, s: number) => `[${fmt(c - 1.96 * s)}, ${fmt(c + 1.96 * s)}]`;

  const moved = Math.abs(meta.fe - meta.re);
  const verdictEn = meta.tau2 <= 0
    ? { tone: 'good' as const, text: `**No detectable heterogeneity.** $Q \\le k - 1$, so $\\hat\\tau^2 = 0$: both models agree and the pooled estimate is ${fmt(meta.fe)} with standard error ${fmt(meta.seFE)}.` }
    : meta.I2 < 0.5
      ? { tone: 'info' as const, text: `**${meta.I2 < 0.25 ? 'Low' : 'Moderate'} heterogeneity** ($I^2$ = ${pctf(meta.I2, 0)}). Random effects has standard error ${fmt(meta.seRE)} versus ${fmt(meta.seFE)} for fixed effect: ${f2(meta.seRE / meta.seFE, 2)} times wider, reflecting that studies estimate different effects.` }
      : { tone: 'warn' as const, text: `**High heterogeneity** ($I^2$ = ${pctf(meta.I2, 0)}, $\\hat\\tau = ${fmt(Math.sqrt(meta.tau2))}$). Fixed effect gives ${fmt(meta.fe)} ± ${fmt(1.96 * meta.seFE)} and random effects ${fmt(meta.re)} ± ${fmt(1.96 * meta.seRE)}: they differ by ${fmt(moved)}. One common effect does not describe these data.` };
  const verdict =
    meta.tau2 <= 0
      ? { tone: 'good' as const, text: `**Sin heterogeneidad detectable.** $Q \\le k - 1$, así que $\\hat\\tau^2 = 0$: los dos modelos coinciden y la estimación combinada es ${fmt(meta.fe)} con error estándar ${fmt(meta.seFE)}.` }
      : meta.I2 < 0.5
        ? { tone: 'info' as const, text: `**Heterogeneidad ${meta.I2 < 0.25 ? 'baja' : 'moderada'}** ($I^2$ = ${pctf(meta.I2, 0)}). Efectos aleatorios da un error estándar ${fmt(meta.seRE)} frente a ${fmt(meta.seFE)} del efecto fijo: ${f2(meta.seRE / meta.seFE, 2)} veces más ancho, y es el que refleja que los estudios no estiman lo mismo.` }
        : { tone: 'warn' as const, text: `**Heterogeneidad alta** ($I^2$ = ${pctf(meta.I2, 0)}, $\\hat\\tau = ${fmt(Math.sqrt(meta.tau2))}$). El efecto fijo dice ${fmt(meta.fe)} ± ${fmt(1.96 * meta.seFE)} y los efectos aleatorios ${fmt(meta.re)} ± ${fmt(1.96 * meta.seRE)}: difieren en ${fmt(moved)}. Un solo efecto común no describe estos datos.` };

  const cur = studies[sel] ?? studies[0];
  const handle = (i: number, kind: 'y' | 's') => (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setSel(i);
    setDrag({ i, kind });
  };
  const stop = () => setDrag(null);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setStudies(START);
        setSel(0);
        setSizeBy('fe');
      }}
      hint={en ? "Drag a square to change its estimate and the right interval endpoint to change its standard error. Select “Add large discrepant study” and compare the orange fixed-effect and magenta random-effects diamonds." : "Arrastra un cuadrado para mover su estimación y el extremo derecho de su intervalo para cambiar su error estándar. Pulsa «Añadir estudio grande y discrepante» y compara cuánto se mueve el rombo naranja (efecto fijo) y el magenta (efectos aleatorios)."}
      controls={
        <>
          <Slider label={en ? `Study ${sel + 1} estimate` : `Estimación del estudio ${sel + 1}`} value={cur.y} min={XLO + 0.1} max={XHI - 0.1} step={0.05} onChange={(v) => update(sel, { y: v })} format={(v) => fmt(v)} />
          <Slider label={en ? `Study ${sel + 1} standard error` : `Error estándar del estudio ${sel + 1}`} value={cur.s} min={SMIN} max={SMAX} step={0.01} onChange={(v) => update(sel, { s: v })} format={(v) => fmt(v)} />
          <Segmented<'fe' | 're'>
            label={en ? "Square sizes use weights from" : "Tamaño de los cuadrados según el peso de"}
            value={sizeBy}
            onChange={setSizeBy}
            options={[
              { value: 'fe', label: en ? 'fixed effect' : 'efecto fijo' },
              { value: 're', label: en ? 'random effects' : 'efectos aleatorios' },
            ]}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <Button onClick={() => addStudy({ y: Math.round(meta.re * 100) / 100, s: 0.4 })} disabled={k >= KMAX}>
              {en ? 'Add study' : 'Añadir estudio'}
            </Button>
            <Button onClick={() => addStudy({ y: 2.6, s: 0.12 })} disabled={k >= KMAX} variant="primary">
              {en ? 'Add large discrepant study' : 'Añadir estudio grande y discrepante'}
            </Button>
            <Button onClick={removeSel} disabled={k <= 2}>
              {en ? 'Remove selected study' : 'Quitar el seleccionado'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Fixed effect: estimate | SE" : "Efecto fijo: estimación | EE"} value={`${fmt(meta.fe)} | ${fmt(meta.seFE)}`} color={COL.fe} />
          <Readout label={en ? "Fixed effect: 95% CI" : "Efecto fijo: IC 95 %"} value={ci(meta.fe, meta.seFE)} color={COL.fe} />
          <Readout label={en ? "Random effects: estimate | SE" : "Efectos aleatorios: estimación | EE"} value={`${fmt(meta.re)} | ${fmt(meta.seRE)}`} color={COL.re} />
          <Readout label={en ? "Random effects: 95% CI" : "Efectos aleatorios: IC 95 %"} value={ci(meta.re, meta.seRE)} color={COL.re} />
          <Readout label={en ? `Cochran $Q$ (${k - 1} df) | $p$-value` : `Cochran $Q$ (${k - 1} g.l.) | valor $p$`} value={`${fmt(meta.Q)} | ${pfmt(meta.pQ)}`} />
          <Readout label="$I^2$ | $\hat\tau^2$ (DerSimonian-Laird)" value={`${pctf(meta.I2, 0)} | ${f2(meta.tau2, 3)}`} emphasis />
          <Readout label={en ? `Study ${sel + 1} weight: fixed | random effects` : `Peso del estudio ${sel + 1}: efecto fijo | efectos aleatorios`} value={`${pctf(meta.wFE[sel] / meta.wFE.reduce((a, b) => a + b, 0), 0)} | ${pctf(meta.wRE[sel] / meta.wRE.reduce((a, b) => a + b, 0), 0)}`} />
          <Readout label={en ? "Prediction interval for a new study" : "Intervalo de predicción de un estudio nuevo"} value={meta.pred ? `[${fmt(meta.pred[0])}, ${fmt(meta.pred[1])}]` : (en ? '3 studies required' : 'hacen falta 3 estudios')} />
          <Callout tone={verdict.tone}>
            <RichText text={en ? verdictEn.text : verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Estimates from $k$ studies (or seeds), their 95% intervals and both pooled estimates" : "Estimaciones de $k$ estudios (o semillas) con su intervalo al 95 % y las dos estimaciones combinadas"} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <div ref={box} onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Forest plot with draggable studies and pooled fixed- and random-effects estimates" : "Forest plot con estudios arrastrables y estimaciones combinadas de efecto fijo y de efectos aleatorios"} style={{ display: 'block', maxWidth: '100%', touchAction: 'pan-y' }}>
            {/* rejilla y eje */}
            {ticks.map((t, i) => (
              <g key={i}>
                <line x1={sx(t.v)} x2={sx(t.v)} y1={top} y2={top + nRows * rowH} stroke="var(--viz-grid)" />
                <text x={sx(t.v)} y={top + nRows * rowH + 16} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
                  {t.label}
                </text>
              </g>
            ))}
            <line x1={x0} x2={x1} y1={top + nRows * rowH} y2={top + nRows * rowH} stroke="var(--viz-axis)" strokeWidth={1.25} />
            <line x1={sx(0)} x2={sx(0)} y1={top - 4} y2={top + nRows * rowH} stroke="var(--ink-2)" strokeWidth={1.4} />
            <text x={(x0 + x1) / 2} y={H - 6} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fill: 'var(--ink-2)' }}>
              {en ? 'effect (metric improvement in points)' : 'efecto (mejora de la métrica, en puntos)'}
            </text>
            {!narrow && (
              <g>
                <text x={x1 + 14} y={top - 6} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 600, fill: 'var(--ink-2)' }}>
                  {en ? 'estimate [95% CI]' : 'estimación [IC 95 %]'}
                </text>
                <text x={W - 6} y={top - 6} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 600, fill: 'var(--ink-2)' }}>
                  {en ? 'weight FE | RE' : 'peso EF | EA'}
                </text>
              </g>
            )}
            {/* estudios */}
            {studies.map((q, i) => {
              const cy = ry(i);
              const lo = q.y - 1.96 * q.s;
              const hi = q.y + 1.96 * q.s;
              const size = 7 + 10 * Math.sqrt(wUse[i] / wmax);
              const act = i === sel;
              return (
                <g key={i}>
                  {act && <rect x={0} y={cy - rowH / 2} width={W} height={rowH} fill="var(--viz-1)" fillOpacity={0.08} />}
                  <rect x={0} y={cy - rowH / 2} width={W} height={rowH} fill="transparent" onPointerDown={() => setSel(i)} style={{ cursor: 'pointer' }} />
                  <text x={x0 - 8} y={cy + 4} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: act ? 700 : 500, fill: act ? 'var(--ink)' : 'var(--ink-2)' }}>
                    {narrow ? i + 1 : en ? `Study ${i + 1}` : `Estudio ${i + 1}`}
                  </text>
                  <line x1={sx(Math.max(lo, XLO))} x2={sx(Math.min(hi, XHI))} y1={cy} y2={cy} stroke={COL.a} strokeWidth={2.2} />
                  <rect
                    x={sx(q.y) - size / 2}
                    y={cy - size / 2}
                    width={size}
                    height={size}
                    fill={COL.a}
                    stroke="var(--viz-surface)"
                    strokeWidth={1.5}
                    style={{ cursor: 'ew-resize', touchAction: 'none' }}
                    onPointerDown={handle(i, 'y')}
                  />
                  <circle cx={sx(Math.min(hi, XHI - 0.02))} cy={cy} r={6} fill="var(--viz-surface)" stroke={COL.a} strokeWidth={2} style={{ cursor: 'col-resize', touchAction: 'none' }} onPointerDown={handle(i, 's')} />
                  {!narrow && (
                    <>
                      <text x={x1 + 14} y={cy + 4} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' }}>
                        {`${fmt(q.y)} [${fmt(lo)}, ${fmt(hi)}]`}
                      </text>
                      <text x={W - 6} y={cy + 4} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' }}>
                        {`${pctf(meta.wFE[i] / meta.wFE.reduce((a, b) => a + b, 0), 0)} | ${pctf(meta.wRE[i] / meta.wRE.reduce((a, b) => a + b, 0), 0)}`}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
            {/* separador */}
            <line x1={0} x2={W - 4} y1={top + k * rowH} y2={top + k * rowH} stroke="var(--viz-axis)" />
            {/* combinadas */}
            <text x={x0 - 8} y={ry(rowFE) + 4} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 700, fill: COL.fe }}>
              {narrow ? (en ? 'FE' : 'EF') : (en ? 'Fixed effect' : 'Efecto fijo')}
            </text>
            <path d={diamond(ry(rowFE), meta.fe, meta.fe - 1.96 * meta.seFE, meta.fe + 1.96 * meta.seFE)} fill={COL.fe} fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={1} />
            <text x={x0 - 8} y={ry(rowRE) + 4} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 700, fill: COL.re }}>
              {narrow ? (en ? 'RE' : 'EA') : (en ? 'Random effects' : 'Ef. aleatorios')}
            </text>
            <path d={diamond(ry(rowRE), meta.re, meta.re - 1.96 * meta.seRE, meta.re + 1.96 * meta.seRE)} fill={COL.re} fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={1} />
            <text x={x0 - 8} y={ry(rowPI) + 4} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 600, fill: 'var(--ink-2)' }}>
              {narrow ? (en ? 'PI' : 'IP') : (en ? 'Prediction' : 'Predicción')}
            </text>
            {meta.pred && (
              <g>
                <line x1={sx(Math.max(meta.pred[0], XLO))} x2={sx(Math.min(meta.pred[1], XHI))} y1={ry(rowPI)} y2={ry(rowPI)} stroke={COL.re} strokeWidth={2.6} strokeDasharray="6 3" />
                <line x1={sx(Math.max(meta.pred[0], XLO))} x2={sx(Math.max(meta.pred[0], XLO))} y1={ry(rowPI) - 5} y2={ry(rowPI) + 5} stroke={COL.re} strokeWidth={2} />
                <line x1={sx(Math.min(meta.pred[1], XHI))} x2={sx(Math.min(meta.pred[1], XHI))} y1={ry(rowPI) - 5} y2={ry(rowPI) + 5} stroke={COL.re} strokeWidth={2} />
              </g>
            )}
            {!narrow && (
              <g>
                <text x={x1 + 14} y={ry(rowFE) + 4} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' }}>
                  {`${fmt(meta.fe)} [${fmt(meta.fe - 1.96 * meta.seFE)}, ${fmt(meta.fe + 1.96 * meta.seFE)}]`}
                </text>
                <text x={x1 + 14} y={ry(rowRE) + 4} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' }}>
                  {`${fmt(meta.re)} [${fmt(meta.re - 1.96 * meta.seRE)}, ${fmt(meta.re + 1.96 * meta.seRE)}]`}
                </text>
                {meta.pred && (
                  <text x={x1 + 14} y={ry(rowPI) + 4} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' }}>
                    {`[${fmt(meta.pred[0])}, ${fmt(meta.pred[1])}]`}
                  </text>
                )}
              </g>
            )}
            <SvgText x={sx(0) + 4} y={top - 8} size={10.5}>
              {en ? 'no effect' : 'sin efecto'}
            </SvgText>
          </svg>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'study (square: estimate; circle: CI endpoint)' : 'estudio (cuadrado: estimación; círculo: extremo del IC)', color: COL.a, kind: 'dot' },
            { label: en ? 'fixed effect' : 'efecto fijo', color: COL.fe, kind: 'area' },
            { label: en ? 'random effects' : 'efectos aleatorios', color: COL.re, kind: 'area' },
            { label: en ? 'prediction interval' : 'intervalo de predicción', color: COL.re, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
