import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  InfiniteLine,
  PointMark,
  Segment,
  Slider,
  Segmented,
  Readout,
  Callout,
  RichText,
  Legend,
  Label,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import LogChart from './LogChart';
import { rng } from '@/widgets/kit';
import { roundP, ulpP, sci, ClientOnly } from './lib';

/*
  Interactivo 1 de m09-l05: el espejo de Householder en precisión finita.
  Pregunta: ¿por qué el signo del destino ±‖x‖e₁ decide si el reflector anula de verdad la entrada?
  El lector fija el ángulo θ de x con e₁ (deslizador logarítmico o arrastrando x), la precisión (p = 11 o 24 bits)
  y la fórmula de v₁: ingenua (x₁ − ‖x‖), estable (x₁ + sign(x₁)‖x‖) o la de Parlett (−x₂²/(x₁ + ‖x‖), mismo destino
  que la ingenua sin restar). Todo se calcula redondeando cada operación a p bits. La lupa muestra la rejilla de
  números de p bits junto a ‖x‖e₁: con θ pequeño, v₁ ≈ −‖x‖θ²/2 mide unas pocas separaciones de la rejilla y el
  error de ‖x‖ calculado (media separación) es comparable a v₁ entero. La gráfica mide |(Ĥx)₂|/‖x‖, la entrada
  que debería ser cero, en función de θ para las tres fórmulas (media sobre 12 radios), con las guías u/θ (cancelación) y θ (v̂₁ = 0, el espejo calculado no anula nada).
*/

type Formula = 'naive' | 'stable' | 'parlett';

const COLORS: Record<Formula, string> = { naive: 'var(--viz-8)', stable: 'var(--viz-3)', parlett: 'var(--viz-7)' };

/** Un paso de Householder en 2D con cada operación redondeada a p bits. */
function reflect(x1: number, x2: number, p: number, f: Formula) {
  const R = (t: number) => roundP(t, p);
  const a = R(x1);
  const b = R(x2);
  const sigma = R(Math.sqrt(R(R(a * a) + R(b * b))));
  let v1: number;
  if (f === 'stable') v1 = R(a + (a >= 0 ? sigma : -sigma));
  else if (f === 'naive' || a <= 0) v1 = R(a - sigma);
  else v1 = R(-R(R(b * b) / R(a + sigma)));
  const v2 = b;
  const nv = R(R(v1 * v1) + R(v2 * v2));
  const beta = R(2 / nv);
  const w = R(R(v1 * a) + R(v2 * b));
  const bw = R(beta * w);
  const y1 = R(a - R(bw * v1));
  const y2 = R(b - R(bw * v2));
  return { a, b, sigma, v1, v2, y1, y2 };
}

/** v₁ exacto (en doble precisión, con la fórmula sin cancelación) para el destino de la fórmula f. */
function exactV1(x1: number, x2: number, f: Formula) {
  const s = Math.hypot(x1, x2);
  if (f === 'stable') return x1 + (x1 >= 0 ? s : -s);
  return x1 > 0 ? -(x2 * x2) / (x1 + s) : x1 - s;
}

const RADII = (() => {
  const u = rng(5).uniform;
  return Array.from({ length: 12 }, () => 1 + u());
})();

