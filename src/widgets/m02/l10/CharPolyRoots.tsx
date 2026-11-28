import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  PointMark,
  Segment,
  Slider,
  Segmented,
  MatrixInput,
  Readout,
  LiveTex,
  Legend,
  ControlGroup,
  Callout,
  RichText,
  ROLE,
  usePlot,
  type Vec2,
} from '@/widgets/kit';
import { charPolyCoeffs, polyEval, polyRoots, cmul, cfmt, num, tn, px, PlotText, ClientOnly, useNarrow, type C } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 3 de m02-l10: raíces del polinomio característico.
  Pregunta: ¿dónde están los autovalores, qué pasa cuando «desaparecen» del eje real y qué se conserva?
  Izquierda: p(λ) = det(A − λI) en la recta real; sus cortes con el eje son los autovalores reales.
  Derecha: el plano complejo con todas las raíces. Al mover una entrada de A, dos raíces reales chocan y salen del
  eje como par conjugado, siempre simétricas respecto al eje real. El centro de masas de las raíces (×) es tr A / n y
  no se mueve al tocar entradas fuera de la diagonal. Lecturas: Σλ frente a tr A y Πλ frente a det A.
*/

type Mode = '2' | '3';
const DEFAULTS: Record<Mode, number[][]> = {
  '2': [
    [2, 1],
    [1, 1],
  ],
  '3': [
    [2, 1, 0],
    [1, 1, 1],
    [0, 1, 0],
  ],
};
const ROOT = ROLE.w;

/** Marca en forma de aspa para el centro de masas. */
function Cross({ at, size = 6 }: { at: Vec2; size?: number }) {
  const { sx, sy } = usePlot();
  const x = px(sx(at[0]));
  const y = px(sy(at[1]));
  return (
    <g stroke="var(--ink)" strokeWidth={2} strokeLinecap="round">
      <line x1={x - size} y1={y - size} x2={x + size} y2={y + size} />
      <line x1={x - size} y1={y + size} x2={x + size} y2={y - size} />
    </g>
  );
}

