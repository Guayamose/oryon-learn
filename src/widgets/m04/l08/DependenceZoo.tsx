import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  InfiniteLine,
  Curve,
  Slider,
  Toggle,
  Select,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  rng,
  type Vec2,
} from '@/widgets/kit';
import { pearson, spearman, distanceCorrelation, etaSquared, binnedMeans, moments2, PointCloud, panelTitle, twoCols, useNarrow, num } from './lib';

/*
  Interactivo 2 de m04-l08: correlación cero, dependencia total.
  Pregunta: ¿qué ve el coeficiente de Pearson y qué se le escapa?
  Seis familias de datos en las que Y es función (o casi) de X pero la covarianza teórica es 0. El lector añade ruido
  y una parte lineal, y compara Pearson con tres medidas de dependencia que sí ven lo no lineal: la correlación de
  rangos, la correlación de distancias (nula solo bajo independencia, con una referencia barajando Y) y la fracción
  de varianza que explican las medias por tramos.
*/

type Kind = 'linear' | 'parabola' | 'ring' | 'cos' | 'fan' | 'cross';
const KINDS: { key: Kind; label: string; short: string; formula: string }[] = [
  { key: 'linear', label: 'Recta (Y = X)', short: 'Recta', formula: 'Y = X' },
  { key: 'parabola', label: 'Parábola (Y = X²)', short: 'Parábola', formula: 'Y = X^2' },
  { key: 'ring', label: 'Circunferencia', short: 'Anillo', formula: '(X, Y) = (\\cos\\Theta, \\sin\\Theta)' },
  { key: 'cos', label: 'Sinusoide (Y = cos 2πX)', short: 'Sinusoide', formula: 'Y = \\cos 2\\pi X' },
  { key: 'fan', label: 'Abanico heterocedástico (Y = Xε)', short: 'Abanico', formula: 'Y = X\\varepsilon' },
  { key: 'cross', label: 'Cruz (Y = SX, con S = ±1)', short: 'Cruz', formula: 'Y = SX' },
];

const NMAX = 300;

function makeBase(seed: number) {
  const g = rng(seed);
  const arr = (f: () => number) => Array.from({ length: NMAX }, f);
  const perm = Array.from({ length: NMAX }, (_, i) => i);
  for (let i = NMAX - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  return {
    u: arr(() => g.uniform()),
    v: arr(() => g.uniform()),
    g1: arr(() => g.normal()),
    g2: arr(() => g.normal()),
    g3: arr(() => g.normal()),
    sign: arr(() => (g.uniform() < 0.5 ? -1 : 1)),
    perm,
  };
}
type Base = ReturnType<typeof makeBase>;

function sample(kind: Kind, noise: number, slope: number, b: Base, n: number): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    let x = 2 * b.u[i] - 1;
    let y: number;
    switch (kind) {
      case 'linear':
        y = x;
        break;
      case 'parabola':
        y = x * x;
        break;
      case 'ring': {
        const t = 2 * Math.PI * b.v[i];
        x = Math.cos(t) + 0.45 * noise * b.g3[i];
        y = Math.sin(t);
        break;
      }
      case 'cos':
        y = Math.cos(2 * Math.PI * x);
        break;
      case 'fan':
        y = x * b.g1[i];
        break;
      default:
        y = b.sign[i] * x;
    }
    y += slope * x + 0.6 * noise * b.g2[i];
    xs.push(x);
    ys.push(y);
  }
  return { xs, ys };
}

