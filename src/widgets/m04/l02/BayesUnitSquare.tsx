import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, Legend, RichText, useTween } from '@/widgets/kit';
import { cnt, nf, num, oddsText, pctAuto, r2, svgHalo, svgText, useNarrow, useWidth } from './lib';

/*
  Interactivo 1 de m04-l02: Bayes como proporción de áreas.
  Pregunta: si salta una alerta, ¿qué fracción de las veces es una vulnerabilidad real?
  El cuadrado unidad se parte primero por la tasa base (franja estrecha de reales a la izquierda) y, dentro de cada
  franja, por la proporción de alertas (sensibilidad en las reales, falsos positivos en las inocuas). Las áreas son
  probabilidades conjuntas. Al «condicionar en alerta» las dos regiones con alerta se reordenan lado a lado y se
  reescalan para sumar 1: P(V | A) es la fracción de la región roja. A la derecha, la curva P(V | A) frente a la
  prevalencia (se puede arrastrar) y las frecuencias esperadas por cada 10 000 hallazgos.
*/

const LP0 = -2; // log10 de la prevalencia inicial (1 %)
const SE0 = 0.95;
const LF0 = Math.log10(0.05);
const LP_MIN = -3;
const LP_MAX = Math.log10(0.5);
const N_POP = 10000;

const posterior = (pi: number, se: number, fpr: number) => (pi * se) / (pi * se + (1 - pi) * fpr);

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Rect, b: Rect, t: number): Rect => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });

const C_REAL = 'var(--viz-8)';
const C_OK = 'var(--viz-1)';

