import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Region, Polygon, Draggable, Slider, Segmented, Select, Toggle, ControlGroup, Readout, Callout, RichText, Legend, usePlot, type Vec2 } from '@/widgets/kit';
import { ZONE_CASES, accepts, sci, pow10, r2, useNarrow, PlotText, type ZoneCase } from './lib';

/*
  Interactivo 1 de m00-l08: la zona de aceptación de assert_allclose.
  Pregunta: ¿qué pareja (rtol, atol) acepta el redondeo y rechaza los bugs?
  Vista «Casos reales»: plano log-log (|valor esperado|, |obtenido − esperado|) con trece resultados reales calculados con
  NumPy en float32 y float64 (ocho correctos, cinco con bugs). La región aceptada es la que queda bajo la curva
  atol + rtol·|d|: horizontal (atol) cerca de cero y con pendiente 1 (rtol) para valores grandes. Los valores que
  deberían ser 0 viven en su propia columna, a la izquierda, donde solo cuenta atol.
  Vista «Geometría»: el plano (esperado, obtenido) con la diagonal enderezada: una banda de semiancho atol y un cono de
  pendiente rtol que se cierra en d = 0. Se arrastra un resultado de prueba.
*/

type View = 'cases' | 'geo';
type DType = 'float32' | 'float64';

const PRESETS = {
  allclose: { label: 'assert_allclose: 1e−7, 0', rtol: 1e-7, atol: 0 },
  isclose: { label: 'np.isclose: 1e−5, 1e−8', rtol: 1e-5, atol: 1e-8 },
  torch32: { label: 'torch float32: 1.3e−6, 1e−5', rtol: 1.3e-6, atol: 1e-5 },
  torch64: { label: 'torch float64: 1e−7, 1e−7', rtol: 1e-7, atol: 1e-7 },
  lax: { label: 'Demasiado laxa: 1e−2, 1e−2', rtol: 1e-2, atol: 1e-2 },
} as const;
type PresetKey = keyof typeof PRESETS | 'custom';

const ATOL_ZERO = -20; // en el deslizador: log10(atol) = −20 significa atol = 0
const X0 = -13; // columna de los valores esperados que valen 0
const XMIN = -15.6;
const XMAX = 4.5;
const YMIN = -29.6; // fondo del gráfico: deja una fila para el título del eje horizontal
const YBOT = -28; // fila de las marcas del eje horizontal
const YMAX = 0.8;
const YFLOOR = -26.8; // error exactamente 0

const C_ROUND = 'var(--viz-1)';
const C_BUG = 'var(--viz-8)';
const C_ZONE = 'var(--viz-3)';
const C_CONE = 'var(--viz-2)';

/** posición de cada caso en el plano log-log */
const pos = (c: ZoneCase): Vec2 => [c.d === 0 ? X0 : Math.log10(Math.abs(c.d)), c.e === 0 ? YFLOOR : Math.log10(Math.abs(c.e))];

/** desplazamientos de las etiquetas (px) para que no se pisen */
const LABEL_OFF: Record<string, { dx: number; dy: number; anchor: 'start' | 'end' | 'middle' }> = {
  sum: { dx: 0, dy: 15, anchor: 'middle' },
  dot: { dx: 9, dy: -2, anchor: 'start' },
  lse: { dx: 9, dy: 9, anchor: 'start' },
  pmin: { dx: 9, dy: 0, anchor: 'start' },
  sinpi: { dx: 9, dy: 0, anchor: 'start' },
  cmean: { dx: 9, dy: 0, anchor: 'start' },
  var: { dx: -9, dy: -6, anchor: 'end' },
  explog: { dx: 9, dy: 0, anchor: 'start' },
  ddof: { dx: -9, dy: 0, anchor: 'end' },
  pdf: { dx: 9, dy: -1, anchor: 'start' },
  axis: { dx: -9, dy: -2, anchor: 'end' },
  off1: { dx: 9, dy: 1, anchor: 'start' },
  last: { dx: -9, dy: 2, anchor: 'end' },
};