export default function DependenceZoo({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [kind, setKind] = useState<Kind>('parabola');
  const [noise, setNoise] = useState(0.15);
  const [slope, setSlope] = useState(0);
  const [n, setN] = useState(200);
  const [seed, setSeed] = useState(7);
  const [showFit, setShowFit] = useState(true);

  const base = useMemo(() => makeBase(seed), [seed]);
  const data = useMemo(() => sample(kind, noise, slope, base, n), [kind, noise, slope, base, n]);

  const stats = useMemo(() => {
    const permY = base.perm.filter((p) => p < n).map((p) => data.ys[p]);
    return {
      r: pearson(data.xs, data.ys),
      rs: spearman(data.xs, data.ys),
      dc: distanceCorrelation(data.xs, data.ys),
      dcNull: distanceCorrelation(data.xs, permY),
      eta: etaSquared(data.xs, data.ys, 10),
    };
  }, [data, base, n]);

  // resumen de las seis familias con los mismos ruido, pendiente y n
  const all = useMemo(
    () =>
      KINDS.map((k) => {
        const d = sample(k.key, noise, slope, base, n);
        return { key: k.key, short: k.short, r: pearson(d.xs, d.ys) ?? 0, dc: distanceCorrelation(d.xs, d.ys) };
      }),
    [noise, slope, base, n],
  );

  const pts = useMemo(() => data.xs.map((x, i) => [x, data.ys[i]] as Vec2), [data]);
  const fit = useMemo(() => binnedMeans(data.xs, data.ys, 12), [data]);
  const m = useMemo(() => moments2(data.xs, data.ys), [data]);
  const b1 = m.sxx > 1e-9 ? m.sxy / m.sxx : 0;

  const r = stats.r ?? 0;
  const excess = stats.dc - stats.dcNull;
  const status = (() => {
    if (Math.abs(r) < 0.15 && excess > 0.15) return { tone: 'warn' as const, text: (en ? "Pearson says almost nothing while dependence is total (or nearly so). Distance correlation, with its baseline, detects it." : 'Pearson dice «casi nada» y la dependencia es total (o casi). La correlación de distancias, con su referencia, sí lo ve.') };
    if (Math.abs(slope) > 0.3 && kind !== 'linear') return { tone: 'info' as const, text: (en ? "Pearson captures only the added linear component: nonlinear structure remains invisible to it." : 'Pearson solo recoge la parte lineal que has añadido: la estructura no lineal sigue invisible para él.') };
    if (excess < 0.05 && Math.abs(r) < 0.15) return { tone: 'info' as const, text: (en ? "With so much noise (or so few samples), dependence is no longer distinguishable from chance: distance correlation falls toward its shuffled baseline." : 'Con tanto ruido (o tan poca muestra) la dependencia ya no se distingue del azar: la correlación de distancias se hunde hasta su referencia barajada.') };
    return null;
  })();

  const kindInfo = KINDS.find((k) => k.key === kind)!;
  const plotH = narrow ? 280 : 340;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setKind('parabola');
        setNoise(0.15);
        setSlope(0);
        setN(200);
        setSeed(7);
        setShowFit(true);
      }}
      hint={en ? "Choose a family and increase noise: covariance stays at zero while dependence is visible. Add linear slope and see what Pearson captures." : "Elige una familia y sube el ruido: la covarianza se queda en cero mientras la dependencia se ve a simple vista. Añade pendiente lineal y mira qué recoge Pearson."}
      controls={
        <>
          <Select label={en ? "Family" : "Familia"} value={kind} options={KINDS.map((k) => ({ value: k.key, label: en ? ({ linear: 'Line (Y = X)', parabola: 'Parabola (Y = X²)', ring: 'Circle', cos: 'Sinusoid (Y = cos 2πX)', fan: 'Heteroscedastic fan (Y = Xε)', cross: 'Cross (Y = SX, with S = ±1)' } as Record<Kind, string>)[k.key] : k.label }))} onChange={setKind} />
          <Slider label={en ? "Noise" : "Ruido"} value={noise} min={0} max={1} step={0.01} onChange={setNoise} />
          <Slider label={en ? "Added linear slope" : "Pendiente lineal añadida"} value={slope} min={-1.5} max={1.5} step={0.05} onChange={setSlope} />
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={n} min={50} max={NMAX} step={10} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Toggle label={en ? "Least-squares line and binned means" : "Recta de mínimos cuadrados y medias por tramos"} checked={showFit} onChange={setShowFit} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New sample" : "Nueva muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Pearson $r$" value={stats.r === null ? (en ? "undefined" : 'no definida') : num(r, 3)} emphasis />
          <Readout label={en ? "Spearman (ranks)" : "Spearman (rangos)"} value={stats.rs === null ? 'n/d' : num(stats.rs, 3)} />
          <Readout label={en ? "Distance correlation" : "Correlación de distancias"} value={num(stats.dc, 3)} color={ROLE.w} />
          <Readout label={en ? "…shuffling $Y$ (baseline)" : "…barajando $Y$ (referencia)"} value={num(stats.dcNull, 3)} />
          <Readout label={en ? "Variance of $Y$ explained by bins of $X$" : "Varianza de $Y$ explicada por tramos de $X$"} value={`${num(100 * stats.eta, 0)} %`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Sample of $${kindInfo.formula}$ plus noise and slope` : `Muestra de $${kindInfo.formula}$ más ruido y pendiente`)} />
          </div>
          <Plot x={[-1.45, 1.45]} y={[-2.1, 2.1]} equal={false} height={plotH} grid="major" xStep={0.5} yStep={1} ticks={false} ariaLabel={en ? "Sample scatterplot" : "Diagrama de dispersión de la muestra"}>
            <PointCloud points={pts} r={narrow ? 2.4 : 2.9} color={ROLE.u} opacity={0.55} />
            {showFit && fit.length > 1 && <Curve points={fit} color={ROLE.w} width={2.5} />}
            {showFit && m.sxx > 1e-9 && <InfiniteLine point={[m.mx, m.my]} direction={[1, b1]} color={ROLE.v} width={2} dashed />}
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "samples" : 'muestras'), color: ROLE.u, kind: 'dot' },
                { label: (en ? "mean of $Y$ by bins of $X$" : 'media de $Y$ por tramos de $X$'), color: ROLE.w, kind: 'line' },
                { label: (en ? "best line (what Pearson sees)" : 'mejor recta (lo que ve Pearson)'), color: ROLE.v, kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "All six families with the same noise and slope" : "Las seis familias con el mismo ruido y la misma pendiente"} />
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.35rem' }}>
            {all.map((a) => (
              <li key={a.key}>
                <button
                  type="button"
                  onClick={() => setKind(a.key)}
                  aria-pressed={a.key === kind}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '5.2rem minmax(0, 1fr)',
                    gap: '0.5rem',
                    alignItems: 'center',
                    width: '100%',
                    padding: '0.3rem 0.45rem',
                    border: `1px solid ${a.key === kind ? 'var(--accent)' : 'var(--line)'}`,
                    borderRadius: 8,
                    background: a.key === kind ? 'var(--accent-soft, transparent)' : 'transparent',
                    cursor: 'pointer',
                    font: '600 0.78rem var(--font-sans)',
                    color: 'var(--ink-2)',
                    textAlign: 'left',
                  }}
                >
                  <span>{en ? ({ linear: 'Line', parabola: 'Parabola', ring: 'Circle', cos: 'Sinusoid', fan: 'Fan', cross: 'Cross' } as Record<Kind, string>)[a.key] : a.short}</span>
                  <span style={{ display: 'grid', gap: 3, minWidth: 0 }}>
                    <Bar value={Math.abs(a.r)} color={ROLE.u} label={`|r| ${num(Math.abs(a.r), 2)}`} />
                    <Bar value={a.dc} color={ROLE.w} label={`dCor ${num(a.dc, 2)}`} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: 'Pearson $\\abs{r}$', color: ROLE.u, kind: 'area' },
                { label: (en ? "distance correlation" : 'correlación de distancias'), color: ROLE.w, kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

function Bar({ value, color, label }: { value: number; color: string; label: string }) {
  const w = Math.max(0, Math.min(1, value)) * 100;
  return (
    <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 4.6rem', gap: '0.4rem', alignItems: 'center' }}>
      <span style={{ position: 'relative', display: 'block', height: 11, background: 'var(--viz-grid)', borderRadius: 3, overflow: 'hidden' }}>
        <span style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${w.toFixed(1)}%`, background: color, opacity: 0.9 }} />
      </span>
      <span style={{ fontSize: 10.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{label}</span>
    </span>
  );
}
