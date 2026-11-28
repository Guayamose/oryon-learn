import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Contours, Draggable, Segment, Slider, Select, Segmented, Readout, Callout, RichText, LineChart, useNarrow, num, type Series } from '@/widgets/kit';
import { STAB, stabR, cabs, cmul, type Cx, type StabKey, PlotText, sci } from './lib';

/*
  Interactivo 1 de m09-l12: explorador de regiones de estabilidad.
  Pregunta: ¿para qué pasos h decae la solución numérica de y' = λy cuando la exacta decae?
  El lector arrastra el punto z = hλ por el plano complejo (o cambia h con el deslizador, lo que mueve z
  sobre la semirrecta de λ). Se sombrea la región {|R(z)| ≤ 1} del método elegido y se dibujan las fronteras
  de los seis métodos. Abajo, |y_n| = |R(z)|^n frente a n para cada método y la exacta |e^{nz}|. Las lecturas dan
  |R(z)| y el h máximo estable sobre la semirrecta de λ. Todo sale de las funciones de estabilidad R(z) de lib.ts.
*/

const LEVEL = [-1];
// funciones estables (identidad fija) para que Contours no recalcule en cada render
const NEG_ABS = Object.fromEntries(STAB.map((m) => [m.key, (x: number, y: number) => -cabs(stabR(m, [x, y]))])) as Record<StabKey, (x: number, y: number) => number>;

type PresetKey = 'decay' | 'osc' | 'stiff';
const PRESETS: Record<PresetKey, { label: string; lam: Cx; h: number; note: string }> = {
  decay: { label: "y' = −1000 y", lam: [-1000, 0], h: 0.0015, note: 'La solución exacta decae como $e^{-1000t}$: en $t = 0.01$ ya vale $4.5\\cdot 10^{-5}$. Sube $h$ por encima de $0.002$.' },
  osc: { label: "oscilador y' = 10i y", lam: [0, 10], h: 0.05, note: 'La exacta gira sin crecer ni decaer: $\\abs{e^{nz}} = 1$. ¿Qué método la reproduce sin inventar crecimiento ni amortiguamiento?' },
  stiff: { label: "rígido: λ = −10⁴, h = 0.005", lam: [-1e4, 0], h: 0.005, note: 'Con $z = -50$ los explícitos explotan. Compara Euler implícito con el trapecio: los dos son estables, pero no amortiguan igual.' },
};

/** h máximo estable sobre la semirrecta de λ: menor r > 0 con |R(r e^{iθ})| > 1, dividido entre |λ| */
function hMax(key: StabKey, lam: Cx): number {
  const m = STAB.find((s) => s.key === key)!;
  const L = cabs(lam);
  if (L === 0) return Infinity;
  const u: Cx = [lam[0] / L, lam[1] / L];
  const bad = (r: number) => cabs(stabR(m, [r * u[0], r * u[1]])) > 1 + 1e-12;
  // barrido geométrico desde r muy pequeño hasta 10⁴
  let prev = 1e-6;
  if (bad(prev)) return 0;
  for (let r = 1e-6 * 1.05; r < 1e4; r *= 1.05) {
    if (bad(r)) {
      let lo = prev;
      let hi = r;
      for (let i = 0; i < 60; i++) {
        const mid = 0.5 * (lo + hi);
        if (bad(mid)) hi = mid;
        else lo = mid;
      }
      // por debajo de 10⁻³ es el borde tangente (eje imaginario con Euler): ningún h > 0 es estable
      return lo < 1e-3 ? 0 : lo / L;
    }
    prev = r;
  }
  return Infinity;
}

const fmtH = (h: number) => (h === Infinity ? 'cualquier h' : h === 0 ? 'ninguno' : sci(h, 3));