function HouseholderMirrorInner({ locale }: { locale: 'es' | 'en' }) {
  const english = locale === 'en';
  const [lt, setLt] = useState(-1.6); // log10 θ
  const [p, setP] = useState<'11' | '24'>('11');
  const [f, setF] = useState<Formula>('naive');
  const [rad, setRad] = useState(1.6);
  const narrow = useNarrow();
  const P = Number(p);
  const u = 2 ** -P;
  const theta = 10 ** lt;
  const x: Vec2 = [rad * Math.cos(theta), rad * Math.sin(theta)];
  const sig = rad;
  const res = reflect(x[0], x[1], P, f);
  const v1x = exactV1(x[0], x[1], f);
  const errV1 = Math.abs(res.v1 - v1x) / Math.abs(v1x);
  const resid = Math.abs(res.y2) / sig;
  const target: Vec2 = [f === 'stable' ? -Math.sign(x[0] || 1) * sig : sig, 0];
  const vEx: Vec2 = [v1x, x[1]];
  const vHat: Vec2 = [res.v1, res.v2];
  const mirrorDir = (v: Vec2): Vec2 => [-v[1], v[0]];

  const curves = useMemo(() => {
    const out: Record<Formula, [number, number][]> = { naive: [], stable: [], parlett: [] };
    for (let i = 0; i <= 64; i++) {
      const lth = -6 + (i * (Math.log10(3) + 6)) / 64;
      const th = 10 ** lth;
      for (const g of ['naive', 'stable', 'parlett'] as Formula[]) {
        let acc = 0;
        for (const r of RADII) {
          const q = reflect(r * Math.cos(th), r * Math.sin(th), P, g);
          acc += Math.abs(q.y2) / r;
        }
        out[g].push([th, Math.max(acc / RADII.length, 1e-10)]); // los ceros exactos se dibujan en el borde inferior
      }
    }
    return out;
  }, [P]);

  const guide: [number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const th = 10 ** (-6 + (i * (Math.log10(3) + 6)) / 40);
    guide.push([th, u / th]);
  }

  // lupa junto a ‖x‖e₁: solo tiene sentido cuando el destino es +‖x‖e₁ y x₁ > 0
  const nearTarget = f !== 'stable' && x[0] > 0;
  const span = Math.max(Math.abs(v1x) * 1.6, 3 * ulpP(sig, P));
  const lx: [number, number] = [sig - span, sig + span * 0.45];
  const ly: [number, number] = [-x[1] * 0.25, x[1] * 1.3];
  const ulp = ulpP(sig, P);
  const gridLines: number[] = [];
  if ((lx[1] - lx[0]) / ulp < 60) {
    for (let g = Math.ceil(lx[0] / ulp) * ulp; g <= lx[1]; g += ulp) gridLines.push(g);
  }

  const status = english
    ? f === 'naive' && x[0] > 0 && res.v1 === 0
      ? { tone: 'warn' as const, text: `$\\hat v_1 = 0$: rounding has consumed the entire difference between $x_1$ and $\\norm{\\vb{x}}$. The computed mirror is the horizontal axis and $(\\hat{\\mat{H}}\\vb{x})_2 = -x_2$: it zeros nothing (error ${sci(resid)} $\\approx \\theta$).` }
      : f === 'naive' && x[0] > 0 && resid > 10 * u
        ? { tone: 'warn' as const, text: `$\\vb{x}$ is nearly aligned with $\\vb{e}_1$ and the target is $+\\norm{\\vb{x}}\\vb{e}_1$: $v_1 = x_1 - \\norm{\\vb{x}}$ subtracts nearly equal numbers, and the entry to be zeroed is ${sci(resid)} times $\\norm{\\vb{x}}$, about ${Math.round(resid / u)} times $u$.` }
        : f === 'naive' && x[0] <= 0
          ? { tone: 'info' as const, text: 'With $x_1 < 0$ the target $+\\norm{\\vb{x}}\\vb{e}_1$ is opposite $\\vb{x}$: the naive and stable formulas agree and there is no cancellation.' }
          : { tone: 'good' as const, text: `No cancellation: the entry to be zeroed is ${sci(resid)} times $\\norm{\\vb{x}}$, on the order of $u = 2^{-${P}}$.` }
    : f === 'naive' && x[0] > 0 && res.v1 === 0
      ? { tone: 'warn' as const, text: `$\\hat v_1 = 0$: el redondeo se ha comido toda la diferencia entre $x_1$ y $\\norm{\\vb{x}}$. El espejo calculado es el eje horizontal y $(\\hat{\\mat{H}}\\vb{x})_2 = -x_2$: no anula nada (error ${sci(resid)} $\\approx \\theta$).` }
      : f === 'naive' && x[0] > 0 && resid > 10 * u
      ?{ tone: 'warn' as const, text: `$\\vb{x}$ casi alineado con $\\vb{e}_1$ y destino $+\\norm{\\vb{x}}\\vb{e}_1$: $v_1 = x_1 - \\norm{\\vb{x}}$ resta dos números casi iguales y la entrada que debía anularse vale ${sci(resid)} veces $\\norm{\\vb{x}}$, unas ${Math.round(resid / u)} veces $u$.` }
      : f === 'naive' && x[0] <= 0
        ? { tone: 'info' as const, text: 'Con $x_1 < 0$ el destino $+\\norm{\\vb{x}}\\vb{e}_1$ es el opuesto a $\\vb{x}$: la fórmula ingenua coincide con la estable y no hay cancelación.' }
        : { tone: 'good' as const, text: `Sin cancelación: la entrada que debía anularse queda en ${sci(resid)} veces $\\norm{\\vb{x}}$, del orden de $u = 2^{-${P}}$.` };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLt(-1.6);
        setP('11');
        setF('naive');
        setRad(1.6);
      }}
      hint={english ? 'Lower the angle with the slider and change formula: inspect the zoom and the entry that should be zero.' : 'Baja el ángulo con el deslizador y cambia de fórmula: mira la lupa y la entrada que debería ser cero.'}
      controls={
        <>
          <Segmented label={english ? 'Formula for $v_1$' : 'Fórmula de $v_1$'} value={f} options={[{ value: 'naive', label: english ? 'Naive' : 'Ingenua' }, { value: 'stable', label: english ? 'Stable' : 'Estable' }, { value: 'parlett', label: 'Parlett' }]} onChange={(v) => setF(v as Formula)} />
          <Segmented label={english ? 'Precision' : 'Precisión'} value={p} options={[{ value: '11', label: 'p = 11 (float16)' }, { value: '24', label: 'p = 24 (float32)' }]} onChange={(v) => setP(v as '11' | '24')} />
          <Slider label={english ? 'Angle $\\theta$ between $\\vb{x}$ and $\\vb{e}_1$' : 'Ángulo $\\theta$ entre $\\vb{x}$ y $\\vb{e}_1$'} value={lt} min={-5} max={Math.log10(3)} step={0.01} onChange={setLt} format={(v) => (10 ** v >= 0.01 ? `${((10 ** v * 180) / Math.PI).toFixed(2)}°` : `${sci(10 ** v)} rad`)} color={ROLE.u} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Exact $v_1$' : '$v_1$ exacto'} value={sci(v1x, 3)} />
          <Readout label={english ? 'Computed $\\hat v_1$' : '$\\hat v_1$ calculado'} value={sci(res.v1, 3)} />
          <Readout label={english ? 'Relative error of $\\hat v_1$' : 'Error relativo de $\\hat v_1$'} value={sci(errV1)} emphasis={errV1 > 0.01} />
          <Readout label={english ? 'Entry to be zeroed, $|(\\hat{\\mat{H}}\\vb{x})_2| / \\norm{\\vb{x}}$' : 'Entrada que debía anularse, $|(\\hat{\\mat{H}}\\vb{x})_2| / \\norm{\\vb{x}}$'} value={sci(resid)} emphasis />
          <Readout label={english ? 'Guide $u/\\theta$' : 'Guía $u/\\theta$'} value={sci(u / theta)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-2.3, 2.3]} y={[-1.4, 2.1]} height={narrow ? 260 : 300} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={english ? 'Vector x, targets ±‖x‖e₁, vector v and mirror' : 'Vector x, destinos ±‖x‖e₁, vector v y espejo'}>
            <InfiniteLine point={[0, 0]} direction={mirrorDir(vEx)} color="var(--ink-3)" width={1.5} dashed />
            <PointMark at={[sig, 0]} color={f === 'stable' ? 'var(--ink-3)' : ROLE.w} r={5} hollow={f === 'stable'} />
            <PointMark at={[-sig, 0]} color={f === 'stable' ? ROLE.w : 'var(--ink-3)'} r={5} hollow={f !== 'stable'} />
            <Label at={[sig, 0]} tex="+\|\vb{x}\|\vb{e}_1" offset={[-30, 12]} />
            <Label at={[-sig, 0]} tex="-\|\vb{x}\|\vb{e}_1" offset={[-30, 12]} />
            {Math.hypot(...vEx) > 0.08 && <Arrow from={target} to={[target[0] + vEx[0], vEx[1]]} color={ROLE.v} width={2.25} label={Math.hypot(...vEx) > 0.4 ? '\\vb{v}' : undefined} labelOffset={[-4, -18]} />}
            <Arrow to={x} color={ROLE.u} width={2.5} />
            <Draggable
              value={x}
              onChange={(q) => {
                const th = Math.atan2(q[1], q[0]);
                if (th > 1e-5 && th < 3) setLt(Math.log10(th));
                setRad(Math.min(2, Math.max(1, Math.hypot(q[0], q[1]))));
              }}
              color={ROLE.u}
              r={7}
              label="\vb{x}"
              labelOffset={[6, -26]}
              name="vector x"
            />
          </Plot>
          <Legend
            items={[
              { label: '$\\vb{x}$', color: ROLE.u, kind: 'arrow' },
              { label: english ? '$\\vb{v} = \\vb{x} - \\text{target}$' : '$\\vb{v} = \\vb{x} - \\text{destino}$', color: ROLE.v, kind: 'arrow' },
              { label: english ? 'chosen target' : 'destino elegido', color: ROLE.w, kind: 'dot' },
              { label: english ? 'mirror $\\vb{v}^\\perp$' : 'espejo $\\vb{v}^\\perp$', color: 'var(--ink-3)', kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={english ? nearTarget ? `Zoom near $+\\norm{\\vb{x}}\\vb{e}_1$ (different scales on each axis); vertical lines: ${P}-bit numbers` : 'Zoom near $+\\norm{\\vb{x}}\\vb{e}_1$' : nearTarget ? `Lupa junto a $+\\norm{\\vb{x}}\\vb{e}_1$ (escalas distintas en cada eje); líneas verticales: números de ${P} bits` : 'Lupa junto a $+\\norm{\\vb{x}}\\vb{e}_1$'} />
          </div>
          {nearTarget ? (
            <Plot x={lx} y={ly} equal={false} height={narrow ? 200 : 268} grid={false} ticks={false} axes={false} ariaLabel={english ? 'Zoom near ‖x‖e₁ with the grid of p-bit numbers' : 'Ampliación cerca de ‖x‖e₁ con la rejilla de números de p bits'}>
              {gridLines.map((g) => (
                <Segment key={g} from={[g, ly[0]]} to={[g, ly[1]]} color="var(--viz-grid)" width={1} />
              ))}
              <Segment from={[lx[0], 0]} to={[lx[1], 0]} color="var(--viz-axis)" width={1} />
              <Segment from={[sig, 0]} to={x} color={ROLE.v} width={3} opacity={0.45} />
              <Segment from={[sig, 0]} to={[sig + vHat[0], vHat[1]]} color={ROLE.v} width={2} dashed />
              <PointMark at={[sig, 0]} color={ROLE.w} r={5} hollow />
              <PointMark at={[res.sigma, 0]} color={ROLE.w} r={4} />
              <PointMark at={x} color={ROLE.u} r={5} />
              <Label at={[sig, 0]} text={english ? 'exact ‖x‖' : '‖x‖ exacto'} offset={[8, 4]} />
              <Label at={[res.sigma, 0]} text={english ? 'computed ‖x‖' : '‖x‖ calculado'} offset={res.sigma < sig ? [-92, -24] : [8, -24]} />
              <Label at={x} tex="\vb{x}" offset={[8, -8]} />
            </Plot>
          ) : (
            <Callout tone="info">
              <RichText text={english ? x[0] <= 0 ? 'With $x_1 < 0$, $+\\norm{\\vb{x}}\\vb{e}_1$ is on the other side: $\\vb{v}$ is long and there is nothing to zoom into.' : 'With the stable target, $\\vb{v}$ is at least $\\norm{\\vb{x}}$ long: its entries are computed with relative error of order $u$ and no zoom is needed.' : x[0] <= 0 ? 'Con $x_1 < 0$, $+\\norm{\\vb{x}}\\vb{e}_1$ está al otro lado: $\\vb{v}$ es largo y no hay nada que ampliar.' : 'Con el destino estable, $\\vb{v}$ mide al menos $\\norm{\\vb{x}}$: sus entradas se calculan con error relativo del orden de $u$ y no hace falta lupa.'} />
            </Callout>
          )}
          {nearTarget && (
            <Legend
              items={[
                { label: english ? 'exact $\\vb{v}$' : '$\\vb{v}$ exacto', color: ROLE.v, kind: 'line' },
                { label: english ? 'computed $\\hat{\\vb{v}}$' : '$\\hat{\\vb{v}}$ calculado', color: ROLE.v, kind: 'dash' },
              ]}
            />
          )}
        </div>
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <LogChart
          height={narrow ? 220 : 240}
          ariaLabel={english ? 'Entry to be zeroed versus angle, for all three formulas' : 'Entrada que debería anularse frente al ángulo, para las tres fórmulas'}
          x={{ domain: [1e-6, 3], label: english ? 'angle θ between x and e₁ (radians)' : 'ángulo θ entre x y e₁ (radianes)', log: true }}
          y={{ domain: [1e-10, 1], label: '|(Ĥx)₂| / ‖x‖' }}
          marker={theta}
          series={[
            { name: english ? 'naive: x₁ − ‖x‖' : 'ingenua: x₁ − ‖x‖', points: curves.naive, color: COLORS.naive, kind: f === 'naive' ? 'line' : 'line', width: f === 'naive' ? 2.5 : 1.5 },
            { name: english ? 'stable: x₁ + sign(x₁)‖x‖' : 'estable: x₁ + sign(x₁)‖x‖', points: curves.stable, color: COLORS.stable, width: f === 'stable' ? 2.5 : 1.5 },
            { name: 'Parlett: −x₂²/(x₁ + ‖x‖)', points: curves.parlett, color: COLORS.parlett, width: f === 'parlett' ? 2.5 : 1.5 },
            { name: english ? 'guides u/θ and θ' : 'guías u/θ y θ', points: guide, color: 'var(--ink-3)', kind: 'dash' },
            { name: ' ', points: guide.map(([th]) => [th, th] as [number, number]), color: 'var(--ink-3)', kind: 'dash' },
          ]}
          rules={[{ at: u, dir: 'h', label: `u = 2${['⁻¹¹', '⁻²⁴'][P === 11 ? 0 : 1]}` }]}
        />
      </div>
    </Widget>
  );
}


export default function HouseholderMirror({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  return (
    <ClientOnly minHeight={760}>
      <HouseholderMirrorInner locale={locale} />
    </ClientOnly>
  );
}