/** Marcador de un caso: círculo (redondeo) o rombo (bug); relleno si se acepta, hueco si se rechaza. */
function CaseMark({ c, ok, selected, onSelect, narrow, locale }: { c: ZoneCase; ok: boolean; selected: boolean; onSelect: () => void; narrow: boolean; locale: Locale }) {
  const { sx, sy } = usePlot();
  const [x, y] = pos(c);
  const px = r2(sx(x));
  const py = r2(sy(y));
  const color = c.kind === 'r' ? C_ROUND : C_BUG;
  const wrong = c.kind === 'r' ? !ok : ok;
  const r = selected ? 7.5 : 6;
  const lo = LABEL_OFF[c.id];
  return (
    <g onClick={onSelect} style={{ cursor: 'pointer' }} role="button" aria-label={`${locale === "en" ? (english[c.label] ?? c.label) : c.label}: ${locale === "en" ? (ok ? "accepted" : "rejected") : (ok ? "aceptado" : "rechazado")}`}>
      <title>{locale === "en" ? (english[c.label] ?? c.label) : c.label}</title>
      <circle cx={px} cy={py} r={14} fill="transparent" />
      {wrong && <circle cx={px} cy={py} r={r + 5} fill="none" stroke="var(--status-warning)" strokeWidth={1.6} strokeDasharray="3 2.5" />}
      {c.kind === 'r' ? (
        <circle cx={px} cy={py} r={r} fill={ok ? color : 'var(--viz-surface)'} stroke={color} strokeWidth={2.2} />
      ) : (
        <polygon points={`${px},${r2(py - r - 1)} ${r2(px + r + 1)},${py} ${px},${r2(py + r + 1)} ${r2(px - r - 1)},${py}`} fill={ok ? color : 'var(--viz-surface)'} stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
      )}
      {(!narrow || selected || wrong) && (
        <text
          x={r2(px + lo.dx)}
          y={r2(py + lo.dy)}
          textAnchor={lo.anchor}
          dominantBaseline="middle"
          style={{ fill: selected ? 'var(--ink)' : 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: 11, fontWeight: selected ? 700 : 550, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' }}
        >
          {locale === "en" ? (english[c.short] ?? c.short) : c.short}
        </text>
      )}
    </g>
  );
}

function CasesPlot({ cases, rtol, atol, sel, setSel, narrow, locale }: { cases: ZoneCase[]; rtol: number; atol: number; sel: string; setSel: (s: string) => void; narrow: boolean; locale: Locale }) {
  const thr = (x: number) => {
    const t = atol + rtol * 10 ** x;
    return t > 0 ? Math.min(YMAX + 1, Math.max(YMIN - 1, Math.log10(t))) : YMIN - 1;
  };
  const yZero = atol > 0 ? Math.max(YMIN - 1, Math.min(YMAX + 1, Math.log10(atol))) : YMIN - 1;
  const xBreak = -12.1;
  const knee = atol > 0 && rtol > 0 ? Math.log10(atol / rtol) : null;
  return (
    <Plot x={[XMIN, XMAX]} y={[YMIN, YMAX]} equal={false} height={narrow ? 340 : 430} grid={false} axes={false} ticks={false} margin={{ top: 6, bottom: 4, left: 4, right: 6 }} ariaLabel={locale === 'en' ? 'Error versus expected value on a logarithmic scale, with assert_allclose acceptance region' : 'Error frente a valor esperado, en escala logarítmica, con la región que acepta assert_allclose'}>
      {/* rejilla */}
      {[-25, -20, -15, -10, -5, 0].map((y) => (
        <g key={`gy${y}`}>
          <Segment from={[-13.8, y]} to={[XMAX, y]} color="var(--viz-grid)" width={1} />
          <PlotText at={[XMIN, y]} anchor="start" offset={[2, 0]} style={{ fontSize: 10.5, fontWeight: 400, fill: 'var(--viz-text)' }}>
            {pow10(y)}
          </PlotText>
        </g>
      ))}
      {[-12, -9, -6, -3, 0, 3].map((x) => (
        <g key={`gx${x}`}>
          <Segment from={[x, YBOT + 0.9]} to={[x, YMAX]} color="var(--viz-grid)" width={1} />
          {!(narrow && x === -12) && (
            <PlotText at={[x, YBOT]} offset={[0, -6]} style={{ fontSize: 10.5, fontWeight: 400, fill: 'var(--viz-text)' }}>
              {pow10(x)}
            </PlotText>
          )}
        </g>
      ))}
      <PlotText at={[X0, YBOT]} offset={[0, -6]} style={{ fontSize: 10.5, fontWeight: 700, fill: 'var(--viz-text)' }}>
        0
      </PlotText>
      {/* títulos de los ejes */}
      <PlotText at={[XMIN, 0]} anchor="start" offset={[30, 0]} style={{ fontSize: 11, fontWeight: 650, fill: 'var(--ink-2)' }}>
        ↑ error |a − d|
      </PlotText>
      <PlotText at={[XMAX, YMIN]} anchor="end" offset={[-2, -6]} style={{ fontSize: 11, fontWeight: 650, fill: 'var(--ink-2)' }}>
        {locale === 'en' ? 'expected value |d| →' : 'valor esperado |d| →'}
      </PlotText>
      <Segment from={[xBreak, YBOT + 0.9]} to={[xBreak, YMAX]} color="var(--viz-axis)" width={1} dashed />
      <Segment from={[-13.8, YFLOOR + 0.55]} to={[XMAX, YFLOOR + 0.55]} color="var(--viz-axis)" width={1} dashed opacity={0.6} />
      {/* fila de los errores exactamente nulos, como la columna de los valores esperados nulos */}
      <PlotText at={[XMIN, YFLOOR]} anchor="start" offset={[2, 0]} style={{ fontSize: 10.5, fontWeight: 700, fill: 'var(--viz-text)' }}>
        0
      </PlotText>
      {/* región aceptada */}
      <Region f={thr} g={() => YBOT} a={-12} b={XMAX} color={C_ZONE} opacity={0.2} samples={240} />
      {atol > 0 && <Region f={() => yZero} g={() => YBOT} a={X0 - 0.75} b={X0 + 0.75} color={C_ZONE} opacity={0.2} samples={2} />}
      {/* frontera, con sus dos regímenes */}
      {(() => {
        const pts: Vec2[] = [];
        for (let i = 0; i <= 240; i++) {
          const x = -12 + ((XMAX + 12) * i) / 240;
          pts.push([x, thr(x)]);
        }
        return (
          <g>
            {pts.slice(1).map((p, i) => (
              <Segment key={i} from={pts[i]} to={p} color="var(--viz-3)" width={2.2} />
            ))}
          </g>
        );
      })()}
      {atol > 0 && <Segment from={[X0 - 0.75, yZero]} to={[X0 + 0.75, yZero]} color="var(--viz-3)" width={2.2} />}
      {knee !== null && knee > -12 && knee < XMAX - 0.5 && (
        <PlotText at={[knee, thr(knee)]} anchor="start" offset={[6, -12]} style={{ fontSize: 10.5, fontWeight: 600, fill: 'var(--viz-3)' }}>
          |d| = atol/rtol
        </PlotText>
      )}
      {cases.map((c) => (
        <CaseMark locale={locale} key={c.id} c={c} ok={accepts(c.d, c.e, rtol, atol)} selected={sel === c.id} onSelect={() => setSel(c.id)} narrow={narrow} />
      ))}
    </Plot>
  );
}

/** Vista geométrica: banda (atol) más cono (rtol) en el plano (d, a − d) o en el plano (d, a). */
function GeoPlot({ rtol, atol, straight, probe, setProbe, narrow, locale }: { rtol: number; atol: number; straight: boolean; probe: Vec2; setProbe: (p: Vec2) => void; narrow: boolean; locale: Locale }) {
  const D = 10;
  const T = (d: number) => atol + rtol * Math.abs(d);
  const Y = straight ? Math.max(1.6 * T(D), 1e-300) : D;
  const toPlot = (p: Vec2): Vec2 => (straight ? [p[0], p[1] * Y] : [p[0], p[0] + p[1] * Y]);
  // en la vista sin enderezar, la sonda vive en coordenadas absolutas (d, a)
  const pt: Vec2 = straight ? toPlot(probe) : [probe[0], probe[1]];
  const edge = (s: number, d: number): Vec2 => (straight ? [d, s * T(d)] : [d, d + s * T(d)]);
  const region: Vec2[] = [edge(1, -D), edge(1, 0), edge(1, D), edge(-1, D), edge(-1, 0), edge(-1, -D)];
  const band: Vec2[] = straight ? [[-D, atol], [D, atol], [D, -atol], [-D, -atol]] : [[-D, -D + atol], [D, D + atol], [D, D - atol], [-D, -D - atol]];
  const cone: Vec2[] = straight ? [[-D, rtol * D], [0, 0], [D, rtol * D], [D, -rtol * D], [0, 0], [-D, -rtol * D]] : [[-D, -D + rtol * D], [0, 0], [D, D + rtol * D], [D, D - rtol * D], [0, 0], [-D, -D - rtol * D]];
  const yTicks = straight ? [-Y / 1.6, 0, Y / 1.6] : [-10, -5, 0, 5, 10];
  return (
    <Plot x={[-D - (narrow ? 4.8 : 2.6), D + 0.4]} y={[-Y * 1.04, Y * 1.04]} equal={false} height={narrow ? 300 : 380} grid={false} axes={false} ticks={false} margin={{ top: 6, bottom: 6, left: 4, right: 6 }} ariaLabel={locale === 'en' ? 'Acceptance region in expected-value and error plane' : 'Región aceptada en el plano del valor esperado y el error'}>
      {[-10, -5, 0, 5, 10].map((x) => (
        <g key={`vx${x}`}>
          <Segment from={[x, -Y]} to={[x, Y]} color="var(--viz-grid)" width={1} />
          <PlotText at={[x, -Y * 1.04]} offset={[0, -7]} style={{ fontSize: 10.5, fontWeight: 400, fill: 'var(--viz-text)' }}>
            {x === 0 ? 'd = 0' : String(x).replace('-', '−')}
          </PlotText>
        </g>
      ))}
      {yTicks.map((y, i) => (
        <g key={`hy${i}`}>
          <Segment from={[-D, y]} to={[D, y]} color={y === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={1} />
          <PlotText at={[-D, y]} anchor="end" offset={[-4, 0]} style={{ fontSize: 10.5, fontWeight: 400, fill: 'var(--viz-text)' }}>
            {sci(y, 1)}
          </PlotText>
        </g>
      ))}
      {!straight && <Segment from={[-D, -D]} to={[D, D]} color="var(--ink-3)" width={1} dashed />}
      <Polygon points={band} fill={C_ZONE} fillOpacity={0.14} width={0} stroke="none" />
      <Polygon points={cone} fill={C_CONE} fillOpacity={0.16} width={0} stroke="none" />
      <Polygon points={region} fill="none" fillOpacity={0} stroke="var(--ink-2)" width={1.6} />
      <Draggable
        value={pt}
        onChange={(p) => {
          const d = Math.max(-D, Math.min(D, p[0]));
          if (straight) setProbe([d, Math.max(-1.5, Math.min(1.5, p[1] / Y))]);
          else setProbe([d, Math.max(-D, Math.min(D, p[1]))]);
        }}
        color={accepts(probe[0], straight ? probe[1] * Y : probe[1] - probe[0], rtol, atol) ? C_ROUND : C_BUG}
        r={7}
        name={locale === 'en' ? 'test result' : 'resultado de prueba'}
      />
    </Plot>
  );
}

export default function ToleranceZone({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const narrow = useNarrow();
  const [view, setView] = useState<View>('cases');
  const [dtype, setDtype] = useState<DType>('float32');
  const [preset, setPreset] = useState<PresetKey>('allclose');
  const [lr, setLr] = useState(-7);
  const [la, setLa] = useState(ATOL_ZERO);
  const [sel, setSel] = useState('sinpi');
  const [straight, setStraight] = useState(true);
  const [probe, setProbe] = useState<Vec2>([6, 0.7]);
  const [probePlane, setProbePlane] = useState<Vec2>([6, 6.6]);

  const rtol = 10 ** lr;
  const atol = la <= ATOL_ZERO + 1e-9 ? 0 : 10 ** la;
  const cases = ZONE_CASES[dtype];
  const okR = cases.filter((c) => c.kind === 'r' && accepts(c.d, c.e, rtol, atol)).length;
  const nR = cases.filter((c) => c.kind === 'r').length;
  const rejB = cases.filter((c) => c.kind === 'b' && !accepts(c.d, c.e, rtol, atol)).length;
  const nB = cases.filter((c) => c.kind === 'b').length;
  const cur = cases.find((c) => c.id === sel) ?? cases[0];

  const applyPreset = (k: PresetKey) => {
    setPreset(k);
    if (k === 'custom') return;
    setLr(Math.log10(PRESETS[k].rtol));
    setLa(PRESETS[k].atol === 0 ? ATOL_ZERO : Math.log10(PRESETS[k].atol));
  };

  const status = useMemo(() => {
    const acc = (id: string) => {
      const c = cases.find((x) => x.id === id)!;
      return accepts(c.d, c.e, rtol, atol);
    };
    const zeroRejected = ['sinpi', 'cmean'].filter((id) => !acc(id));
    const roundRejected = cases.filter((c) => c.kind === 'r' && c.d !== 0 && !acc(c.id));
    const bugsIn = cases.filter((c) => c.kind === 'b' && acc(c.id));
    if (zeroRejected.length && atol === 0)
      return { tone: 'warn' as const, text: tr("Con $\\texttt{atol} = 0$, un resultado que debería valer 0 solo pasa si es exactamente 0: allí $\\texttt{rtol}\\cdot\\abs{d} = 0$. El redondeo de $\\sin\\pi$ no tiene arreglo sin tolerancia absoluta.") };
    if (zeroRejected.length) return { tone: 'warn' as const, text: en ? `$\\texttt{atol} = ${sci(atol).replace('·', '\\cdot ')}$ does not cover rounding of values that should be 0. Rounding is on the order of $u$ times the data scale, not the result.` : `$\\texttt{atol} = ${sci(atol).replace('·', '\\cdot ')}$ no cubre el redondeo de los valores que deberían ser 0. Ese redondeo es del orden de $u$ por la escala de los datos, no del resultado.` };
    if (roundRejected.length) return { tone: 'warn' as const, text: en ? `False alarm: “${tr(roundRejected[0].short)}” is a correct calculation and is rejected. Tolerance is stricter than ${dtype} rounding.` : `Falsa alarma: «${roundRejected[0].short}» es un cálculo correcto y se rechaza. La tolerancia es más estricta que el redondeo de ${dtype}.` };
    if (bugsIn.some((c) => c.id === 'pdf') && atol >= 9e-9)
      return { tone: 'warn' as const, text: en ? `Density without $1/\\sqrt{2\\pi}$ is wrong by 151% and passes: its error, $9\\cdot 10^{-9}$, fits within $\\texttt{atol}$. $\\texttt{atol}$ has the quantity's units: $10^{-8}$ is not “small” for a number of size $10^{-8}$.` : `La densidad sin $1/\\sqrt{2\\pi}$ se equivoca en un 151 % y pasa: su error, $9\\cdot 10^{-9}$, cabe en $\\texttt{atol}$. $\\texttt{atol}$ tiene las unidades de la magnitud: $10^{-8}$ no es «pequeño» para un número de tamaño $10^{-8}$.` };
    if (bugsIn.length) return { tone: 'warn' as const, text: en ? `Tolerance is too loose: bug “${tr(bugsIn[0].short)}” (relative error ${sci(Math.abs(bugsIn[0].e / bugsIn[0].d), 1)}) passes the test.` : `Tolerancia demasiado laxa: el bug «${bugsIn[0].short}» (error relativo ${sci(Math.abs(bugsIn[0].e / bugsIn[0].d), 1)}) pasa el test.` };
    return { tone: 'good' as const, text: tr("Esta pareja acepta todo el redondeo y rechaza los cinco bugs.") };
  }, [cases, rtol, atol, dtype, locale]);

  const infeasible32 = dtype === 'float32' && view === 'cases';

  // vista geométrica
  const Yg = 1.6 * (atol + rtol * 10);
  const gd = straight ? probe[0] : probePlane[0];
  const ge = straight ? probe[1] * Yg : probePlane[1] - probePlane[0];
  const gOk = accepts(gd, ge, rtol, atol);

  return (
    <Widget locale={locale}
      onReset={() => {
        setView('cases');
        setDtype('float32');
        applyPreset('allclose');
        setSel('sinpi');
        setStraight(true);
        setProbe([6, 0.7]);
        setProbePlane([6, 6.6]);
      }}
      hint={view === 'cases' ? tr("Mueve rtol y atol o elige una configuración. Pulsa un punto para ver su cálculo. Círculos: cálculos correctos; rombos: bugs.") : tr("Arrastra el resultado de prueba. Sube rtol hasta 0.1 para ver el cono en el plano sin enderezar.")}
      controls={
        <>
          <Segmented
            value={view}
            onChange={(v) => {
              setView(v);
              // sin atol no hay banda que ver: la vista geométrica empieza con las dos piezas a la vista
              if (v === 'geo' && atol === 0) applyPreset('torch64');
            }}
            options={[
              { value: 'cases', label: tr("Casos reales") },
              { value: 'geo', label: tr("Geometría") },
            ]}
          />
          {view === 'cases' && (
            <Segmented
              value={dtype}
              onChange={(v) => setDtype(v)}
              options={[
                { value: 'float32', label: 'float32' },
                { value: 'float64', label: 'float64' },
              ]}
            />
          )}
          {view === 'geo' && <Toggle label={tr("Enderezar la diagonal (eje vertical: obtenido − esperado)")} checked={straight} onChange={setStraight} />}
          <ControlGroup title={tr("Tolerancias")}>
            <Select label={tr("Configuración (rtol, atol)")} value={preset} onChange={applyPreset} options={[...(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => ({ value: k as PresetKey, label: tr(PRESETS[k].label) })), { value: 'custom' as PresetKey, label: tr("A mano") }]} />
            <Slider
              label="rtol"
              value={lr}
              min={-16}
              max={0}
              step={0.25}
              onChange={(v) => {
                setLr(v);
                setPreset('custom');
              }}
              format={(v) => sci(10 ** v, 1)}
              color={C_CONE}
            />
            <Slider
              label="atol"
              value={la}
              min={ATOL_ZERO}
              max={0}
              step={0.25}
              onChange={(v) => {
                setLa(v);
                setPreset('custom');
              }}
              format={(v) => (v <= ATOL_ZERO + 1e-9 ? '0' : sci(10 ** v, 1))}
              color={C_ZONE}
            />
          </ControlGroup>
        </>
      }
      readouts={
        view === 'cases' ? (
          <>
            <Readout label={tr("Redondeo aceptado")} value={`${okR} ${en ? "of" : "de"} ${nR}`} color={C_ROUND} emphasis={okR === nR} />
            <Readout label={tr("Bugs rechazados")} value={`${rejB} ${en ? "of" : "de"} ${nB}`} color={C_BUG} emphasis={rejB === nB} />
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '0.4rem', marginTop: '0.2rem' }}>
              <div style={{ font: '600 0.8rem var(--font-sans)', color: cur.kind === 'r' ? C_ROUND : C_BUG, marginBottom: '0.25rem' }}>{tr(cur.label)}</div>
              <Readout label={tr("Esperado $d$")} value={sci(cur.d, 6)} />
              <Readout label="$\abs{a - d}$" value={sci(Math.abs(cur.e), 2)} />
              <Readout label={tr("Error relativo")} value={cur.d === 0 ? tr("no definido") : sci(Math.abs(cur.e / cur.d), 2)} />
              <Readout label="$\texttt{atol} + \texttt{rtol}\cdot\abs{d}$" value={sci(atol + rtol * Math.abs(cur.d), 2)} />
              <Readout label={tr("Veredicto")} value={accepts(cur.d, cur.e, rtol, atol) ? tr("pasa") : tr("falla")} emphasis />
            </div>
            {infeasible32 && okR + rejB === nR + nB - 1 && (
              <Callout tone="info">
                <RichText text={tr("En float32 ninguna pareja acierta los trece: los ceros redondeados piden $\\texttt{atol} \\ge 7.2\\cdot 10^{-7}$ y la densidad pide $\\texttt{atol} < 9.2\\cdot 10^{-9}$. Cada test necesita su propia escala.")} />
              </Callout>
            )}
          </>
        ) : (
          <>
            <Readout label={tr("Esperado $d$")} value={sci(gd, 3)} />
            <Readout label={tr("Error $a - d$")} value={sci(ge, 2)} />
            <Readout label={tr("Aporta atol")} value={sci(atol, 2)} color={C_ZONE} />
            <Readout label={tr("Aporta $\\texttt{rtol}\\cdot\\abs{d}$")} value={sci(rtol * Math.abs(gd), 2)} color={C_CONE} />
            <Readout label={tr("Codo en $\\abs{d} = \\texttt{atol}/\\texttt{rtol}$")} value={atol === 0 ? tr("0 (solo cono)") : sci(atol / rtol, 2)} />
            <Readout label={tr("Veredicto")} value={gOk ? tr("pasa") : tr("falla")} emphasis color={gOk ? C_ROUND : C_BUG} />
          </>
        )
      }
    >
      {view === 'cases' ? (
        <>
          <CasesPlot locale={locale} cases={cases} rtol={rtol} atol={atol} sel={sel} setSel={setSel} narrow={narrow} />
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: tr("cálculo correcto (redondeo)"), color: C_ROUND, kind: 'dot' },
                { label: tr("cálculo con un bug"), color: C_BUG, kind: 'dot' },
                { label: tr("región aceptada: $\\abs{a - d} \\le \\texttt{atol} + \\texttt{rtol}\\,\\abs{d}$"), color: C_ZONE, kind: 'line' },
                { label: tr("anillo: el test se equivoca"), color: 'var(--status-warning)', kind: 'dash' },
              ]}
            />
          </div>
        </>
      ) : (
        <>
          <GeoPlot locale={locale} rtol={rtol} atol={atol} straight={straight} probe={straight ? probe : probePlane} setProbe={straight ? setProbe : setProbePlane} narrow={narrow} />
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: tr("banda $\\abs{a - d} \\le \\texttt{atol}$"), color: C_ZONE, kind: 'line' },
                { label: tr("cono $\\abs{a - d} \\le \\texttt{rtol}\\,\\abs{d}$"), color: C_CONE, kind: 'line' },
                { label: tr("frontera: la suma de las dos"), color: 'var(--ink-2)', kind: 'line' },
              ]}
            />
          </div>
        </>
      )}
    </Widget>
  );
}
