import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Slider, Select, Toggle, Readout, Callout, RichText, Legend, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { PlotText, LogAxisX, AxisLabelsY, supStr, sci } from './lib';

/*
  Interactivo 5 de m03-l01: el error de los cocientes incrementales.
  Pregunta: ¿qué h hay que usar para aproximar f′(a) con (f(a + h) − f(a))/h o con el cociente centrado?
  Las curvas se calculan aquí mismo en float64 (el mismo formato que NumPy): no son un modelo, son el error real.
  A la derecha manda el truncamiento de Taylor (pendientes 1 y 2 en log-log); a la izquierda, el redondeo, que
  crece como u|f(a)|/h porque f(a + h) y f(a) comparten casi todas sus cifras y la resta las cancela. La tira de
  cifras de abajo lo enseña: las cifras comunes desaparecen en la resta.
*/

type Key = 'sin' | 'exp' | 'inv';

const SPECS: Record<Key, { label: string; f: (x: number) => number; a: number; d1: number; d2: number; d3: number; aTex: string }> = {
  sin: { label: 'sin x en a = 1', f: Math.sin, a: 1, d1: Math.cos(1), d2: -Math.sin(1), d3: -Math.cos(1), aTex: '1' },
  exp: { label: 'eˣ en a = 0', f: Math.exp, a: 0, d1: 1, d2: 1, d3: 1, aTex: '0' },
  inv: { label: '1/x en a = 0.2', f: (x) => 1 / x, a: 0.2, d1: -25, d2: 250, d3: -3750, aTex: '0.2' },
};

const U = 2 ** -53; // redondeo unidad de float64
const T0 = -16;
const T1 = 0;
const E0 = -17;
const E1 = 2;

const lg = (e: number) => (e > 0 ? Math.max(E0, Math.log10(e)) : E0);

/** Representación con 17 cifras significativas y el número de cifras iniciales que comparten dos valores. */
function digits17(x: number) {
  return x.toPrecision(17);
}
function common(sa: string, sb: string) {
  let k = 0;
  while (k < sa.length && sa[k] === sb[k]) k++;
  return k;
}

