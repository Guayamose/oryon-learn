import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Callout, RichText, Legend, type LegendItem } from '@/widgets/kit';
import LogChart from './LogChart';
import { randomFactors, testMatrix, qrCGS, qrMGS, qrCGS2, qrHouseholder, orthLoss, fmtSci, texSci, sup, U_DOUBLE, useElementWidth, useMounted, type Cols } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Carrera de pérdida de ortogonalidad.
  Pregunta: ¿cuánta ortogonalidad conserva cada QR cuando la matriz está mal condicionada?
  Se fabrican matrices A = U diag(σ) Vᵀ de 40 x 12 con número de condición κ prescrito y se calcula, en doble
  precisión real (la de JavaScript, igual que NumPy), ‖QᵀQ - I‖₂ para Gram-Schmidt clásico, modificado y
  Householder. El lector descubre las pendientes: uκ², uκ y u. Los mapas de calor muestran dónde se pierde.
*/

const M = 40;
const N = 12;
const SWEEP = Array.from({ length: 33 }, (_, i) => i * 0.5); // log10 κ de 0 a 16

type Key = 'cgs' | 'mgs' | 'hh' | 'cgs2';
const METHODS: { key: Key; name: string; short: string; color: string; run: (A: Cols) => Cols }[] = [
  { key: 'cgs', name: 'Gram-Schmidt clásico', short: 'CGS', color: 'var(--viz-1)', run: qrCGS },
  { key: 'mgs', name: 'Gram-Schmidt modificado', short: 'MGS', color: 'var(--viz-2)', run: qrMGS },
  { key: 'hh', name: 'Householder', short: 'Householder', color: 'var(--viz-3)', run: (A) => qrHouseholder(A).Q },
  { key: 'cgs2', name: 'CGS con reortogonalización', short: 'CGS2', color: 'var(--viz-7)', run: qrCGS2 },
];

/** κ = 10^v compacto: «10⁶» si v es entero, «1.8×10⁶» si no. */
const fmtKappa = (v: number) => {
  if (Math.abs(v - Math.round(v)) < 1e-9) return v === 0 ? '1' : `10${sup(Math.round(v))}`;
  const e = Math.floor(v);
  return `${(10 ** (v - e)).toFixed(1)}×10${sup(e)}`;
};
const fmtKappaTex = (v: number) => {
  if (Math.abs(v - Math.round(v)) < 1e-9) return v === 0 ? '1' : `10^{${Math.round(v)}}`;
  const e = Math.floor(v);
  return `${(10 ** (v - e)).toFixed(1)} \\times 10^{${e}}`;
};

