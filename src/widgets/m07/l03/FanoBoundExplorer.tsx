import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, Callout, RichText, useNarrow } from '@/widgets/kit';
import { FANO_MODEL_NAMES, FANO_POINTS, fanoF, fanoMinError, r2, f2 } from './lib';

/*
  Interactivo 4 de m07-l03: la cota de Fano.
  Pregunta: dada la incertidumbre que queda sobre X después de ver Y, ¿cuánto error es inevitable?
  Plano (Pe, H) con la curva de Fano h(Pe) + Pe·log2(m−1). Todo par (error, entropía condicional) cae bajo la curva.
  El nivel h = H(X|Y) se fija con un control (o arrastrando en el plano) y marca la zona viable y el error mínimo.
  Los puntos son clasificadores reales sobre `digits` (m = 3 a 10 clases), precalculados con predicciones por
  validación cruzada: H(X|X̂) se mide en la matriz de confusión. Ninguno cae sobre la curva ni por encima.
  Estado inicial: m = 10 y h = 2 bits (Pe ≥ 0.34).
*/

const WIDE = { VW: 600, VH: 372, L: 54, Rr: 584, T: 22, B: 318 };
const NARROW = { VW: 380, VH: 372, L: 44, Rr: 368, T: 18, B: 318 };

const COL_LR = 'var(--viz-1)';
const COL_KNN = 'var(--viz-2)';
const COL_ZONE = 'var(--viz-3)';
const COL_BAD = 'var(--viz-8)';

