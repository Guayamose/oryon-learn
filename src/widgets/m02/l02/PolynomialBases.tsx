import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Polygon,
  Curve,
  PointMark,
  Label,
  usePlot,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  Legend,
  RichText,
  Tex,
  ControlGroup,
  fmt,
  useTween,
  type Vec2,
} from '@/widgets/kit';
import { coordsIn, monoFrom, basisFn, evalMono, amplification, type PolyBasis } from './lib';

/*
  Polinomios de grado ≤ 3 como vectores de R⁴.
  Pregunta: ¿qué cambia y qué no cuando describimos el mismo polinomio en bases distintas?
  El estado es el polinomio (sus coeficientes en monomios); los deslizadores muestran y modifican sus coordenadas
  en la base elegida. Al cambiar de base la curva no se mueve, pero las coordenadas sí. La banda muestra el peor
  efecto de un error relativo δ en cada coordenada: enorme en monomios cuando hay cancelaciones.
*/

const BASES: { value: PolyBasis; label: string }[] = [
  { value: 'mono', label: 'Monomios' },
  { value: 'leg', label: 'Legendre' },
  { value: 'bern', label: 'Bernstein' },
];
const BASE_NAME: Record<PolyBasis, string> = { mono: 'base de monomios', leg: 'base de Legendre', bern: 'base de Bernstein' };
const PHI_TEX: Record<PolyBasis, string[]> = {
  mono: ['1', 'x', 'x^2', 'x^3'],
  leg: ['\\tilde P_0', '\\tilde P_1', '\\tilde P_2', '\\tilde P_3'],
  bern: ['B_{0,3}', 'B_{1,3}', 'B_{2,3}', 'B_{3,3}'],
};
const COMP_COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)'];
const RANGE: Record<PolyBasis, { max: number; step: number }> = {
  mono: { max: 40, step: 0.1 },
  leg: { max: 4, step: 0.01 },
  bern: { max: 8, step: 0.02 },
};
const PRESETS: { name: string; tex: string; mono: number[] }[] = [
  { name: 'Seno cúbico', tex: '20x(x - \\tfrac12)(x - 1)', mono: [0, 10, -30, 20] },
  { name: 'Legendre P̃₃', tex: '\\tilde P_3(x)', mono: [-1, 12, -30, 20] },
  { name: 'x³', tex: 'x^3', mono: [0, 0, 0, 1] },
  { name: 'Campana', tex: 'B_{1,3} + B_{2,3}', mono: [0, 3, -3, 0] },
];

/** Semialtura de la vista sin alejar. */
const Y_BASE = 2.2;

