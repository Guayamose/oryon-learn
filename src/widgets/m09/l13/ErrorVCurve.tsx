import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Toggle, LiveTex, Callout, RichText, useNarrow } from '@/widgets/kit';
import LogLog, { LLLegend, sci, sup } from './LogLog';
import { TEST_FNS, METHOD_INFO, relErr, modelErr, modelStep, type MethodKey, type TestFn } from './lib';
import { useMounted } from './useMounted';

/*
  Interactivo 1 de m09-l13: la curva en V.
  Pregunta: ¿por qué un paso h más pequeño no da una derivada más precisa?
  Error relativo de f'(x0) frente a h (log-log) para diferencias progresivas, centradas, de cuarto orden y paso
  complejo. Todo se calcula en vivo en float64 (los números de JavaScript son binary64), con la derivada exacta
  de cada función en fórmula cerrada. El lector desliza h (o pulsa en la gráfica) y lee el error de cada método;
  el modelo opcional dibuja la cota truncamiento + redondeo con ε_f = u.
*/

const METHODS: MethodKey[] = ['fwd', 'cen', 'c4', 'cs'];
const K_MIN = -400; // h = 10^(k/20)
const K_MAX = -10;
const FLOOR = 1e-17;

export default function ErrorVCurve({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const methodLabel = (m: MethodKey) => locale === 'en' ? ({ fwd: 'Forward', cen: 'Central', c4: 'Fourth order', cs: 'Complex step' })[m] : METHOD_INFO[m].label;
  const narrow = useNarrow();
  const [key, setKey] = useState<TestFn['key']>('exp');
  const [logh, setLogh] = useState(-11);
  const [showModel, setShowModel] = useState(false);
  const F = TEST_FNS.find((f) => f.key === key)!;
  const h = 10 ** logh;

  // el error medido es ruido de redondeo: depende del último bit de Math.exp o Math.sin, que cambia entre el
  // motor del servidor y el del navegador; se calcula solo en el cliente (useMounted)
  const mounted = useMounted();
  const data = useMemo(() => {
    return METHODS.map((m) => {
      const pts: [number, number][] = [];
      let best: [number, number] = [NaN, Infinity];
      for (let k = K_MIN; mounted && k <= K_MAX; k++) {
        const hh = 10 ** (k / 20);
        const e = relErr(m, F, hh);
        if (e < best[1]) best = [hh, e];
        pts.push([hh, Math.max(e, FLOOR)]);
      }
      const model: [number, number][] = [];
      for (let k = K_MIN; k <= K_MAX; k += 4) {
        const hh = 10 ** (k / 20);
        model.push([hh, modelErr(m, F, hh)]);
      }
      return { m, pts, best, model };
    });
  }, [F, mounted]);

  const now = METHODS.map((m) => ({ m, e: mounted ? relErr(m, F, h) : NaN }));
  const digits = (e: number) => (e === 0 ? '≥ 16' : e >= 1 ? '0' : num1(-Math.log10(e)));
  const fwdNow = now[0].e;
  const fwdBest = data[0].best;

  const series = [
    ...(showModel ? data.filter((d) => d.m !== 'cs').map((d) => ({ name: `${d.m}-${tr('modelo', 'model')}`, points: d.model, color: METHOD_INFO[d.m].color, kind: 'dash' as const, width: 1.5, opacity: 0.85 })) : []),
    ...data.map((d) => ({ name: d.m, points: d.pts, color: METHOD_INFO[d.m].color, width: d.m === 'cs' ? 2.5 : 1.75 })),
  ];

  let status: { tone: 'info' | 'good' | 'warn'; text: string } | null = null;
  if (!mounted) {
    status = null;
  } else if (h < fwdBest[0] / 30 && fwdNow > 30 * fwdBest[1]) {
    status = {
      tone: 'warn',
      text: locale === 'en' ? `With $h = ${texSci(h)}$ forward differences lose ${num1(Math.log10(fwdNow / fwdBest[1]))} digits relative to the best step, $h \\approx ${texSci(fwdBest[0])}$: this is the rounding branch, with slope $-1$.` : `Con $h = ${texSci(h)}$ la progresiva pierde ${num1(Math.log10(fwdNow / fwdBest[1]))} cifras respecto a su mejor paso, $h \\approx ${texSci(fwdBest[0])}$: estás en la rama del redondeo, la de pendiente $-1$.`,
    };
  } else if (h > fwdBest[0] * 30 && fwdNow > 30 * fwdBest[1]) {
    status = { tone: 'info', text: tr("Rama del truncamiento: cada método baja con pendiente igual a su orden (1, 2 y 4). Desliza $h$ hacia la izquierda.", "Truncation branch: each method descends with a slope equal to its order (1, 2 and 4). Slide $h$ left.") };
  } else {
    status = { tone: 'good', text: tr("Cerca del fondo de la V de la progresiva: truncamiento y redondeo pesan lo mismo.", "Near the bottom of the forward-difference V: truncation and rounding contribute equally.") };
  }

  return (
    <Widget locale={locale}
      onReset={() => {
        setKey('exp');
        setLogh(-11);
        setShowModel(false);
      }}
      hint={tr("Desliza $h$ o pulsa sobre la gráfica. Busca el fondo de cada V y compara con el paso complejo.", "Slide $h$ or click the plot. Find the bottom of each V and compare with the complex step.")}
      controls={
        <>
          <Select label={tr("Función", "Function")} value={key} options={TEST_FNS.map((f) => ({ value: f.key, label: locale === 'en' ? f.label.replace(' en x = ', ' at x = ') : f.label }))} onChange={(k) => setKey(k)} />
          <Slider label={tr("Paso $h$", "Step $h$")} value={logh} min={-20} max={-0.5} step={0.05} onChange={setLogh} format={(v) => `10${sup(Math.round(v * 10) / 10)}`} />
          <Toggle label={tr("Modelo truncamiento + redondeo", "Truncation + rounding model")} checked={showModel} onChange={setShowModel} />
        </>
      }
      readouts={
        <>
          {showModel && (
            <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.35rem' }}>
              {tr('Paso óptimo del modelo: progresiva', 'Model optimal step: forward')} {sci(modelStep('fwd', F))}, {tr('centrada', 'central')} {sci(modelStep('cen', F))}, {tr('cuarto orden', 'fourth order')} {sci(modelStep('c4', F))}.
            </div>
          )}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <LiveTex tex={F.tex} />
      <LLLegend items={METHODS.map((m) => ({ label: methodLabel(m), color: METHOD_INFO[m].color }))} />
      <LogLog
        x={{ domain: [1e-20, 10 ** -0.5], label: tr("paso h", "step h") }}
        y={{ domain: [FLOOR, 10], label: tr("error relativo de f′(x₀)", "relative error of f′(x₀)") }}
        series={series}
        rules={[{ at: 2 ** -53, dir: 'h', label: 'u = 2⁻⁵³', color: 'var(--ink-3)' }]}
        marker={h}
        marks={mounted ? now.map(({ m, e }) => ({ at: [h, Math.max(e, FLOOR)] as [number, number], color: METHOD_INFO[m].color })) : []}
        onPick={(v) => setLogh(Math.max(-20, Math.min(-0.5, Math.round(Math.log10(v) * 20) / 20)))}
        height={narrow ? 260 : 330}
        xStep={narrow ? 4 : 2}
        ariaLabel={tr("Error relativo de cuatro fórmulas de derivación frente al paso h, en escala log-log", "Relative error of four differentiation formulas versus step h on a log-log scale")}
      />
      <div style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
        {tr("Los errores exactamente nulos se dibujan en el suelo de la gráfica, 10⁻¹⁷.", "Exactly zero errors are plotted at the graph floor, 10⁻¹⁷.")}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 1.2fr)', gap: '0.2rem 0.75rem', font: '0.8rem var(--font-sans)', color: 'var(--ink-2)', alignItems: 'baseline', marginTop: '0.6rem', maxWidth: 560 }}>
        <span style={{ fontWeight: 600 }}>{tr("Método", "Method")}</span>
        <span style={{ fontWeight: 600 }}>{tr("Error en h", "Error at h")}</span>
        <span style={{ fontWeight: 600 }}>{tr("Cifras", "Digits")}</span>
        <span style={{ fontWeight: 600 }}>{tr("Mejor h", "Best h")}</span>
        {now.map(({ m, e }, i) => (
          <Row key={m} color={METHOD_INFO[m].color} label={methodLabel(m)} err={mounted ? sci(e) : '…'} dig={mounted ? digits(e) : '…'} best={m === 'cs' ? '≤ 10⁻⁸' : mounted ? sci(data[i].best[0]) : '…'} />
        ))}
      </div>
    </Widget>
  );
}

function num1(v: number) {
  return v.toFixed(1);
}
function texSci(v: number) {
  const e = Math.floor(Math.log10(v));
  const mant = v / 10 ** e;
  return Math.abs(mant - 1) < 0.05 ? `10^{${e}}` : `${mant.toFixed(1)}\\times 10^{${e}}`;
}

function Row({ color, label, err, dig, best }: { color: string; label: string; err: string; dig: string; best: string }) {
  return (
    <>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
        <span style={{ width: 10, height: 10, borderRadius: 5, background: color, flex: 'none' }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      </span>
      <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--ink)', whiteSpace: 'nowrap' }}>{err}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{dig}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{best}</span>
    </>
  );
}