export default function StabilityRegionExplorer({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const methodName = (name: string) => locale === 'en' ? name.replace('explícito', 'explicit').replace('implícito', 'implicit').replace('Trapecio', 'Trapezoid').replace('orden', 'order') : name;
  const narrow = useNarrow();
  const [preset, setPreset] = useState<PresetKey>('decay');
  const [lam, setLam] = useState<Cx>(PRESETS.decay.lam);
  const [logh, setLogh] = useState(Math.log10(PRESETS.decay.h));
  const [shade, setShade] = useState<StabKey>('euler');
  const h = 10 ** logh;
  const z: Cx = [h * lam[0], h * lam[1]];
  const X: [number, number] = [-6, 2.6];
  const Y: [number, number] = narrow ? [-4.2, 4.2] : [-3.8, 3.8];
  const zc: Cx = [Math.max(X[0], Math.min(X[1], z[0])), Math.max(Y[0], Math.min(Y[1], z[1]))];
  const outside = zc[0] !== z[0] || zc[1] !== z[1];

  const rows = STAB.map((m) => {
    const R = stabR(m, z);
    return { m, R, abs: cabs(R), hmax: hMax(m.key, lam) };
  });

  const N = 40;
  const series = useMemo(() => {
    const clip = (v: number) => Math.min(1e8, Math.max(1e-16, v));
    const out: Series[] = rows.map(({ m, abs }) => ({
      name: methodName(m.short),
      color: m.color,
      points: Array.from({ length: N + 1 }, (_, n) => [n, clip(abs ** n)] as [number, number]),
    }));
    const ex = Math.exp(z[0]);
    out.push({ name: tr('exacta', 'exact'), color: 'var(--ink-2)', dashed: true, points: Array.from({ length: N + 1 }, (_, n) => [n, clip(ex ** n)] as [number, number]) });
    return out;
  }, [z[0], z[1], locale]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (k: PresetKey) => {
    setPreset(k);
    setLam(PRESETS[k].lam);
    setLogh(Math.log10(PRESETS[k].h));
  };

  const sel = rows.find((r) => r.m.key === shade)!;
  const lamTex = lam[1] === 0 ? num(lam[0], 1) : `${num(lam[0], 1)} ${lam[1] < 0 ? '−' : '+'} ${num(Math.abs(lam[1]), 1)}i`;

  return (
    <Widget locale={locale}
      onReset={() => {
        choose('decay');
        setShade('euler');
      }}
      hint={tr("Arrastra $z = h\\lambda$ o mueve $h$: con $\\lambda$ fijo, cambiar $h$ desliza $z$ por la semirrecta discontinua. Fuera de la región sombreada, $\\abs{y_n}$ crece aunque la solución exacta decaiga.", "Drag $z = h\\lambda$ or move $h$: with fixed $\\lambda$, changing $h$ moves $z$ along the dashed ray. Outside the shaded region, $\\abs{y_n}$ grows even if the exact solution decays.")}
      controls={
        <>
          <Select label={tr("Ecuación de prueba", "Test equation")} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: locale === 'en' ? ({ decay: PRESETS.decay.label, osc: "oscillator y' = 10i y", stiff: 'stiff: λ = −10⁴, h = 0.005' })[k] : PRESETS[k].label }))} onChange={choose} />
          <Slider label={tr("Paso $h$", "Step $h$")} value={logh} min={-5} max={0} step={0.01} onChange={setLogh} format={(v) => sci(10 ** v, 3)} />
          <Segmented label={tr("Región sombreada", "Shaded region")} value={shade} options={STAB.map((m) => ({ value: m.key, label: methodName(m.short) }))} onChange={setShade} />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda$" value={lamTex} />
          <Readout label="$z = h\lambda$" value={`${num(z[0], 3)} ${z[1] < 0 ? '−' : '+'} ${num(Math.abs(z[1]), 3)}i`} />
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.2fr)', gap: '0.15rem 0.5rem', font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
            <span>{tr("método", "method")}</span>
            <span>|R(z)|</span>
            <span>{tr("h máximo", "maximum h")}</span>
            {rows.map(({ m, abs, hmax }) => (
              <Row locale={locale} key={m.key} color={m.color} label={methodName(m.short)} abs={abs} hmax={hmax} emphasis={m.key === shade} />
            ))}
          </div>
          <Callout tone={sel.abs <= 1 + 1e-12 ? 'good' : 'warn'}>
            <RichText
              text={
                locale === 'en' ? (sel.abs <= 1 + 1e-12 ? `${methodName(sel.m.label)}: $\\abs{R(z)} = ${num(sel.abs, 4)} \\le 1$, iterates do not grow${sel.R[0] < 0 && Math.abs(sel.R[1]) < 1e-12 ? ' (and change sign each step because $R(z) < 0$)' : ''}.` : `${methodName(sel.m.label)}: $\\abs{R(z)} = ${sci(sel.abs, 3)} > 1$, iterates grow as $\\abs{R}^n$.`) : sel.abs <= 1 + 1e-12
                  ? `${sel.m.label}: $\\abs{R(z)} = ${num(sel.abs, 4)} \\le 1$, los iterados no crecen${sel.R[0] < 0 && Math.abs(sel.R[1]) < 1e-12 ? ' (y cambian de signo en cada paso, porque $R(z) < 0$)' : ''}.`
                  : `${sel.m.label}: $\\abs{R(z)} = ${sci(sel.abs, 3)} > 1$, los iterados crecen como $\\abs{R}^n$.`
              }
            />
          </Callout>
          <Callout tone="info">
            <RichText text={locale === 'en' ? ({ decay: 'The exact solution decays as $e^{-1000t}$: at $t = 0.01$ it is already $4.5\\cdot 10^{-5}$. Raise $h$ above $0.002$.', osc: 'The exact solution rotates without growing or decaying: $\\abs{e^{nz}} = 1$. Which method reproduces it without inventing growth or damping?', stiff: 'With $z = -50$ explicit methods blow up. Compare implicit Euler with trapezoid: both are stable but damp differently.' })[preset] : PRESETS[preset].note} />
          </Callout>
        </>
      }
    >
      <Plot x={X} y={Y} height={narrow ? 300 : 360} grid xStep={1} yStep={1} ticks={!narrow} ariaLabel={tr("Regiones de estabilidad en el plano complejo z = h lambda", "Stability regions in the complex z = h lambda plane")}>
        <g opacity={0.2}>
          <Contours f={NEG_ABS[shade]} levels={LEVEL} color="none" width={0} resolution={narrow ? 110 : 150} fillRamp={() => sel.m.color} />
        </g>
        {STAB.map((m) => (
          <Contours key={m.key} f={NEG_ABS[m.key]} levels={LEVEL} color={m.color} width={m.key === shade ? 2.6 : 1.2} resolution={narrow ? 110 : 150} />
        ))}
        {/* semirrecta de λ: los z = hλ que recorre el deslizador */}
        <Segment from={[0, 0]} to={[(lam[0] / (cabs(lam) || 1)) * 20, (lam[1] / (cabs(lam) || 1)) * 20]} color="var(--ink-3)" width={1.2} dashed />
        <PlotText at={[X[0] + 0.15, Y[1] - 0.35]} anchor="start" color="var(--ink-2)">
          {narrow ? '' : tr("plano z = hλ", "z = hλ plane")}
        </PlotText>
        <Draggable
          value={zc}
          onChange={(p) => {
            // mantiene h y cambia λ = z / h
            setLam([p[0] / h, p[1] / h]);
          }}
          color="var(--viz-5)"
          r={7}
          label="z"
          labelOffset={[10, -22]}
          name={tr("punto z = h lambda", "point z = h lambda")}
        />
        {outside && (
          <PlotText at={zc} offset={[0, 22]} color="var(--viz-5)">
            {`${tr('z fuera de la vista', 'z outside view')} (${num(z[0], 1)})`}
          </PlotText>
        )}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart
          height={narrow ? 220 : 240}
          series={series}
          x={{ label: tr("paso n", "step n"), domain: [0, N] }}
          y={{ label: '|y_n|  (y_0 = 1)', log: true, domain: [1e-16, 1e8] }}
        />
      </div>
    </Widget>
  );
}

function Row({ color, label, abs, hmax, emphasis, locale }: { color: string; label: string; abs: number; hmax: number; emphasis: boolean; locale: Locale }) {
  const stable = abs <= 1 + 1e-12;
  return (
    <>
      <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0, color: 'var(--ink)', fontWeight: emphasis ? 700 : 500 }}>
        <span style={{ width: 10, height: 10, borderRadius: 5, background: color, flex: '0 0 auto' }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      </span>
      <span style={{ color: stable ? 'var(--ink-2)' : 'var(--viz-8)' }}>{abs > 1e6 ? sci(abs, 2) : num(abs, 4)}</span>
      <span>{locale === 'en' ? (hmax === Infinity ? 'any h' : hmax === 0 ? 'none' : fmtH(hmax)) : fmtH(hmax)}</span>
    </>
  );
}