/** Mapa de calor de log10 |(QᵀQ - I)_ij|, de 10⁻¹⁷ (claro) a 1 (oscuro). */
function ErrorHeat({ E, title, color, size, english }: { E: number[][]; title: string; color: string; size: number; english: boolean }) {
  const n = E.length;
  const c = size / n;
  const fill = (e: number) => {
    const t = Math.min(1, Math.max(0, (Math.log10(Math.max(Math.abs(e), 1e-20)) + 17) / 17));
    return `color-mix(in srgb, var(--seq-700) ${(t * 100).toFixed(0)}%, var(--seq-100))`;
  };
  return (
    <div style={{ margin: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600 }}>
        <span aria-hidden="true" style={{ width: 10, height: 3, borderRadius: 2, background: color }} />
        {title}
      </div>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${english ? 'Orthogonality errors of' : 'Errores de ortogonalidad de'} ${title}`} style={{ display: 'block', borderRadius: 4, outline: '1px solid var(--line)' }}>
        {E.map((row, i) => row.map((e, j) => <rect key={`${i}-${j}`} x={j * c} y={i * c} width={c + 0.4} height={c + 0.4} fill={fill(e)} />))}
      </svg>
    </div>
  );
}

/** Barra de color del mapa de calor. */
function HeatScale({ width, english }: { width: number; english: boolean }) {
  const ticks = [-16, -12, -8, -4, 0];
  const w = Math.min(width, 300);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, marginTop: 6 }}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
        {english ? 'color scale (logarithmic)' : 'escala de color (logarítmica)'}
      </div>
      <svg width={w} height={30} viewBox={`0 0 ${w} 30`} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          <linearGradient id="l09-heat-grad" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="var(--seq-100)" />
            <stop offset="100%" stopColor="var(--seq-700)" />
          </linearGradient>
        </defs>
        <rect x={0} y={2} width={w} height={9} rx={2} fill="url(#l09-heat-grad)" />
        {ticks.map((k) => {
          const x = ((k + 17) / 17) * w;
          return (
            <g key={k}>
              <line x1={x} x2={x} y1={11} y2={14} stroke="var(--viz-axis)" />
              <text x={Math.min(w - 8, x)} y={26} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)' }}>
                {k === 0 ? '1' : `10${sup(k)}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Interactivo de m02-l09: carrera de pérdida de ortogonalidad entre CGS, MGS y Householder (y CGS2, opcional)
 * en función del número de condición, con las pendientes teóricas uκ², uκ y u.
 */
export default function OrthogonalityRace({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const mounted = useMounted();
  return mounted ? <Race locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Race({ locale }: { locale: Locale }) {
  const english = locale === 'en';
  const [logK, setLogK] = useState(6);
  const [seed, setSeed] = useState(1);
  const [show2, setShow2] = useState(false);
  const [stageRef, stageW] = useElementWidth<HTMLDivElement>(600);

  const { U, V } = useMemo(() => randomFactors(M, N, seed), [seed]);
  const sweep = useMemo(() => {
    const out: Record<Key, [number, number][]> = { cgs: [], mgs: [], hh: [], cgs2: [] };
    for (const lk of SWEEP) {
      const A = testMatrix(U, V, 10 ** lk);
      for (const meth of METHODS) out[meth.key].push([10 ** lk, Math.max(orthLoss(meth.run(A)).loss, 1e-17)]);
    }
    return out;
  }, [U, V]);
  const current = useMemo(() => {
    const A = testMatrix(U, V, 10 ** logK);
    const r = {} as Record<Key, { loss: number; E: number[][] }>;
    for (const meth of METHODS) r[meth.key] = orthLoss(meth.run(A));
    return r;
  }, [U, V, logK]);

  const shown = METHODS.filter((mm) => mm.key !== 'cgs2' || show2);
  const kappa = 10 ** logK;
  const u = U_DOUBLE;
  const guidePts = (f: (k: number) => number): [number, number][] => SWEEP.map((lk) => [10 ** lk, f(10 ** lk)]);
  const lossC = current.cgs.loss;
  const lossM = current.mgs.loss;
  const lossH = current.hh.loss;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (logK < 1.5)
    status = { tone: 'good', text: english ? 'For small $\\kappa$, all three methods return orthonormal columns to machine precision.' : 'Con $\\kappa$ pequeño los tres métodos devuelven columnas ortonormales a precisión de máquina.' };
  else if (lossC >= 0.5)
    status = {
      tone: 'warn',
      text: (english ? `CGS no longer produces an orthonormal basis ($\\norm{\\mat{Q}\\T\\mat{Q} - \\mat{I}}_2 \\approx ${texSci(lossC, 1)}$). ` : `CGS ya no produce una base ortonormal ($\\norm{\\mat{Q}\\T\\mat{Q} - \\mat{I}}_2 \\approx ${texSci(lossC, 1)}$). `) +
        (lossM >= 0.5 ? (english ? 'Neither does MGS: with $u\\kappa \\gtrsim 1$ it too loses everything. ' : 'Tampoco MGS: con $u\\kappa \\gtrsim 1$ también él lo pierde todo. ') : (english ? 'MGS still retains some digits; ' : 'MGS aún conserva unas cifras, ')) +
        (english ? 'Householder remains at the level of $u$.' : 'Householder sigue en el nivel de $u$.'),
    };
  else
    status = { tone: 'info', text: english ? 'Each decade of $\\kappa$ costs CGS two digits of orthogonality and MGS one. Householder remains unaffected.' : 'Cada década de $\\kappa$ cuesta dos cifras de ortogonalidad a CGS y una a MGS. Householder no se inmuta.' };

  const methodName = (mm: typeof METHODS[number]) => english ? ({ cgs: 'Classical Gram-Schmidt', mgs: 'Modified Gram-Schmidt', hh: 'Householder', cgs2: 'CGS with reorthogonalization' } as const)[mm.key] : mm.name;
  const legend: LegendItem[] = [
    ...shown.map((mm) => ({ label: methodName(mm), color: mm.color, kind: 'line' as const })),
    { label: english ? 'references $u\\kappa^2$, $u\\kappa$, $u$' : 'referencias $u\\kappa^2$, $u\\kappa$, $u$', color: 'var(--ink-3)', kind: 'dash' },
  ];
  const heatSize = Math.max(64, Math.min(150, Math.floor((stageW - (shown.length - 1) * 14) / shown.length)));

  return (
    <Widget
      locale={locale}
      hint={english ? 'Move $\\kappa$ and compare the slopes: for each decade of $\\kappa$, CGS loses two digits of orthogonality, MGS one, and Householder none.' : 'Mueve $\\kappa$ y compara las pendientes: por cada década de $\\kappa$, CGS pierde dos cifras de ortogonalidad, MGS una y Householder ninguna.'}
      onReset={() => {
        setLogK(6);
        setSeed(1);
        setShow2(false);
      }}
      controls={
        <>
          <Slider label={english ? 'Condition number $\\kappa(\\mat{A})$' : 'Número de condición $\\kappa(\\mat{A})$'} value={logK} min={0} max={16} step={0.25} onChange={setLogK} format={fmtKappa} />
          <Toggle label={english ? 'Add CGS2 (reorthogonalize)' : 'Añadir CGS2 (reortogonalizar)'} checked={show2} onChange={setShow2} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'New matrices' : 'Nuevas matrices'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600 }}>
            <RichText text={`$\\norm{\\mat{Q}\\T\\mat{Q} - \\mat{I}}_2$ ${english ? 'with' : 'con'} $\\kappa = ${fmtKappaTex(logK)}$`} />
          </div>
          {shown.map((mm) => (
            <Readout key={mm.key} label={`${mm.short}`} color={mm.color} value={fmtSci(current[mm.key].loss, 1)} emphasis={mm.key === 'cgs'} />
          ))}
          <Readout label={english ? 'Unit roundoff $u$' : 'Unidad de redondeo $u$'} value={fmtSci(u, 1)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
          {lossH > 1e-13 && (
            <Callout tone="warn">
              <RichText text={english ? 'Householder is outside its usual level: check the implementation.' : 'Householder fuera de su nivel habitual: revisa la implementación.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={stageRef}>
        <div style={{ padding: '0 2px 6px' }}>
          <Legend items={legend} />
        </div>
        <LogChart
          ariaLabel={english ? 'Loss of orthogonality versus condition number, on a logarithmic scale' : 'Pérdida de ortogonalidad frente al número de condición, en escala logarítmica'}
          x={{ domain: [1, 1e16], label: english ? 'condition number κ(A)' : 'número de condición κ(A)' }}
          y={{ domain: [1e-17, 10], label: '‖QᵀQ − I‖₂' }}
          height={stageW < 480 ? 230 : 270}
          band={{ from: 0.5, to: 10, label: english ? 'orthogonality lost' : 'ortogonalidad perdida' }}
          guides={[
            { label: 'uκ²', points: guidePts((k) => u * k * k) },
            { label: 'uκ', points: guidePts((k) => u * k) },
            { label: 'u', points: guidePts(() => u) },
          ]}
          series={shown.map((mm) => ({ name: methodName(mm), color: mm.color, points: sweep[mm.key], dots: true }))}
          marker={{ x: kappa, values: shown.map((mm) => ({ color: mm.color, y: current[mm.key].loss })) }}
        />
        <div style={{ marginTop: 14, fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center' }}>
          <RichText text={english ? `Where orthogonality is lost with $\\kappa = ${fmtKappaTex(logK)}$: cell $(i, j)$ is $\\abs{\\vb{q}_i\\T\\vb{q}_j - \\delta_{ij}}$` : `Dónde se pierde la ortogonalidad con $\\kappa = ${fmtKappaTex(logK)}$: la celda $(i, j)$ es $\\abs{\\vb{q}_i\\T\\vb{q}_j - \\delta_{ij}}$`} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 8 }}>
          {shown.map((mm) => (
            <ErrorHeat key={mm.key} E={current[mm.key].E} title={mm.short} color={mm.color} size={heatSize} english={english} />
          ))}
        </div>
        <HeatScale width={Math.min(stageW - 20, 320)} english={english} />
      </div>
    </Widget>
  );
}