export default function FanoBoundExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const { VW, VH, L, Rr, T, B } = narrow ? NARROW : WIDE;
  const W = Rr - L;
  const Ht = B - T;
  const [m, setM] = useState(10);
  const [h, setH] = useState(2);
  const [real, setReal] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const hmax = Math.log2(m);
  const hh = Math.min(h, hmax);
  const ymax = hmax + 0.4;
  const sx = (pe: number) => r2(L + pe * W);
  const sy = (v: number) => r2(B - (v / ymax) * Ht);
  const peMin = fanoMinError(hh, m);
  const weak = Math.max(0, (hh - 1) / Math.log2(m));
  const top = (m - 1) / m;

  // curva
  const NS = 240;
  const pts = Array.from({ length: NS + 1 }, (_, i) => {
    const pe = i / NS;
    return { pe, f: fanoF(pe, m) };
  });
  const curve = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.pe)} ${sy(p.f)}`).join(' ');
  const forbidden = `${curve} L${sx(1)} ${T} L${sx(0)} ${T} Z`;
  const inZone = pts.filter((p) => p.f >= hh && p.pe >= peMin - 1e-9);
  const zone =
    inZone.length > 1 && hh > 0
      ? `M${sx(peMin)} ${sy(hh)} ` + inZone.map((p) => `L${sx(p.pe)} ${sy(p.f)}`).join(' ') + ` L${sx(inZone[inZone.length - 1].pe)} ${sy(hh)} Z`
      : '';

  const data = real ? (FANO_POINTS[m] ?? []) : [];
  const dots = data.map(([model, pe, H], i) => ({ i, model, pe, H, x: sx(pe), y: sy(H) }));

  const toData = (e: RPointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) * VW) / r.width;
    const py = ((e.clientY - r.top) * VH) / r.height;
    return { px, py };
  };
  const setFromY = (py: number) => {
    const v = ((B - py) / Ht) * ymax;
    setH(Math.round(Math.min(hmax, Math.max(0, v)) * 100) / 100);
  };
  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const { px, py } = toData(e);
    const near = dots.find((d) => Math.hypot(d.x - px, d.y - py) < 13);
    if (near) {
      setHover(near.i);
      return;
    }
    dragging.current = true;
    if (py >= T - 6 && py <= B + 6) setFromY(py);
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const { px, py } = toData(e);
    if (dragging.current) {
      setFromY(py);
      return;
    }
    const near = dots.find((d) => Math.hypot(d.x - px, d.y - py) < 13);
    setHover(near ? near.i : null);
  };
  const onUp = () => {
    dragging.current = false;
  };

  const hv = hover !== null ? dots[hover] : null;
  const msg = hv
    ? {
        tone: 'info' as const,
        text: en ? `${hv.model === 7 ? 'Nearest neighbors (k = 5)' : FANO_MODEL_NAMES[hv.model].replace('Regresión logística', 'Logistic regression').replace('componentes', 'components').replace('componente', 'component')}, $m = ${m}$: $P_e = ${f2(hv.pe, 3)}$ and $H(X\\mid\\hat X) = ${f2(hv.H, 3)}$ bits. Fano allows up to $F(P_e) = ${f2(fanoF(hv.pe, m), 3)}$: the bound is ${f2(fanoF(hv.pe, m) - hv.H, 2)} bits higher, mainly because real errors are not distributed equally among other classes and error rate varies by predicted class.` : `${FANO_MODEL_NAMES[hv.model]}, $m = ${m}$: $P_e = ${f2(hv.pe, 3)}$ y $H(X\\mid\\hat X) = ${f2(hv.H, 3)}$ bits. Fano admite hasta $F(P_e) = ${f2(fanoF(hv.pe, m), 3)}$: la cota está ${f2(fanoF(hv.pe, m) - hv.H, 2)} bits por encima, sobre todo porque los errores reales no se reparten por igual entre las otras clases (y porque la tasa de error cambia según la clase predicha).`,
      }
    : hh <= 0
      ? { tone: 'info' as const, text: en ? 'With $H(X\\mid Y) = 0$ the bound requires no error: $Y$ determines $X$ and a perfect classifier is possible.' : 'Con $H(X\\mid Y) = 0$ la cota no exige ningún error: $Y$ determina a $X$ y un clasificador perfecto es posible.' }
      : {
          tone: 'good' as const,
          text: en ? `With $m = ${m}$ classes and residual uncertainty $H(X\\mid Y) = ${f2(hh, 2)}$ bits, **no** classifier based on $Y$ can err less than ${f2(100 * peMin, 1)}%: maximum accuracy is ${f2(100 * (1 - peMin), 1)}%.${(m > 10 || m < 3) && real ? ' (Precomputed real classifiers are available only for $3 \\le m \\le 10$.)' : ''}` : `Con $m = ${m}$ clases y una incertidumbre residual $H(X\\mid Y) = ${f2(hh, 2)}$ bits, **ningún** clasificador basado en $Y$ puede equivocarse menos del ${f2(100 * peMin, 1)} %: la precisión máxima es ${f2(100 * (1 - peMin), 1)} %.${(m > 10 || m < 3) && real ? ' (Solo hay clasificadores reales precalculados para $3 \\le m \\le 10$.)' : ''}`,
        };

  const yTicks = Array.from({ length: Math.floor(ymax) + 1 }, (_, i) => i);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setM(10);
        setH(2);
        setReal(true);
        setHover(null);
      }}
      hint={en ? 'Drag on the plane to set residual uncertainty $H(X\\mid Y)$ (or use the control), and hover over the points. Change the number of classes $m$.' : 'Arrastra sobre el plano para fijar la incertidumbre residual $H(X\\mid Y)$ (o usa el control) y pasa el ratón por los puntos. Cambia el número de clases $m$.'}
      controls={
        <>
          <Slider label={en ? 'Number of classes m' : 'Número de clases m'} value={m} min={2} max={16} step={1} onChange={(v) => setM(v)} format={(v) => String(v)} />
          <Slider label={en ? 'Residual uncertainty (bits)' : 'Incertidumbre residual (bits)'} value={hh} min={0} max={Math.round(hmax * 100) / 100} step={0.01} onChange={setH} format={(v) => f2(v, 2)} />
          <Toggle label={en ? 'Real classifiers (digits)' : 'Clasificadores reales (digits)'} checked={real} onChange={setReal} />
        </>
      }
      readouts={
        <>
          <Readout label="$\log_2 m$ (bits)" value={f2(hmax, 3)} />
          <Readout label="$H(X\mid Y)$" value={f2(hh, 3)} color={COL_ZONE} />
          <Readout label="$P_e \ge$ (Fano)" value={f2(peMin, 4)} color={COL_BAD} emphasis />
          <Readout label={en ? '$P_e \\ge$ (weak version)' : '$P_e \\ge$ (versión débil)'} value={f2(weak, 4)} />
          <Readout label={en ? 'Maximum accuracy' : 'Precisión máxima'} value={f2(100 * (1 - peMin), 1) + ' %'} />
          <Readout label={en ? 'Uniform random: $P_e$' : 'Azar uniforme: $P_e$'} value={f2(top, 4)} />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VW} ${VH}`}
        style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 760, margin: '0 auto', touchAction: 'none', cursor: 'ns-resize', minWidth: narrow ? 0 : undefined }}
        role="img"
        aria-label={en ? 'Error Pe versus conditional entropy with the Fano curve' : 'Plano del error Pe frente a la entropía condicional con la curva de Fano'}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => setHover(null)}
      >
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={L} x2={Rr} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={L - 8} y={sy(v) + 4} textAnchor="end" fontSize={12} fill="var(--viz-text)">
              {v}
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line x1={sx(v)} x2={sx(v)} y1={T} y2={B} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={sx(v)} y={B + 17} textAnchor="middle" fontSize={12} fill="var(--viz-text)">
              {v}
            </text>
          </g>
        ))}
        <text x={(L + Rr) / 2} y={VH - 12} textAnchor="middle" fontSize={12.5} fill="var(--ink-2)">
          {en ? 'error probability Pₑ' : 'probabilidad de error Pₑ'}
        </text>
        <text x={14} y={(T + B) / 2} textAnchor="middle" fontSize={12.5} fill="var(--ink-2)" transform={`rotate(-90 14 ${(T + B) / 2})`}>
          {en ? 'H(X | X̂) in bits' : 'H(X | X̂) en bits'}
        </text>
        {/* zona prohibida y zona viable */}
        <path d={forbidden} fill={COL_BAD} opacity={0.1} />
        {zone && <path d={zone} fill={COL_ZONE} opacity={0.26} />}
        <line x1={sx(0)} x2={sx(1)} y1={sy(hmax)} y2={sy(hmax)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 4" />
        <text x={sx(0) + 6} y={sy(hmax) + 15} fontSize={11.5} fill="var(--ink-2)">
          log₂ m
        </text>
        <line x1={sx(top)} x2={sx(top)} y1={T} y2={B} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 4" />
        <text x={sx(top) - 5} y={T + 12} textAnchor="end" fontSize={11} fill="var(--ink-2)">
          {en ? 'uniform random' : 'azar uniforme'}
        </text>
        <text x={sx(0.02)} y={T + 16} fontSize={12.5} fontWeight={600} fill={COL_BAD}>
          {en ? 'forbidden by Fano' : 'prohibido por Fano'}
        </text>
        <path d={curve} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
        {/* nivel h y cotas */}
        <line x1={L} x2={Rr} y1={sy(hh)} y2={sy(hh)} stroke={COL_ZONE} strokeWidth={2} />
        <circle cx={L} cy={sy(hh)} r={6} fill={COL_ZONE} stroke="var(--viz-surface)" strokeWidth={2} />
        <text x={Rr - 4} y={sy(hh) - 6} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
          H(X|Y) = {f2(hh, 2)}
        </text>
        {hh > 0 && (
          <>
            <line x1={sx(peMin)} x2={sx(peMin)} y1={sy(hh)} y2={B} stroke={COL_BAD} strokeWidth={2} strokeDasharray="5 3" />
            <path d={`M ${sx(peMin) - 5} ${B + 8} L ${sx(peMin) + 5} ${B + 8} L ${sx(peMin)} ${B + 1} Z`} fill={COL_BAD} />
            {weak > 0 && <line x1={sx(weak)} x2={sx(weak)} y1={sy(hh)} y2={B} stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="2 3" />}
          </>
        )}
        {/* clasificadores reales */}
        {dots.map((d) => (
          <circle key={d.i} cx={d.x} cy={d.y} r={hover === d.i ? 7.5 : 5.5} fill={d.model === 7 ? COL_KNN : COL_LR} stroke="var(--viz-surface)" strokeWidth={1.75} opacity={d.H >= hh - 1e-9 ? 1 : 0.55} />
        ))}
        {real && m <= 10 && m >= 3 && (
          <text x={sx(0.99)} y={B - 8} textAnchor="end" fontSize={11.5} fill="var(--ink-2)">
            {data.length} {en ? 'real classifiers (digits)' : 'clasificadores reales (digits)'}
          </text>
        )}
        <rect x={sx(top) - 5} y={sy(hmax) - 5} width={10} height={10} fill="var(--viz-4)" stroke="var(--viz-surface)" strokeWidth={1.5} transform={`rotate(45 ${sx(top)} ${sy(hmax)})`} />
        <line x1={L} x2={Rr} y1={B} y2={B} stroke="var(--viz-axis)" strokeWidth={1} />
        <line x1={L} x2={L} y1={T} y2={B} stroke="var(--viz-axis)" strokeWidth={1} />
      </svg>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'Fano curve $F(P_e) = h(P_e) + P_e \\log_2(m-1)$' : 'curva de Fano $F(P_e) = h(P_e) + P_e \\log_2(m-1)$', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'feasible region with $H(X\\mid Y) = h$' : 'zona viable con $H(X\\mid Y) = h$', color: COL_ZONE, kind: 'area' },
            { label: en ? 'forbidden region' : 'región prohibida', color: COL_BAD, kind: 'area' },
            { label: en ? 'minimum error (exact Fano)' : 'error mínimo (Fano exacta)', color: COL_BAD, kind: 'dash' },
            { label: en ? 'weak bound $(h - 1)/\\log_2 m$' : 'cota débil $(h - 1)/\\log_2 m$', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'logistic regression' : 'regresión logística', color: COL_LR, kind: 'dot' },
            { label: en ? 'nearest neighbors' : 'vecinos más próximos', color: COL_KNN, kind: 'dot' },
            { label: en ? 'uniform random' : 'azar uniforme', color: 'var(--viz-4)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
