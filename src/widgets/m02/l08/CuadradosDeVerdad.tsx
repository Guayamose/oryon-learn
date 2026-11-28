import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Segment,
  InfiniteLine,
  Polygon,
  PointMark,
  Contours,
  Slider,
  Toggle,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  ROLE,
  fmt,
  type Vec2,
} from '@/widgets/kit';
import { fitLine, fitLineL1, sse, useElementWidth, animate01, chipStyle } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Cuadrados de verdad.
  Pregunta: ¿qué recta hace mínima la suma de los cuadrados de los residuos, y qué pasa con un atípico?
  Cada residuo vertical r_i = y_i − (C + D t_i) se dibuja como un cuadrado real de lado |r_i| (el plano tiene
  escala 1:1). El usuario ajusta C y D a mano, en el plano de los datos o en el de los parámetros, donde la suma
  de áreas es una cuadrática con curvas de nivel elípticas. Las lecturas muestran Σ r_i y Σ t_i r_i, que se
  anulan a la vez en el óptimo: son las ecuaciones normales.
*/

const PTS0: Vec2[] = [
  [0.6, 1.3],
  [1.5, 1.4],
  [2.3, 2.4],
  [3.2, 2.1],
  [4.1, 3.3],
  [5.1, 3.0],
];
const C0 = 2.3;
const D0 = 0;
const XD: [number, number] = [-0.45, 6.4];
const YD: [number, number] = [-0.45, 4.6];
const CR: [number, number] = [-1, 4];
const DR: [number, number] = [-0.6, 1.2];

const clampC = (c: number) => Math.max(CR[0], Math.min(CR[1], c));
const clampD = (d: number) => Math.max(DR[0], Math.min(DR[1], d));