export default function CharPolyRoots({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [mode, setMode] = useState<Mode>('2');
  const [A, setA] = useState<number[][]>(DEFAULTS['2']);
  const [trail, setTrail] = useState<C[][]>([]);
  const narrow = useNarrow();
  const n = A.length;

  const coeffs = useMemo(() => charPolyCoeffs(A), [A]);
  const roots = useMemo(() => polyRoots(coeffs), [coeffs]);
  const tr = A.reduce((s, r, i) => s + r[i], 0);
  const det = coeffs[0];
  const sum = roots.reduce<C>((s, z) => [s[0] + z[0], s[1] + z[1]], [0, 0]);
  const prod = roots.reduce<C>((s, z) => cmul(s, z), [1, 0]);
  const nComplex = roots.filter((z) => z[1] !== 0).length;
  const center = tr / n;

  const update = (m: number[][]) => {
    setA(m);
    const r = polyRoots(charPolyCoeffs(m));
    setTrail((t) => [...t.slice(-140), r]);
  };
  const changeMode = (m: Mode) => {
    setMode(m);
    setA(DEFAULTS[m]);
    setTrail([]);
  };

  // ventana común para las dos gráficas: centrada en tr/n y con todas las raíces dentro
  const half = useMemo(() => {
    let h = 2.6;
    for (const z of roots) h = Math.max(h, Math.abs(z[0] - center) * 1.3 + 0.4, Math.abs(z[1]) * 1.3 + 0.4);
    return Math.min(h, 8);
  }, [roots, center]);
  const xr: [number, number] = [center - half, center + half];
  const yScale = useMemo(() => {
    let m = 0.5;
    // escala vertical según el tramo central, donde están las raíces (los extremos del cúbico crecen muy deprisa)
    for (let i = 0; i <= 120; i++) {
      const x = center - 0.75 * half + (1.5 * half * i) / 120;
      m = Math.max(m, Math.abs(polyEval(coeffs, x)));
    }
    return Math.min(m, 40);
  }, [coeffs, xr[0], xr[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const polyTex = (() => {
    const t = (x: number) => tn(x, 2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
    if (n === 2) return `p(\\lambda) = \\lambda^2 - ${t(tr)}\\,\\lambda + ${t(det)}`.replace(/\+ -/g, '- ').replace(/- -/g, '+ ');
    return `p(\\lambda) = -\\lambda^3 + ${t(coeffs[2])}\\,\\lambda^2 - ${t(-coeffs[1])}\\,\\lambda + ${t(det)}`.replace(/\+ -/g, '- ').replace(/- -/g, '+ ');
  })();

  const pairNote = nComplex > 0;
  const plotH = narrow ? 230 : 280;

  return (
    <Widget
      locale={locale}
      onReset={() => changeMode(mode)}
      hint={english ? 'Drag the numbers in $\\mat{A}$ horizontally or use the $a_{21}$ slider, and follow the roots’ trail.' : 'Arrastra horizontalmente los números de $\\mat{A}$ o usa el deslizador de $a_{21}$, y sigue el rastro de las raíces.'}
      controls={
        <>
          <Segmented
            label={english ? 'Size' : 'Tamaño'}
            value={mode}
            options={[
              { value: '2', label: '2 × 2' },
              { value: '3', label: '3 × 3' },
            ]}
            onChange={changeMode}
          />
          <ControlGroup title={english ? 'Matrix A' : 'Matriz A'}>
            <ClientOnly minHeight={n * 32}>
              <MatrixInput value={A} onChange={update} step={0.05} name="A" columnColors={[ROLE.e1, ROLE.e2, ROLE.e3].slice(0, n)} />
            </ClientOnly>
          </ControlGroup>
          <Slider
            label="$a_{21}$"
            value={A[1][0]}
            min={-3}
            max={3}
            step={0.01}
            onChange={(v) => {
              const m = A.map((r) => [...r]);
              m[1][0] = v;
              update(m);
            }}
            format={(v) => num(v, 2)}
          />
        </>
      }
      readouts={
        <>
          <LiveTex tex={polyTex} />
          {roots.map((z, i) => (
            <Readout key={i} label={`$\\lambda_${i + 1}$`} value={cfmt(z, 3)} />
          ))}
          <Readout label="$\sum_i \lambda_i$" value={cfmt(sum, 3)} />
          <Readout label="$\tr\mat{A}$" value={num(tr, 3)} emphasis />
          <Readout label="$\prod_i \lambda_i$" value={cfmt(prod, 3)} />
          <Readout label="$\det\mat{A}$" value={num(det, 3)} emphasis />
          {pairNote && (
            <Callout tone="info">
              <RichText text={english ? 'A conjugate pair $a \\pm bi$: its sum $2a$ and product $a^2 + b^2$ are real, so trace and determinant remain real.' : 'Un par conjugado $a \\pm bi$: su suma $2a$ y su producto $a^2 + b^2$ son reales, por eso traza y determinante siguen siéndolo.'} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' }}>
            <RichText text={english ? '$p(\\lambda) = \\det(\\mat{A} - \\lambda\\mat{I})$ on the real line' : '$p(\\lambda) = \\det(\\mat{A} - \\lambda\\mat{I})$ en la recta real'} />
          </div>
          <Plot x={xr} y={[-yScale * 1.1, yScale * 1.1]} equal={false} height={plotH} grid="major" margin={{ left: 36, bottom: 26, top: 8, right: 8 }} ariaLabel={english ? 'Characteristic polynomial graph' : 'Gráfica del polinomio característico'}>
            <FunctionGraph f={(x) => polyEval(coeffs, x)} color={ROLE.u} width={2.25} />
            {roots
              .filter((z) => z[1] !== 0 && z[1] > 0)
              .map((z, i) => (
                <g key={`c${i}`}>
                  <Segment from={[z[0], -yScale * 1.1]} to={[z[0], yScale * 1.1]} color="var(--ink-3)" width={1} dashed />
                  <PointMark at={[z[0], 0]} color={ROOT} r={5} hollow />
                </g>
              ))}
            {roots
              .filter((z) => z[1] === 0)
              .map((z, i) => (
                <PointMark key={`r${i}`} at={[z[0], 0]} color={ROOT} r={5.5} />
              ))}
          </Plot>
        </div>
        <div>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' }}>{english ? 'Roots in the complex plane' : 'Raíces en el plano complejo'}</div>
          <Plot x={xr} y={[-half * 0.9, half * 0.9]} height={plotH} grid="major" margin={{ left: 26, bottom: 22, top: 8, right: 8 }} ariaLabel={english ? 'Roots in the complex plane' : 'Raíces en el plano complejo'}>
            <TrailDots trail={trail} />
            {roots
              .filter((z) => z[1] > 0)
              .map((z, i) => (
                <Segment key={`p${i}`} from={[z[0], z[1]]} to={[z[0], -z[1]]} color="var(--ink-3)" width={1.25} dashed />
              ))}
            <Cross at={[center, 0]} />
            {roots.map((z, i) => (
              <PointMark key={i} at={[z[0], z[1]]} color={ROOT} r={6} />
            ))}
            <PlotText at={[xr[1], half * 0.9]} anchor="end" offset={[-6, 10]} style={{ fontWeight: 500 }}>
              Im
            </PlotText>
            <PlotText at={[xr[1], 0]} anchor="end" offset={[-6, -10]} style={{ fontWeight: 500 }}>
              Re
            </PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'eigenvalue (root of $p$); hollow on the left: real part of a complex pair' : 'autovalor (raíz de $p$); hueco a la izquierda: parte real de un par complejo', color: ROOT, kind: 'dot' },
            { label: english ? 'trail as $\\mat{A}$ changes' : 'rastro al mover $\\mat{A}$', color: 'var(--ink-3)', kind: 'dot' },
            { label: english ? 'cross: center $\\tr\\mat{A}/n$' : 'aspa: centro $\\tr\\mat{A}/n$', color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}

function TrailDots({ trail }: { trail: C[][] }) {
  const { sx, sy } = usePlot();
  return (
    <g fill="var(--ink-3)">
      {trail.map((rs, k) =>
        rs.map((z, i) => <circle key={`${k}-${i}`} cx={px(sx(z[0]))} cy={px(sy(z[1]))} r={1.8} opacity={0.25 + (0.45 * (k + 1)) / trail.length} />),
      )}
    </g>
  );
}
