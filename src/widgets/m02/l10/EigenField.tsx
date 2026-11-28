import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  InfiniteLine,
  FunctionGraph,
  PointMark,
  Slider,
  Readout,
  Toggle,
  Select,
  Callout,
  Legend,
  RichText,
  LiveTex,
  ControlGroup,
  usePlot,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { eig2x2, mv, num, tn, px, PlotText, useNarrow } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 2 de m02-l10: campo de flechas x ↦ Ax y rectas invariantes.
  Pregunta: ¿cómo se ven los autovectores en el campo entero y qué pasa cuando dejan de existir?
  En cada punto x del plano se dibuja una flecha en la dirección de Ax. Sobre los autoespacios las flechas son
  radiales (hacia fuera si λ > 0, hacia dentro si λ < 0). Con los deslizadores de las entradas, el lector lleva
  dos autovalores reales a fundirse (discriminante 0) y a separarse como par complejo: las rectas desaparecen y
  el campo gira. A la derecha, el plano traza-determinante con la parábola δ = τ²/4 que separa los dos mundos.
*/

const LINE1 = ROLE.u; // recta de λ₁
const LINE2 = ROLE.v; // recta de λ₂

type PresetKey = 'path' | 'saddle' | 'sym' | 'spiral' | 'defect';
const PRESETS: Record<PresetKey, { label: string; A: Mat2 }> = {
  path: { label: 'Camino guiado: [[1, 1], [c, 1]]', A: [[1, 1], [0.5, 1]] },
  saddle: { label: 'Silla (λ de signos opuestos)', A: [[0.5, 1.5], [1, -0.5]] },
  sym: { label: 'Simétrica', A: [[1.5, 0.5], [0.5, 0.5]] },
  spiral: { label: 'Espiral', A: [[0.8, -1.2], [0.9, 0.6]] },
  defect: { label: 'Defectiva', A: [[1.5, 1], [0, 1.5]] },
};

/** Flecha fina en píxeles con punta (para el campo). */
function FieldArrow({ at, v, color, width, opacity }: { at: Vec2; v: Vec2; color: string; width: number; opacity: number }) {
  const { sx, sy } = usePlot();
  const x1 = sx(at[0]);
  const y1 = sy(at[1]);
  const x2 = sx(at[0] + v[0]);
  const y2 = sy(at[1] + v[1]);
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1.5) return <circle cx={px(x1)} cy={px(y1)} r={1.4} fill={color} opacity={opacity} />;
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const h = Math.min(6.5, len * 0.42);
  const w = h * 0.5;
  const bx = x2 - h * Math.cos(ang);
  const by = y2 - h * Math.sin(ang);
  return (
    <g opacity={opacity}>
      <line x1={px(x1)} y1={px(y1)} x2={px(bx)} y2={px(by)} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <path d={`M${px(x2)},${px(y2)} L${px(bx - w * Math.sin(ang))},${px(by + w * Math.cos(ang))} L${px(bx + w * Math.sin(ang))},${px(by - w * Math.cos(ang))} Z`} fill={color} />
    </g>
  );
}