export default function CuadradosDeVerdad({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [pts, setPts] = useState<Vec2[]>(PTS0);
  const [C, setC] = useState(C0);
  const [D, setD] = useState(D0);
  const [revealed, setRevealed] = useState(false);
  const [showOpt, setShowOpt] = useState(false);
  const [showL1, setShowL1] = useState(false);
  const [wrapRef, wrapW] = useElementWidth<HTMLDivElement>();
  const twoCols = wrapW >= 620;
  const stopAnim = useRef<null | (() => void)>(null);
  useEffect(() => () => stopAnim.current?.(), []);

  const opt = useMemo(() => fitLine(pts), [pts]);
  const l1 = useMemo(() => (showL1 ? fitLineL1(pts) : null), [pts, showL1]);
  const f = useMemo(() => (c: number, d: number) => sse(pts, c, d), [pts]);
  const fMin = opt ? f(opt.C, opt.D) : NaN;
  const area = f(C, D);
  const res = pts.map(([t, y]) => y - C - D * t);
  const sumR = res.reduce((s, r) => s + r, 0);
  const sumTR = res.reduce((s, r, i) => s + r * pts[i][0], 0);
  const sq = res.map((r) => r * r);
  const share = area > 1e-12 ? Math.max(...sq) / area : 0;
  const nearMin = opt !== null && area <= fMin * 1.005 + 1e-9;
  // niveles: f_min + c k², espaciados como los semiejes de las elipses
  const levels = useMemo(() => Array.from({ length: 14 }, (_, k) => fMin + 0.12 * (k + 1) ** 2), [fMin]);

  const stop = () => stopAnim.current?.();
  const goOpt = () => {
    if (!opt) return;
    stop();
    setRevealed(true);
    const c0 = C;
    const d0 = D;
    stopAnim.current = animate01(900, (k) => {
      setC(c0 + (opt.C - c0) * k);
      setD(d0 + (opt.D - d0) * k);
    });
  };
  const reset = () => {
    stop();
    setPts(PTS0);
    setC(C0);
    setD(D0);
    setRevealed(false);
    setShowOpt(false);
    setShowL1(false);
  };
  const outlier = () => {
    stop();
    setPts((cur) => cur.map((p, i) => (i === 5 ? ([5.1, 0.2] as Vec2) : p)));
  };

  const squareOf = (i: number): Vec2[] => {
    const [t, y] = pts[i];
    const yh = C + D * t;
    const r = Math.abs(y - yh);
    const sgn = t + r > XD[1] - 0.05 ? -1 : 1;
    return [
      [t, yh],
      [t, y],
      [t + sgn * r, y],
      [t + sgn * r, yh],
    ];
  };

  // mismo alto que el plano de los datos (escala 1:1, márgenes de 8 px) cuando están lado a lado
  const colW = ((wrapW - 14) * 1.45) / 2.45;
  const plotH = twoCols ? Math.round((colW - 16) * ((YD[1] - YD[0]) / (XD[1] - XD[0])) + 16) : 300;

  const legendItems = [
    { label: english ? 'data $(t_i, y_i)$' : 'datos $(t_i, y_i)$', color: ROLE.data, kind: 'dot' as const },
    { label: english ? 'your line $y = C + Dt$' : 'tu recta $y = C + Dt$', color: 'var(--ink)', kind: 'line' as const },
    { label: english ? 'squares $r_i^2$' : 'cuadrados $r_i^2$', color: ROLE.v, kind: 'area' as const },
    ...(showOpt ? [{ label: english ? 'least-squares line' : 'recta de mínimos cuadrados', color: ROLE.w, kind: 'dash' as const }] : []),
    ...(showL1 ? [{ label: english ? 'minimum $\\sum_i \\abs{r_i}$ line' : 'recta de mínima $\\sum_i \\abs{r_i}$', color: 'var(--viz-7)', kind: 'dash' as const }] : []),
  ];

  return (
    <Widget
      layout="bottom"
      locale={locale}
      hint={english ? 'Adjust $C$ and $D$ with the sliders or by dragging the point in the right panel; drag the data too. Then click “Go to optimum”.' : 'Ajusta $C$ y $D$ con los deslizadores o arrastrando el punto del panel derecho; arrastra también los datos. Después pulsa «Ir al óptimo».'}
      onReset={reset}
      controls={
        <>
          <Slider label={english ? 'Intercept $C$' : 'Ordenada en el origen $C$'} value={C} min={CR[0]} max={CR[1]} step={0.01} onChange={(v) => { stop(); setC(v); }} format={(v) => fmt(v, 2)} />
          <Slider label={english ? 'Slope $D$' : 'Pendiente $D$'} value={D} min={DR[0]} max={DR[1]} step={0.005} onChange={(v) => { stop(); setD(v); }} format={(v) => fmt(v, 3)} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Button variant="primary" onClick={goOpt} disabled={!opt || nearMin}>
              {english ? 'Go to optimum' : 'Ir al óptimo'}
            </Button>
            <button type="button" style={chipStyle} onClick={outlier}>
              {english ? 'Create an outlier' : 'Crear un atípico'}
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Toggle label={english ? 'Show the optimal line' : 'Ver la recta óptima'} checked={showOpt} onChange={(v) => { setShowOpt(v); if (v) setRevealed(true); }} />
            <Toggle label={english ? 'Compare with the $\\ell_1$ line' : 'Comparar con la recta $\\ell_1$'} checked={showL1} onChange={setShowL1} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Total area $\\sum_i r_i^2$' : 'Área total $\\sum_i r_i^2$'} value={fmt(area, 3)} emphasis color={ROLE.v} />
          <Readout label={english ? 'Minimum possible' : 'Mínimo posible'} value={revealed && opt ? fmt(fMin, 3) : '?'} />
          <Readout label="$\sum_i r_i$" value={fmt(sumR, 3)} />
          <Readout label="$\sum_i t_i r_i$" value={fmt(sumTR, 3)} />
          <Readout label={english ? 'Largest square' : 'Cuadrado mayor'} value={`${fmt(100 * share, 0)} % ${english ? 'of the area' : 'del área'}`} />
          {l1 && <Readout label={english ? '$\\ell_1$ line' : 'Recta $\\ell_1$'} value={`C = ${fmt(l1.C, 2)}, D = ${fmt(l1.D, 3)}`} />}
          <div style={{ flexBasis: '100%' }}>
            {!opt ? (
              <Callout tone="warn">
                <RichText text={english ? 'All points have the same $t$: the two columns of $\\mat{A}$ are parallel and the optimal line is not unique.' : 'Todos los puntos tienen la misma $t$: las dos columnas de $\\mat{A}$ son paralelas y la recta óptima no es única.'} />
              </Callout>
            ) : nearMin ? (
              <Callout tone="good">
                <RichText text={english ? 'Minimum. Both $\\sum_i r_i = 0$ and $\\sum_i t_i r_i = 0$: these are the normal equations $\\mat{A}\\T\\vb{r} = \\vb{0}$ written component by component.' : 'Mínimo. A la vez $\\sum_i r_i = 0$ y $\\sum_i t_i r_i = 0$: son las dos ecuaciones normales $\\mat{A}\\T\\vb{r} = \\vb{0}$ escritas componente a componente.'} />
              </Callout>
            ) : share > 0.6 ? (
              <Callout tone="warn">
                <RichText text={english ? `One square accounts for ${fmt(100 * share, 0)} % of the area: squaring gives a large residual disproportionate weight and pulls the line toward it.` : `Un solo cuadrado es el ${fmt(100 * share, 0)} % del área: al elevar al cuadrado, un residuo grande pesa desproporcionadamente y arrastra la recta hacia él.`} />
              </Callout>
            ) : (
              <Callout tone="info">
                <RichText text={english ? 'If the sums $\\sum_i r_i$ and $\\sum_i t_i r_i$ are not zero, the line can still be improved: apart from the factor $-2$, they are the two components of the area gradient.' : 'Si las dos sumas $\\sum_i r_i$ y $\\sum_i t_i r_i$ no son cero, la recta todavía se puede mejorar: son, salvo el factor $-2$, las dos componentes del gradiente del área.'} />
              </Callout>
            )}
          </div>
        </>
      }
    >
      <div style={{ padding: '2px 4px 8px' }}>
        <Legend items={legendItems} />
      </div>
      <div ref={wrapRef} style={{ display: 'grid', gridTemplateColumns: twoCols ? 'minmax(0, 1.45fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: twoCols ? 14 : 10, alignItems: 'start' }}>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, margin: '0 0 4px 6px' }}>
            <RichText text={english ? 'The data and the line: $(t, y)$ plane' : 'Los datos y la recta: plano $(t, y)$'} />
          </div>
          <Plot x={XD} y={YD} xLabel="t" yLabel="y" ariaLabel={english ? 'Data, line, and residual squares' : 'Datos, recta y cuadrados de los residuos'}>
            {pts.map((_, i) => (
              <Polygon key={`sq${i}`} points={squareOf(i)} fill="var(--viz-8)" fillOpacity={0.13} stroke="var(--viz-8)" width={1} />
            ))}
            {showL1 && l1 && <InfiniteLine point={[0, l1.C]} direction={[1, l1.D]} color="var(--viz-7)" width={2} dashed />}
            {showOpt && opt && <InfiniteLine point={[0, opt.C]} direction={[1, opt.D]} color={ROLE.w} width={2.25} dashed />}
            <InfiniteLine point={[0, C]} direction={[1, D]} color="var(--ink)" width={2} />
            {pts.map(([t, y], i) => (
              <Segment key={`r${i}`} from={[t, C + D * t]} to={[t, y]} color="var(--viz-8)" width={2} />
            ))}
            {pts.map((p, i) => (
              <Draggable
                key={`p${i}`}
                value={p}
                onChange={(q) => setPts((cur) => cur.map((c, j) => (j === i ? ([Math.max(0.1, Math.min(6.2, q[0])), Math.max(-0.3, Math.min(4.5, q[1]))] as Vec2) : c)))}
                color={ROLE.data}
                r={6}
                snap={0.05}
                name={`${english ? 'data point' : 'dato'} ${i + 1}`}
              />
            ))}
          </Plot>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, margin: '0 0 4px 6px' }}>
            <RichText text={english ? 'The parameters: $(C, D)$ plane and area contours' : 'Los parámetros: plano $(C, D)$ y curvas de nivel del área'} />
          </div>
          <Plot x={CR} y={DR} equal={false} height={plotH} xLabel="C" yLabel="D" ariaLabel={english ? 'Sum-of-squares contours in parameter space' : 'Curvas de nivel de la suma de cuadrados en el plano de parámetros'}>
            {opt && <Contours f={f} levels={levels} color={(_, i) => `color-mix(in srgb, var(--viz-8) ${Math.max(18, 70 - i * 4)}%, var(--viz-grid))`} width={1.1} />}
            {revealed && opt && <PointMark at={[opt.C, opt.D]} color={ROLE.w} r={5} label="(\hat C, \hat D)" labelOffset={[26, -14]} />}
            {showL1 && l1 && <PointMark at={[l1.C, l1.D]} color="var(--viz-7)" r={4.5} hollow />}
            <Draggable
              value={[C, D]}
              onChange={(q) => {
                stop();
                setC(clampC(q[0]));
                setD(clampD(q[1]));
              }}
              color="var(--ink)"
              r={6.5}
              label="(C, D)"
              labelOffset={[-30, -14]}
              name={english ? 'parameters C and D' : 'parámetros C y D'}
            />
          </Plot>
        </div>
      </div>
    </Widget>
  );
}