export default function FiniteDifferenceError({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('sin');
  const [t, setT] = useState(-4);
  const [model, setModel] = useState(true);
  const S = SPECS[key];
  const h = 10 ** t;
  // Las cifras finales de sin, exp... pueden diferir entre Node (SSR) y el navegador: las curvas de error de
  // redondeo, que dependen justo de esas cifras, se dibujan solo en cliente para no romper la hidratación.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const curves = useMemo(() => {
    const fw: Vec2[] = [];
    const ce: Vec2[] = [];
    for (let i = 0; i <= 640; i++) {
      const tt = T0 + ((T1 - T0) * i) / 640;
      const hh = 10 ** tt;
      const f0 = S.f(S.a);
      const dF = (S.f(S.a + hh) - f0) / hh;
      const dC = (S.f(S.a + hh) - S.f(S.a - hh)) / (2 * hh);
      fw.push([tt, lg(Math.abs(dF - S.d1))]);
      ce.push([tt, lg(Math.abs(dC - S.d1))]);
    }
    return { fw, ce };
  }, [S]);

  const f0 = S.f(S.a);
  const fp = S.f(S.a + h);
  const dF = (fp - f0) / h;
  const dC = (fp - S.f(S.a - h)) / (2 * h);
  const eF = Math.abs(dF - S.d1);
  const eC = Math.abs(dC - S.d1);
  const okDigits = (e: number) => (e === 0 ? 16 : Math.max(0, Math.min(16, -Math.log10(e / Math.abs(S.d1)))));

  // modelos: truncamiento |f''|h/2 y |f'''|h²/6; redondeo u|f(a)|/h
  const fa = Math.abs(f0);
  const truncF = (tt: number) => lg((Math.abs(S.d2) * 10 ** tt) / 2);
  const truncC = (tt: number) => lg((Math.abs(S.d3) * 10 ** (2 * tt)) / 6);
  const round = (tt: number) => lg((U * fa) / 10 ** tt);
  const line = (g: (tt: number) => number): Vec2[] => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= 80; i++) {
      const tt = T0 + ((T1 - T0) * i) / 80;
      const v = g(tt);
      // por debajo del suelo del gráfico el modelo no se dibuja (si no, el recorte lo pega al borde inferior)
      if (v > E0 + 1e-9) pts.push([tt, v]);
    }
    return pts;
  };
  const hStarF = 2 * Math.sqrt((U * fa) / Math.abs(S.d2));
  const hStarC = Math.cbrt((3 * U * fa) / Math.abs(S.d3));

  const sa = mounted ? digits17(fp) : ' ';
  const sb = mounted ? digits17(f0) : ' ';
  const k = common(sa, sb);
  const sigCommon = sa.slice(0, k).replace(/[^0-9]/g, '').replace(/^0+/, '').length;

  // cada cociente tiene su óptimo (h*_del ≈ 10⁻⁸ < h*_cen ≈ 10⁻⁵): la zona se decide por separado
  const lF = Math.log10(hStarF);
  const lC = Math.log10(hStarC);
  const regime = (() => {
    if (t > lC + 0.5) return { tone: 'info' as const, text: en ? '**Truncation** region for both: forward-difference error falls as $h$ (slope 1), centered error as $h^2$ (slope 2), as Taylor predicts.' : 'Zona de **truncamiento** para los dos: el error del cociente hacia delante cae como $h$ (pendiente 1) y el del centrado como $h^2$ (pendiente 2). Lo dice Taylor.' };
    if (t < lF - 0.5) return { tone: 'warn' as const, text: en ? `**Rounding** region for both: $f(a + h)$ and $f(a)$ share ${sigCommon} significant digits destroyed by subtraction. Error grows as $u|f(a)|/h$ when $h$ is **reduced**.` : `Zona de **redondeo** para los dos: $f(a + h)$ y $f(a)$ comparten ${sigCommon} cifras significativas, que la resta destruye. El error crece como $u|f(a)|/h$ al **reducir** $h$.` };
    if (t >= lC - 0.5) return { tone: 'good' as const, text: en ? 'Near the **centered** difference optimum: truncation and rounding are comparable, the best $h$ available in float64. Forward difference remains in its truncation region.' : 'Cerca del óptimo del cociente **centrado**: su truncamiento y su redondeo son comparables, y es el mejor $h$ que admite float64 para él. El hacia delante aún está en su zona de truncamiento.' };
    if (t <= lF + 0.5) return { tone: 'good' as const, text: en ? 'Near the **forward** difference optimum: truncation and rounding are comparable. Centered difference is already rounding-dominated and worse here than at its own optimum.' : 'Cerca del óptimo del cociente **hacia delante**: su truncamiento y su redondeo son comparables. El centrado, en cambio, ya está dominado por el redondeo y aquí es peor que en su propio óptimo.' };
    return { tone: 'warn' as const, text: en ? 'Between the two optima: centered difference is rounding-dominated (reducing $h$ worsens it), while forward difference still improves as $h$ decreases. Each has its own optimal $h$.' : 'Entre los dos óptimos: el centrado ya está dominado por el redondeo (reducir $h$ lo empeora) y el hacia delante todavía mejora al reducir $h$. Cada cociente tiene su $h$ óptimo.' };
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setKey('sin');
        setT(-4);
        setModel(true);
      }}
      hint={en ? 'Move $h$ and observe the two error regions. Curves are actual float64 errors calculated in your browser.' : 'Mueve $h$ y mira las dos zonas del error. Las curvas son errores reales calculados en float64 en tu navegador.'}
      controls={
        <>
          <Select label={en ? 'Function' : 'Función'} value={key} options={(Object.keys(SPECS) as Key[]).map((k2) => ({ value: k2, label: en ? SPECS[k2].label.replace(' en ', ' at ') : SPECS[k2].label }))} onChange={setKey} />
          <Slider label="$h$" value={t} min={T0} max={T1} step={0.05} onChange={setT} format={(v) => sci(10 ** v, 2)} color={ROLE.u} />
          <Toggle label={en ? 'Theoretical models' : 'Modelos teóricos'} checked={model} onChange={setModel} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Exact $f\'(a)$' : '$f\'(a)$ exacta'} value={S.d1.toPrecision(10).replace('-', '−')} />
          <Readout label={en ? 'Forward: value' : 'Hacia delante: valor'} value={dF.toPrecision(10).replace('-', '−')} color={ROLE.u} />
          <Readout label={en ? 'Forward: error' : 'Hacia delante: error'} value={sci(eF, 2)} color={ROLE.u} />
          <Readout label={en ? 'Centered: value' : 'Centrado: valor'} value={dC.toPrecision(10).replace('-', '−')} color={ROLE.w} />
          <Readout label={en ? 'Centered: error' : 'Centrado: error'} value={sci(eC, 2)} color={ROLE.w} />
          <Readout label={en ? 'Correct digits (forward / centered)' : 'Cifras exactas (del. / cen.)'} value={`${num(okDigits(eF), 1)} / ${num(okDigits(eC), 1)}`} />
          <Readout label={en ? 'Model $h^*$ (forward)' : '$h^*$ del modelo (del.)'} value={sci(hStarF, 1)} color={ROLE.u} />
          <Readout label={en ? 'Model $h^*$ (centered)' : '$h^*$ del modelo (cen.)'} value={sci(hStarC, 1)} color={ROLE.w} />
          <Callout tone={regime.tone}>
            <RichText text={regime.text} />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
        <RichText text={en ? 'Absolute error versus $h$, both axes logarithmic' : 'Error absoluto frente a $h$, los dos ejes en escala logarítmica'} />
      </div>
      <Plot x={[T0, T1]} y={[E0, E1]} equal={false} height={narrow ? 260 : 330} grid={false} axes={false} ticks={false} margin={{ left: 40, right: 10, top: 8, bottom: 22 }} ariaLabel={en ? 'Forward and centered difference errors versus h' : 'Error de los cocientes incrementales hacia delante y centrado frente a h'}>
        <LogAxisX from={T0} to={T1} every={narrow ? 4 : 2} y={E0} />
        <AxisLabelsY values={[-16, -12, -8, -4, 0]} label={(e) => `10${supStr(e)}`} />
        {model && (
          <>
            <Curve points={line(truncF)} color={ROLE.u} width={1.25} dashed opacity={0.55} />
            <Curve points={line(truncC)} color={ROLE.w} width={1.25} dashed opacity={0.55} />
            <Curve points={line(round)} color="var(--ink-3)" width={1.25} dashed />
            <PlotText at={[-2.4, round(-2.4)]} anchor="end" offset={[0, 12]} style={{ fontWeight: 500, fontSize: 11, fill: 'var(--ink-3)' }}>
              u·|f(a)|/h
            </PlotText>
          </>
        )}
        {mounted && <Curve points={curves.fw} color={ROLE.u} width={1.75} />}
        {mounted && <Curve points={curves.ce} color={ROLE.w} width={1.75} />}
        <Segment from={[t, E0]} to={[t, E1]} color="var(--ink-3)" width={1} dashed />
        <PointMark at={[t, lg(eF)]} color={ROLE.u} r={5} />
        <PointMark at={[t, lg(eC)]} color={ROLE.w} r={5} />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'forward $\\frac{f(a + h) - f(a)}{h}$' : 'hacia delante $\\frac{f(a + h) - f(a)}{h}$', color: ROLE.u, kind: 'line' },
            { label: en ? 'centered $\\frac{f(a + h) - f(a - h)}{2h}$' : 'centrado $\\frac{f(a + h) - f(a - h)}{2h}$', color: ROLE.w, kind: 'line' },
            { label: en ? 'models' : 'modelos', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
      <div
        style={{
          marginTop: '0.5rem',
          padding: '0.5rem 0.6rem',
          borderRadius: 8,
          background: 'var(--surface-sunken)',
          fontFamily: 'var(--font-mono)',
          fontSize: narrow ? '0.72rem' : '0.8rem',
          lineHeight: 1.55,
          overflowX: 'auto',
          whiteSpace: 'pre',
        }}
      >
        <div>
          <span style={{ color: 'var(--ink-3)' }}>f(a + h) = </span>
          <span style={{ color: 'var(--ink-3)', textDecoration: 'line-through', textDecorationColor: 'color-mix(in srgb, var(--viz-8) 60%, transparent)' }}>{sa.slice(0, k)}</span>
          <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{sa.slice(k)}</span>
        </div>
        <div>
          <span style={{ color: 'var(--ink-3)' }}>f(a)     = </span>
          <span style={{ color: 'var(--ink-3)', textDecoration: 'line-through', textDecorationColor: 'color-mix(in srgb, var(--viz-8) 60%, transparent)' }}>{sb.slice(0, k)}</span>
          <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{sb.slice(k)}</span>
        </div>
        <div style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: '0.78rem', marginTop: '0.2rem', whiteSpace: 'normal' }}>
          {mounted && (en ? `${sigCommon} of the 17 significant digits match and cancel in subtraction; float64 stores about 16, leaving about ${Math.max(0, 16 - sigCommon)} informative digits.` : `${sigCommon} de las 17 cifras significativas coinciden y se cancelan en la resta; float64 guarda unas 16, así que quedan unas ${Math.max(0, 16 - sigCommon)} con información.`)}
        </div>
      </div>
    </Widget>
  );
}