export default function EigenField({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('path');
  const [A, setA] = useState<Mat2>(PRESETS.path.A);
  const [normalize, setNormalize] = useState(true);
  const narrow = useNarrow();
  const e = useMemo(() => eig2x2(A, 1e-7), [A]);
  const set = (i: number, j: number) => (v: number) => {
    const n = A.map((r) => [...r]) as Mat2;
    n[i][j] = v;
    setA(n);
  };

  const L = 2.6;
  const step = narrow ? 0.65 : 0.5;
  const grid = useMemo(() => {
    const pts: Vec2[] = [];
    for (let x = -L + step / 2; x < L; x += step) for (let y = -L + step / 2; y < L; y += step) pts.push([x, y]);
    return pts;
  }, [step]);
  const maxN = useMemo(() => Math.max(1e-9, ...grid.map((p) => Math.hypot(...mv(A, p)))), [A, grid]);
  const arrowLen = (v: Vec2): Vec2 => {
    const n = Math.hypot(...v);
    if (n < 1e-12) return [0, 0];
    const s = normalize ? (0.42 * step) / n : (0.85 * step) / maxN;
    return [v[0] * s, v[1] * s];
  };

  const lines: { v: Vec2; lam: number; color: string }[] = [];
  if (e.kind === 'real') {
    lines.push({ v: e.v1!, lam: e.l1, color: LINE1 });
    lines.push({ v: e.v2!, lam: e.l2, color: LINE2 });
  } else if (e.kind === 'repeated' && e.defective) lines.push({ v: e.v1!, lam: e.l1, color: LINE1 });

  const lamTex =
    e.kind === 'complex'
      ? `\\lambda = ${tn(e.l1)} \\pm ${tn(e.im)}\\,i`
      : e.kind === 'repeated'
        ? `\\lambda_1 = \\lambda_2 = ${tn(e.l1)}`
        : `\\lambda_1 = ${tn(e.l1)},\\quad \\lambda_2 = ${tn(e.l2)}`;

  const status =
    e.kind === 'complex'
      ? { tone: 'warn' as const, text: english ? 'Negative discriminant: no line is invariant and the field rotates. Eigenvalues form a conjugate pair.' : 'Discriminante negativo: ninguna recta es invariante y el campo gira. Los autovalores forman un par conjugado.' }
      : e.kind === 'repeated'
        ? e.defective
          ? { tone: 'warn' as const, text: english ? 'Zero discriminant: a double eigenvalue with only one eigenline. The matrix is defective.' : 'Discriminante nulo: autovalor doble con una sola recta propia. La matriz es defectiva.' }
          : { tone: 'info' as const, text: english ? 'Zero discriminant and $\\mat{A} = \\lambda\\mat{I}$: every line is invariant.' : 'Discriminante nulo y $\\mat{A} = \\lambda\\mat{I}$: todas las rectas son invariantes.' }
        : { tone: 'good' as const, text: english ? 'Positive discriminant: two invariant lines with radial arrows.' : 'Discriminante positivo: dos rectas invariantes con flechas radiales.' };

  // plano traza-determinante
  const tau = e.tr;
  const delta = e.det;
  const TD = { t: [-4, 4] as [number, number], d: [-3, 5] as [number, number] };
  const clampTD = (p: Vec2): Vec2 => [Math.max(TD.t[0], Math.min(TD.t[1], p[0])), Math.max(TD.d[0], Math.min(TD.d[1], p[1]))];

  const entry = (i: number, j: number, name: string, color?: string) => (
    <Slider label={name} value={A[i][j]} min={-3} max={3} step={0.05} onChange={set(i, j)} format={(v) => num(v, 2)} color={color} />
  );

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPreset('path');
        setA(PRESETS.path.A);
        setNormalize(true);
      }}
      hint={english ? 'Change the entries of $\\mat{A}$. In the guided path, lower $c = a_{21}$ to 0 and then below zero.' : 'Mueve las entradas de $\\mat{A}$. En el camino guiado, baja $c = a_{21}$ hasta 0 y después a negativo.'}
      controls={
        <>
          <Select
            label={english ? 'Example' : 'Ejemplo'}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: english ? ({ path: 'Guided path: [[1, 1], [c, 1]]', saddle: 'Saddle (opposite-sign λ)', sym: 'Symmetric', spiral: 'Spiral', defect: 'Defective' })[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setPreset(k);
              setA(PRESETS[k].A);
            }}
          />
          <ControlGroup title={english ? 'Entries of A' : 'Entradas de A'}>
            {entry(0, 0, '$a_{11}$', ROLE.e1)}
            {entry(1, 0, '$a_{21} = c$', ROLE.e1)}
            {entry(0, 1, '$a_{12}$', ROLE.e2)}
            {entry(1, 1, '$a_{22}$', ROLE.e2)}
          </ControlGroup>
          <Toggle label={english ? 'Equal-length arrows' : 'Flechas de igual longitud'} checked={normalize} onChange={setNormalize} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${tn(A[0][0])} & ${tn(A[0][1])} \\\\ ${tn(A[1][0])} & ${tn(A[1][1])} \\end{bmatrix}`} />
          <Readout label={english ? 'Trace $\\tau$' : 'Traza $\\tau$'} value={num(tau)} />
          <Readout label={english ? 'Determinant $\\delta$' : 'Determinante $\\delta$'} value={num(delta)} />
          <Readout label={english ? 'Discriminant $\\tau^2 - 4\\delta$' : 'Discriminante $\\tau^2 - 4\\delta$'} value={num(e.disc, 3)} emphasis />
          <LiveTex tex={lamTex} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1.45fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div>
          <Plot x={[-L, L]} y={[-L, L]} ticks={false} grid={false} ariaLabel={english ? 'Arrow field x ↦ Ax' : 'Campo de flechas x ↦ Ax'}>
            {lines.map((l, i) => (
              <InfiniteLine key={`l${i}`} point={[0, 0]} direction={l.v} color={l.color} width={2.5} opacity={0.35} />
            ))}
            {grid.map((p, i) => (
              <FieldArrow key={i} at={p} v={arrowLen(mv(A, p))} color="var(--ink-3)" width={1.15} opacity={0.85} />
            ))}
            {lines.flatMap((l, i) =>
              [-2.25, -1.5, -0.75, 0.75, 1.5, 2.25].map((t) => {
                const p: Vec2 = [l.v[0] * t, l.v[1] * t];
                return <FieldArrow key={`r${i}${t}`} at={p} v={arrowLen(mv(A, p))} color={l.color} width={2} opacity={1} />;
              }),
            )}
            {lines.map((l, i) => {
              const s = l.v[1] < -0.02 || (Math.abs(l.v[1]) <= 0.02 && l.v[0] < 0) ? -1 : 1;
              const d: Vec2 = [s * l.v[0], s * l.v[1]];
              const anchor = d[0] > 0.35 ? 'end' : d[0] < -0.35 ? 'start' : 'middle';
              return (
                <PlotText key={`t${i}`} at={[d[0] * 2.2, d[1] * 2.2]} anchor={anchor} offset={[0, d[0] * d[1] >= 0 ? -14 : 14]}>
                  {`λ${lines.length > 1 ? (i === 0 ? '₁' : '₂') : ''} = ${num(l.lam)}`}
                </PlotText>
              );
            })}
          </Plot>
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: english ? 'arrow at $\\vb{x}$ in direction $\\mat{A}\\vb{x}$' : 'flecha en $\\vb{x}$ con la dirección de $\\mat{A}\\vb{x}$', color: 'var(--ink-3)', kind: 'arrow' },
                ...(lines.length > 0 ? [{ label: lines.length > 1 ? (english ? 'eigenspace of $\\lambda_1$' : 'autoespacio de $\\lambda_1$') : (english ? 'only eigenspace' : 'único autoespacio'), color: LINE1, kind: 'line' as const }] : []),
                ...(lines.length > 1 ? [{ label: english ? 'eigenspace of $\\lambda_2$' : 'autoespacio de $\\lambda_2$', color: LINE2, kind: 'line' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div>
          <Plot
            x={TD.t}
            y={TD.d}
            equal={false}
            height={narrow ? 230 : 290}
            grid="major"
            xStep={2}
            yStep={2}
            margin={{ left: 26, bottom: 22, top: 10, right: 10 }}
            ariaLabel={english ? 'Trace–determinant plane' : 'Plano traza-determinante'}
          >
            <FunctionGraph f={(t) => (t * t) / 4} color="var(--ink-2)" width={1.75} />
            <PlotText at={[0, 3.1]} style={{ fontWeight: 500 }}>
              {english ? 'complex' : 'complejos'}
            </PlotText>
            <PlotText at={[-2.9, 0.8]} style={{ fontWeight: 500 }}>
              {english ? 'real' : 'reales'}
            </PlotText>
            <PlotText at={[0, -2.1]} style={{ fontWeight: 500 }}>
              {english ? 'real, opposite signs' : 'reales, signo opuesto'}
            </PlotText>
            <PlotText at={[3.75, 4.55]} anchor="end" style={{ fontWeight: 500, fontSize: 11 }}>
              δ = τ²/4
            </PlotText>
            <PlotText at={[4, 0]} anchor="end" offset={[-4, -10]} style={{ fontWeight: 600, fontSize: 12 }}>
              τ
            </PlotText>
            <PlotText at={[0, 5]} anchor="start" offset={[6, 8]} style={{ fontWeight: 600, fontSize: 12 }}>
              δ
            </PlotText>
            <PointMark at={clampTD([tau, delta])} color={ROLE.w} r={6} />
          </Plot>
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', lineHeight: 1.4 }}>
            <RichText text={english ? 'Trace ($\\tau$, horizontal) and determinant ($\\delta$, vertical) plane: the point is $\\mat{A}$. On the parabola $\\tau^2 = 4\\delta$ the eigenvalues coincide.' : 'Plano traza ($\\tau$, horizontal) y determinante ($\\delta$, vertical): el punto es $\\mat{A}$. Sobre la parábola $\\tau^2 = 4\\delta$ los dos autovalores coinciden.'} />
          </p>
        </div>
      </div>
    </Widget>
  );
}