/** Menor valor "redondo" (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 por una potencia de 10) mayor o igual que x. */
function niceCeil(x: number): number {
  const pow = 10 ** Math.floor(Math.log10(x));
  for (const n of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (n * pow >= x - 1e-12) return n * pow;
  return 10 * pow;
}

/** Paso redondo (1, 2 o 5 por una potencia de 10) que da unas 5 a 7 marcas en [-ymax, ymax]. */
function tickStep(ymax: number): number {
  const raw = (2 * ymax) / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const r = raw / pow;
  return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * pow;
}

/** Rejilla y marcas propias: con equal={false} el kit usa en el eje y el paso del eje x. */
function PolyAxes() {
  const { sx, sy, xDomain, yDomain } = usePlot();
  const xt = [0, 0.25, 0.5, 0.75, 1];
  const step = tickStep(yDomain[1]);
  const yt: number[] = [];
  for (let y = Math.ceil(yDomain[0] / step) * step; y <= yDomain[1] + 1e-9; y += step) yt.push(Math.round(y / step) * step);
  return (
    <g aria-hidden="true">
      {xt.map((x) => (
        <line key={`gx${x}`} x1={sx(x)} x2={sx(x)} y1={sy(yDomain[0])} y2={sy(yDomain[1])} stroke="var(--viz-grid)" strokeWidth={1} />
      ))}
      {yt.map((y) => (
        <line key={`gy${y}`} x1={sx(xDomain[0])} x2={sx(xDomain[1])} y1={sy(y)} y2={sy(y)} stroke={y === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={y === 0 ? 1.25 : 1} />
      ))}
      {xt.map((x) => (
        <Label key={`lx${x}`} at={[x, yDomain[0]]} text={String(x)} offset={[0, 11]} size={11} color="var(--viz-text)" />
      ))}
      {yt.map((y) => (
        <Label key={`ly${y}`} at={[xDomain[0], y]} text={String(Number(y.toPrecision(6))).replace('-', '−')} offset={[-17, 0]} size={11} color="var(--viz-text)" />
      ))}
      <Label at={[1, yDomain[0]]} tex="x" offset={[18, 11]} size={12} />
    </g>
  );
}

const cellStyle: CSSProperties = { padding: '3px 6px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

/**
 * Polinomios de grado ≤ 3 como vectores: coordenadas del mismo polinomio en las bases de monomios,
 * Legendre desplazados a [0, 1] y Bernstein, con la sensibilidad de cada base a errores en las coordenadas.
 */
export default function PolynomialBases({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mono, setMono] = useState<number[]>(PRESETS[0].mono);
  const [basis, setBasis] = useState<PolyBasis>('mono');
  const [showComp, setShowComp] = useState(false);
  const [deltaPct, setDeltaPct] = useState(1);
  const delta = deltaPct / 100;

  const c = coordsIn(basis, mono);
  const p = (x: number) => evalMono(mono, x);
  const spread = (x: number) => {
    let s = 0;
    for (let k = 0; k < 4; k++) s += Math.abs(c[k] * basisFn(basis, k, x));
    return s;
  };
  const all = useMemo(() => BASES.map((b) => ({ ...b, c: coordsIn(b.value, mono), ...amplification(b.value, mono) })), [mono]);
  const cur = all.find((b) => b.value === basis)!;

  const setCoord = (k: number, val: number) => {
    const nc = c.map((x, i) => (i === k ? val : x));
    setMono(monoFrom(basis, nc).map((x) => Math.round(x * 1e9) / 1e9));
  };

  // banda: p ± δ Σ|c_k φ_k|
  const band = useMemo(() => {
    if (delta <= 0) return null;
    const N = 160;
    const top: Vec2[] = [];
    const bot: Vec2[] = [];
    for (let i = 0; i <= N; i++) {
      const x = i / N;
      const e = delta * spread(x);
      top.push([x, p(x) + e]);
      bot.push([x, p(x) - e]);
    }
    return [...top, ...bot.reverse()];
  }, [mono, basis, delta]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctrl: Vec2[] = c.map((ck, k) => [k / 3, ck]);
  // sumandos no nulos (los nulos se dibujarían sobre el eje y lo taparían)
  const comps = c.map((ck, k) => ({ ck, k })).filter(({ ck }) => Math.abs(ck) > 1e-9);

  // la vista se aleja lo justo para que quepan p con su banda, los sumandos (si se muestran) y el polígono de control
  const ext = useMemo(() => {
    let e = 0;
    for (let i = 0; i <= 160; i++) {
      const x = i / 160;
      let sp = 0;
      for (let k = 0; k < 4; k++) {
        const term = Math.abs(c[k] * basisFn(basis, k, x));
        sp += term;
        if (showComp) e = Math.max(e, term);
      }
      e = Math.max(e, Math.abs(p(x)) + delta * sp);
    }
    if (basis === 'bern') for (const ck of c) e = Math.max(e, Math.abs(ck));
    return e;
  }, [mono, basis, delta, showComp]); // eslint-disable-line react-hooks/exhaustive-deps
  const yMax = useTween(1.08 * ext <= Y_BASE ? Y_BASE : niceCeil(1.08 * ext), 380);
  const zoomOut = yMax / Y_BASE;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Move the coordinates and change basis: the curve stays put, its coordinates change." : "Mueve las coordenadas y cambia de base: la curva no se mueve, sus coordenadas sí."}
      onReset={() => {
        setMono(PRESETS[0].mono);
        setBasis('mono');
        setShowComp(false);
        setDeltaPct(1);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Coordinates in this basis" : "Coordenadas en esta base"}>
            {c.map((ck, k) => {
              const max = Math.max(RANGE[basis].max, Math.ceil(Math.abs(ck) * 1.2));
              return (
                <Slider
                  key={`${basis}-${k}`}
                  label={`$c_${k}$ · $${PHI_TEX[basis][k]}$`}
                  value={ck}
                  min={-max}
                  max={max}
                  step={RANGE[basis].step}
                  color={COMP_COLORS[k]}
                  onChange={(val) => setCoord(k, val)}
                  format={(v) => fmt(v, 2)}
                />
              );
            })}
          </ControlGroup>
          <ControlGroup title={en ? "Initial polynomial" : "Polinomio de partida"}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {PRESETS.map((pr) => (
                <Button key={en ? ({ 'Seno cúbico': 'Cubic sine', 'Legendre P̃₃': 'Legendre P̃₃', 'x³': 'x³', 'Campana': 'Bell' } as Record<string, string>)[pr.name] : pr.name} onClick={() => setMono(pr.mono)} title={pr.tex}>
                  {pr.name}
                </Button>
              ))}
            </div>
          </ControlGroup>
          <ControlGroup title={en ? "Sensitivity" : "Sensibilidad"}>
            <Slider label={en ? "Relative error $\\delta$ per coordinate" : "Error relativo $\\delta$ por coordenada"} value={deltaPct} min={0} max={5} step={0.1} onChange={setDeltaPct} format={(v) => `${v.toFixed(1)} %`} color="var(--viz-1)" />
          </ControlGroup>
        </>
      }
      readouts={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--s-2)', width: '100%' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 'var(--text-xs)', color: 'var(--ink)', minWidth: '100%' }}>
              <thead>
                <tr style={{ color: 'var(--ink-3)' }}>
                  <th style={{ ...cellStyle, textAlign: 'left', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>Base</th>
                  {[0, 1, 2, 3].map((k) => (
                    <th key={k} style={{ ...cellStyle, fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
                      <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: COMP_COLORS[k], marginRight: 4 }} />
                      <Tex>{`c_${k}`}</Tex>
                    </th>
                  ))}
                  <th style={{ ...cellStyle, fontFamily: 'var(--font-sans)', fontWeight: 600 }} title={en ? "Amplification of relative coordinate error" : "Amplificación del error relativo de las coordenadas"}>
                    amplif.
                  </th>
                </tr>
              </thead>
              <tbody>
                {all.map((b) => {
                  const on = b.value === basis;
                  return (
                    <tr key={b.value} style={{ background: on ? 'var(--accent-soft)' : undefined, fontWeight: on ? 650 : 400 }}>
                      <td style={{ ...cellStyle, textAlign: 'left', fontFamily: 'var(--font-sans)' }}>{en && b.value === 'mono' ? 'Monomials' : b.label}</td>
                      {b.c.map((x, k) => (
                        <td key={k} style={cellStyle}>
                          {fmt(x, 2)}
                        </td>
                      ))}
                      <td style={cellStyle}>{Number.isFinite(b.amp) ? fmt(b.amp, 1) : (en ? 'n/a' : 'n/d')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s-2) var(--s-6)' }}>
            <Readout label={(en ? `Worst error in $p$ with $\\delta = ${deltaPct.toFixed(1)}\\,\\%$ (${({ mono: 'monomial basis', leg: 'Legendre basis', bern: 'Bernstein basis' } as const)[basis]})` : `Peor error en $p$ con $\\delta = ${deltaPct.toFixed(1)}\\,\\%$ (${BASE_NAME[basis]})`)} value={fmt(delta * cur.smax, 3)} emphasis />
            <Readout label={en ? "Size of $p$: $\\max_{[0,1]} \\abs{p}$" : "Tamaño de $p$: $\\max_{[0,1]} \\abs{p}$"} value={fmt(cur.pmax, 2)} />
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            <RichText text={en ? "amplif. $= \\max_x \\sum_k \\abs{c_k\\phi_k(x)} \\,/\\, \\max_x \\abs{p(x)}$: how much relative coordinate error can grow compared with $p$." : "amplif. $= \\max_x \\sum_k \\abs{c_k\\phi_k(x)} \\,/\\, \\max_x \\abs{p(x)}$: cuánto puede crecer, en relación con $p$, un error relativo en las coordenadas."} />
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--s-3) var(--s-5)', padding: '0 2px 10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-2)' }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--ink-2)' }}>Base</span>
          <Segmented value={basis} onChange={setBasis} options={en ? BASES.map(b => ({ ...b, label: b.value === 'mono' ? 'Monomials' : b.label })) : BASES} />
        </div>
        <Toggle label={en ? "Components $c_k\\phi_k$" : "Componentes $c_k\\phi_k$"} checked={showComp} onChange={setShowComp} />
        {zoomOut > 1.05 && (
          <span style={{ marginLeft: 'auto', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', padding: '1px 6px', whiteSpace: 'nowrap' }}>
            {en ? 'zoomed out' : 'vista alejada'} ×{zoomOut.toFixed(1)}
          </span>
        )}
      </div>
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: '$p(x)$', color: 'var(--viz-1)', kind: 'line' },
            ...(showComp ? comps.map(({ k }) => ({ label: `$c_${k} \\cdot ${PHI_TEX[basis][k]}$`, color: COMP_COLORS[k], kind: 'line' as const })) : []),
            ...(delta > 0 ? [{ label: (en ? `error band ($\\delta = ${deltaPct.toFixed(1)}\\,\\%$)` : `banda de error ($\\delta = ${deltaPct.toFixed(1)}\\,\\%$)`), color: 'var(--viz-1)', kind: 'area' as const }] : []),
            ...(basis === 'bern' ? [{ label: (en ? 'control polygon $(k/3, c_k)$' : 'polígono de control $(k/3, c_k)$'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
      <Plot x={[-0.02, 1.02]} y={[-yMax, yMax]} equal={false} height={300} grid={false} axes={false} margin={{ left: 36, right: 22, bottom: 22, top: 8 }} ariaLabel={en ? "Degree-3 polynomial on [0, 1] and its components in the chosen basis" : "Polinomio de grado 3 en [0, 1] y sus componentes en la base elegida"}>
        <PolyAxes />
        {band && <Polygon points={band} fill="var(--viz-1)" fillOpacity={0.14} width={0} stroke="none" />}
        {showComp &&
          comps.map(({ ck, k }) => <FunctionGraph key={`${basis}${k}`} f={(x) => ck * basisFn(basis, k, x)} domain={[0, 1]} color={COMP_COLORS[k]} width={1.6} opacity={0.9} />)}
        {basis === 'bern' && (
          <>
            <Curve points={ctrl} color="var(--ink-2)" width={1.3} dashed />
            {ctrl.map((pt, k) => (
              <PointMark key={k} at={pt} r={4.5} color={COMP_COLORS[k]} />
            ))}
          </>
        )}
        <FunctionGraph f={p} domain={[0, 1]} color="var(--viz-1)" width={3} />
      </Plot>
    </Widget>
  );
}