export default function BayesUnitSquare({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [lp, setLp] = useState(LP0);
  const [se, setSe] = useState(SE0);
  const [lf, setLf] = useState(LF0);
  const [cond, setCond] = useState(false);
  const [compare, setCompare] = useState(false);
  const t = useTween(cond ? 1 : 0, 750);
  const narrow = useNarrow();
  const [refL, wL] = useWidth<HTMLDivElement>(420, 240);
  const [refR, wR] = useWidth<HTMLDivElement>(420, 240);

  const pi = 10 ** lp;
  const fpr = 10 ** lf;
  const pa = pi * se + (1 - pi) * fpr;
  const post = (pi * se) / pa;
  const postNeg = (pi * (1 - se)) / (1 - pa);
  const lr = se / fpr;
  const piStar = fpr / (se + fpr);

  /* ------------------------- cuadrado ------------------------- */
  const pad = { l: 22, r: 8, t: 36, b: 8 };
  const S = Math.max(190, Math.min(wL - pad.l - pad.r, 400));
  const H1 = pad.t + S + pad.b;
  const xV = pi * S;
  const orig = {
    TP: { x: 0, y: S * (1 - se), w: xV, h: S * se },
    FN: { x: 0, y: 0, w: xV, h: S * (1 - se) },
    FP: { x: xV, y: S * (1 - fpr), w: S - xV, h: S * fpr },
    TN: { x: xV, y: 0, w: S - xV, h: S * (1 - fpr) },
  };
  const wTP = post * S;
  const barY = 0.3 * S;
  const barH = 0.4 * S;
  const tgt = {
    TP: { x: 0, y: barY, w: wTP, h: barH },
    FP: { x: wTP, y: barY, w: S - wTP, h: barH },
  };
  const rTP = mix(orig.TP, tgt.TP, t);
  const rFP = mix(orig.FP, tgt.FP, t);

  const rectEl = (r: Rect, fill: string, op: number, key: string) => (
    <rect key={key} x={r2(r.x)} y={r2(r.y)} width={r2(Math.max(r.w, 0))} height={r2(Math.max(r.h, 0))} fill={fill} fillOpacity={op} />
  );

  const joint = { TP: pi * se, FN: pi * (1 - se), FP: (1 - pi) * fpr, TN: (1 - pi) * (1 - fpr) };
  const inCond = t > 0.5;
  const legendItems = inCond
    ? [
        { label: `${en?'Real among alerts':'Reales entre las alertas'}: ${pctAuto(joint.TP / pa)}`, color: C_REAL, kind: 'area' as const },
        { label: `${en?'False alarms among alerts':'Falsas alarmas entre las alertas'}: ${pctAuto(joint.FP / pa)}`, color: C_OK, kind: 'area' as const },
        { label: en?'No alert: discarded when conditioning':'Sin alerta: descartado al condicionar', color: 'var(--viz-axis)', kind: 'area' as const },
      ]
    : [
        { label: `${en?'Alert and real':'Alerta y real'}: ${pctAuto(joint.TP)}`, color: C_REAL, kind: 'area' as const },
        { label: `${en?'Alert and harmless':'Alerta e inocua'}: ${pctAuto(joint.FP)}`, color: C_OK, kind: 'area' as const },
        { label: `${en?'Real without alert':'Real sin alerta'}: ${pctAuto(joint.FN)}`, color: 'color-mix(in srgb, var(--viz-8) 30%, var(--viz-surface))', kind: 'area' as const },
        { label: `${en?'Harmless without alert':'Inocua sin alerta'}: ${pctAuto(joint.TN)}`, color: 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))', kind: 'area' as const },
      ];

  /* ------------------------- curva ------------------------- */
  const cm = { l: 40, r: 14, t: 12, b: 36 };
  const cH = narrow ? 190 : 210;
  const cw = Math.max(160, wR - cm.l - cm.r);
  const ch = cH - cm.t - cm.b;
  const cx = (v: number) => cm.l + ((v - LP_MIN) / (LP_MAX - LP_MIN)) * cw;
  const cy = (p: number) => cm.t + (1 - p) * ch;
  const curve = (f: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 90; i++) {
      const v = LP_MIN + ((LP_MAX - LP_MIN) * i) / 90;
      pts.push(`${r2(cx(v))},${r2(cy(posterior(10 ** v, se, f)))}`);
    }
    return 'M' + pts.join('L');
  };
  const dragCurve = (e: RPointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * (cw + cm.l + cm.r)) / rect.width;
    const v = LP_MIN + ((px - cm.l) / cw) * (LP_MAX - LP_MIN);
    setLp(Math.min(LP_MAX, Math.max(LP_MIN, v)));
  };
  const [dragging, setDragging] = useState(false);
  const xTicks: [number, string][] = [
    [-3, '0.1 %'],
    [-2, '1 %'],
    [-1, '10 %'],
    [LP_MAX, '50 %'],
  ];

  /* ------------------------- mensaje ------------------------- */
  const status =
    post < 0.5
      ? { tone: 'warn' as const, text: en?`At this prevalence, ${pctAuto(1 - post)} of alerts are false even though the detector catches ${pctAuto(se)} of real problems. Half would be real at prevalence ${pctAuto(piStar)}.`:`Con esta prevalencia, ${pctAuto(1 - post)} de las alertas son falsas, aunque el detector acierte el ${pctAuto(se)} de las veces que hay un problema real. Para que la mitad fueran reales haría falta una prevalencia de ${pctAuto(piStar)}.` }
      : { tone: 'good' as const, text: en?`Here most alerts (${pctAuto(post)}) are real: prevalence exceeds ${pctAuto(piStar)}, which balances true and false alerts.`:`Aquí la mayoría de las alertas (${pctAuto(post)}) sí son reales: la prevalencia ya supera el ${pctAuto(piStar)} que equilibra aciertos y falsas alarmas.` };

  const nV = N_POP * pi;
  const nN = N_POP - nV;
  const cell = (n: number, color?: string): CSSProperties => ({
    padding: '0.3rem 0.4rem',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums',
    fontSize: '0.82rem',
    background: color ? `color-mix(in srgb, ${color} 16%, transparent)` : 'transparent',
    borderRadius: 4,
    minWidth: 0,
  });
  const head: CSSProperties = { fontSize: '0.72rem', color: 'var(--ink-3)', textAlign: 'right', padding: '0 0.4rem', fontWeight: 600 };
  const rowHead: CSSProperties = { fontSize: '0.8rem', color: 'var(--ink-2)', fontWeight: 600, padding: '0.3rem 0' };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setLp(LP0);
        setSe(SE0);
        setLf(LF0);
        setCond(false);
        setCompare(false);
      }}
      hint={en?'Lower prevalence to $0.1\\,\\%$ and enable “Condition on alert”: posterior is the red fraction. You can also drag along the curve.':'Baja la prevalencia hasta $0.1\\,\\%$ y activa «Condicionar en alerta»: el posterior es la fracción de la región roja. También puedes arrastrar sobre la curva.'}
      controls={
        <>
          <Slider label={en?'Prevalence $\\Pr(V)$':'Prevalencia $\\Pr(V)$'} value={lp} min={LP_MIN} max={LP_MAX} step={0.01} onChange={setLp} format={(v) => pctAuto(10 ** v)} color={C_REAL} />
          <Slider label={en?'Sensitivity $\\Pr(A \\given V)$':'Sensibilidad $\\Pr(A \\given V)$'} value={se} min={0.5} max={0.999} step={0.001} onChange={setSe} format={(v) => pctAuto(v)} color={C_REAL} />
          <Slider label={en?'False positives $\\Pr(A \\given \\neg V)$':'Falsos positivos $\\Pr(A \\given \\neg V)$'} value={lf} min={-3} max={-0.5} step={0.01} onChange={setLf} format={(v) => pctAuto(10 ** v)} color={C_OK} />
          <Toggle label={en?'Condition on alert':'Condicionar en «alerta»'} checked={cond} onChange={setCond} />
          <Toggle label={en?'Compare with false positives ÷ 10':'Comparar con falsos positivos ÷ 10'} checked={compare} onChange={setCompare} color="var(--viz-3)" />
        </>
      }
      readouts={
        <>
          <Readout label="$\Pr(A)$" value={pctAuto(pa)} />
          <Readout label="$\Pr(V \given A)$" value={pctAuto(post)} emphasis />
          <Readout label="$\Pr(V \given \neg A)$" value={pctAuto(postNeg)} />
          <Readout label={en?'Odds of $V$: before → after':'Odds de $V$: antes → después'} value={`${oddsText(pi)} → ${oddsText(post)}`} />
          <Readout label={en?'Likelihood ratio $\\mathrm{LR}$':'Cociente de verosimilitud $\\mathrm{LR}$'} value={num(lr, 1)} />
          <Readout label={en?'Prevalence at 50% posterior':'Prevalencia con posterior del 50 %'} value={pctAuto(piStar)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem 1.25rem', alignItems: 'start' }}>
        <div ref={refL} style={{ minWidth: 0 }}>
          <svg width="100%" viewBox={`0 0 ${r2(wL)} ${r2(H1)}`} role="img" aria-label={en?'Unit square divided by prevalence and alert proportion in each strip':'Cuadrado unidad dividido por la prevalencia y por la proporción de alertas en cada franja'} style={{ display: 'block', maxWidth: '100%' }}>
            <g transform={`translate(${pad.l} ${pad.t})`}>
              {/* regiones sin alerta, que se descartan al condicionar */}
              {rectEl(orig.FN, C_REAL, 0.24 * (1 - t), 'fn')}
              {rectEl(orig.TN, C_OK, 0.15 * (1 - t), 'tn')}
              {/* regiones con alerta */}
              {rectEl(rTP, C_REAL, 0.95, 'tp')}
              {rectEl(rFP, C_OK, 0.9, 'fp')}
              <rect x={0} y={0} width={r2(S)} height={r2(S)} fill="none" stroke="var(--viz-axis)" strokeWidth={1.25} opacity={1 - t} />
              <rect x={0} y={r2(barY)} width={r2(S)} height={r2(barH)} fill="none" stroke="var(--viz-axis)" strokeWidth={1.25} opacity={t} />
              {/* separación vertical de las franjas */}
              <line x1={r2(xV)} x2={r2(xV)} y1={0} y2={r2(S)} stroke="var(--viz-surface)" strokeWidth={1.25} opacity={1 - t} />

              {/* etiquetas de franja */}
              <g opacity={1 - t} style={{ pointerEvents: 'none' }}>
                <path d={`M0 -7 V-12 H${r2(Math.max(xV, 1.5))} V-7`} fill="none" stroke={C_REAL} strokeWidth={1.5} />
                <text x={0} y={-17} style={{ ...svgText, fontWeight: 600, fill: 'var(--ink)' }}>
                  {`real ${pctAuto(pi)}`}
                </text>
                <path d={`M${r2(xV + 1.5)} -7 V-12 H${r2(S)} V-7`} fill="none" stroke={C_OK} strokeWidth={1.5} />
                <text x={r2(xV + (S - xV) / 2)} y={-17} textAnchor="middle" style={{ ...svgText, fontWeight: 600, fill: 'var(--ink)' }}>
                  {`${en?'harmless':'inocuo'} ${pctAuto(1 - pi)}`}
                </text>
                <text x={r2(xV + (S - xV) / 2)} y={r2(Math.max(14, S * (1 - fpr) - 24))} textAnchor="middle" style={svgHalo}>
                  {en?`${pctAuto(fpr)} of harmless findings alert`:`${pctAuto(fpr)} de los inocuos dan alerta`}
                </text>
                <text x={r2(xV + (S - xV) / 2)} y={r2(Math.max(14, S * (1 - fpr) - 24) + 15)} textAnchor="middle" style={{ ...svgHalo, fill: 'var(--ink-3)', fontSize: 10.5 }}>
                  {en?`(left, ${pctAuto(se)} of real findings)`:`(a la izquierda, ${pctAuto(se)} de los reales)`}
                </text>
              </g>

              {/* etiquetas de la barra condicionada */}
              <g opacity={Math.max(0, (t - 0.4) / 0.6)} style={{ pointerEvents: 'none' }}>
                <text x={r2(Math.max(wTP / 2, 28))} y={r2(barY + barH / 2 - 7)} textAnchor="middle" style={{ ...svgText, fill: 'var(--on-accent)', fontWeight: 700, fontSize: 13 }}>
                  {wTP > 52 ? (en?'real':'reales') : ''}
                </text>
                <text x={r2(Math.max(wTP / 2, 28))} y={r2(barY + barH / 2 + 10)} textAnchor="middle" style={{ ...svgText, fill: 'var(--on-accent)', fontWeight: 700, fontSize: 14 }}>
                  {wTP > 52 ? pctAuto(post) : ''}
                </text>
                <text x={r2(wTP + (S - wTP) / 2)} y={r2(barY + barH / 2 - 7)} textAnchor="middle" style={{ ...svgText, fill: 'var(--on-accent)', fontWeight: 700, fontSize: 13 }}>
                  {S - wTP > 52 ? (en?'false alarms':'falsas alarmas') : ''}
                </text>
                <text x={r2(wTP + (S - wTP) / 2)} y={r2(barY + barH / 2 + 10)} textAnchor="middle" style={{ ...svgText, fill: 'var(--on-accent)', fontWeight: 700, fontSize: 14 }}>
                  {S - wTP > 52 ? pctAuto(1 - post) : ''}
                </text>
                {wTP <= 52 && (
                  <text x={r2(wTP + 4)} y={r2(barY - 9)} style={{ ...svgText, fontWeight: 700, fill: C_REAL }}>
                    {`${en?'real':'reales'} ${pctAuto(post)}`}
                  </text>
                )}
                <text x={0} y={r2(barY + barH + 22)} style={{ ...svgText, fill: 'var(--ink-3)' }}>
                  {(en?'Only alerts remain; their areas are rescaled to sum to 1.':'Solo quedan las alertas; sus áreas se reescalan para sumar 1.')}
                </text>
              </g>
              {/* eje vertical */}
              <text transform={`translate(-9 ${r2(S / 2)}) rotate(-90)`} textAnchor="middle" style={{ ...svgText, fill: 'var(--ink-3)', fontSize: 10.5 }} opacity={1 - t}>
                {en?'alert proportion in each strip':'proporción con alerta en cada franja'}
              </text>
            </g>
          </svg>
          <div style={{ marginTop: '0.4rem' }}>
            <Legend items={legendItems} />
          </div>
        </div>

        <div ref={refR} style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.1rem' }}>
            <RichText text={en?'$\\Pr(V \\given A)$ by prevalence (drag along the curve)':'$\\Pr(V \\given A)$ según la prevalencia (arrastra sobre la curva)'} />
          </div>
          <svg
            width="100%"
            viewBox={`0 0 ${r2(wR)} ${cH}`}
            role="img"
            aria-label={en?'Posterior probability of a real vulnerability given an alert, by prevalence':'Probabilidad posterior de vulnerabilidad real dado que hay alerta, en función de la prevalencia'}
            style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'ew-resize' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
              dragCurve(e);
            }}
            onPointerMove={(e) => dragging && dragCurve(e)}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((p) => (
              <g key={p}>
                <line x1={cm.l} x2={r2(cm.l + cw)} y1={r2(cy(p))} y2={r2(cy(p))} stroke={p === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={1} strokeDasharray={p === 0.5 ? '4 4' : undefined} />
                <text x={cm.l - 6} y={r2(cy(p) + 4)} textAnchor="end" style={svgText}>
                  {`${Math.round(p * 100)} %`}
                </text>
              </g>
            ))}
            {xTicks.map(([v, lab]) => (
              <g key={lab}>
                <line x1={r2(cx(v))} x2={r2(cx(v))} y1={r2(cy(0))} y2={r2(cy(0) + 4)} stroke="var(--viz-axis)" />
                <text x={r2(cx(v))} y={r2(cy(0) + 17)} textAnchor="middle" style={svgText}>
                  {lab}
                </text>
              </g>
            ))}
            <text x={r2(cm.l + cw / 2)} y={cH - 4} textAnchor="middle" style={{ ...svgText, fill: 'var(--ink-3)' }}>
              {en?'prevalence (log scale)':'prevalencia (escala logarítmica)'}
            </text>
            {compare && <path d={curve(fpr / 10)} fill="none" stroke="var(--viz-3)" strokeWidth={2} strokeDasharray="6 4" />}
            <path d={curve(fpr)} fill="none" stroke="var(--viz-5)" strokeWidth={2.5} />
            {/* prevalencia que da el 50 % */}
            {piStar >= 10 ** LP_MIN && piStar <= 0.5 && (
              <g>
                <circle cx={r2(cx(Math.log10(piStar)))} cy={r2(cy(0.5))} r={4.5} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1.5} />
              </g>
            )}
            {/* punto actual */}
            <line x1={r2(cx(lp))} x2={r2(cx(lp))} y1={r2(cy(post))} y2={r2(cy(0))} stroke="var(--viz-5)" strokeWidth={1.25} strokeDasharray="3 3" />
            <line x1={cm.l} x2={r2(cx(lp))} y1={r2(cy(post))} y2={r2(cy(post))} stroke="var(--viz-5)" strokeWidth={1.25} strokeDasharray="3 3" />
            <circle cx={r2(cx(lp))} cy={r2(cy(post))} r={6.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2.5} />
            <text x={r2(Math.min(cx(lp) + 10, cm.l + cw - 4))} y={r2(Math.min(cy(post) - 10, cy(0) - 8))} textAnchor={cx(lp) + 70 > cm.l + cw ? 'end' : 'start'} style={{ ...svgHalo, fontWeight: 700, fill: 'var(--ink)' }}>
              {pctAuto(post)}
            </text>
          </svg>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) repeat(3, minmax(0, 1fr))', alignItems: 'center', gap: '0.15rem 0.25rem', marginTop: '0.55rem' }}>
            <div style={{ gridColumn: '1 / -1', ...rowHead, color: 'var(--ink)', fontSize: '0.78rem' }}>{en?`Out of ${nf(N_POP)} findings (expected values)`:`De cada ${nf(N_POP)} hallazgos (valores esperados)`}</div>
            <span />
            <span style={head}>{en?'alert':'con alerta'}</span>
            <span style={head}>{en?'no alert':'sin alerta'}</span>
            <span style={head}>total</span>
            <span style={rowHead}>{en?'real':'reales'}</span>
            <span style={cell(nV * se, C_REAL)}>{cnt(nV * se)}</span>
            <span style={cell(nV * (1 - se))}>{cnt(nV * (1 - se))}</span>
            <span style={cell(nV)}>{cnt(nV)}</span>
            <span style={rowHead}>{en?'harmless':'inocuos'}</span>
            <span style={cell(nN * fpr, C_OK)}>{cnt(nN * fpr)}</span>
            <span style={cell(nN * (1 - fpr))}>{cnt(nN * (1 - fpr))}</span>
            <span style={cell(nN)}>{cnt(nN)}</span>
            <span style={{ ...rowHead, borderTop: '1px solid var(--line)' }}>total</span>
            <span style={{ ...cell(0), borderTop: '1px solid var(--line)', fontWeight: 700 }}>{cnt(N_POP * pa)}</span>
            <span style={{ ...cell(0), borderTop: '1px solid var(--line)' }}>{cnt(N_POP * (1 - pa))}</span>
            <span style={{ ...cell(0), borderTop: '1px solid var(--line)' }}>{nf(N_POP)}</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: '0.4rem' }}>
            <RichText text={en?`There are ${cnt(N_POP * pa)} alerts and only ${cnt(nV * se)} are real: $${num(100 * post, 1)}\\,\\%$. (Expected, rounded.)`:`Hay ${cnt(N_POP * pa)} alertas y solo ${cnt(nV * se)} son reales: $${num(100 * post, 1)}\\,\\%$. (Esperados, redondeados.)`} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
