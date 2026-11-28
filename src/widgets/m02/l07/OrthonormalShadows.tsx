import { useState } from 'react';
import {
  Widget,
  Plot,
  DraggableVector,
  Draggable,
  Arrow,
  Segment,
  InfiniteLine,
  Parametric,
  PointMark,
  Slider,
  Toggle,
  Readout,
  LiveTex,
  Callout,
  ControlGroup,
  Legend,
  RichText,
  type Vec2,
} from '@/widgets/kit';
import { C, num, fixU, r9, r9v, RightAngleMark, chipStyle, chipActive } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Coordenadas como sombras.
  Pregunta: ¿por qué en una base ortonormal basta con productos internos para obtener las coordenadas?
  Se gira una base (b1, b2) y se arrastra v. Las sombras ⟨v, b_i⟩ se apilan punta con cola, ⟨v, b1⟩b1 + ⟨v, b2⟩b2,
  y con una base ortonormal reconstruyen v exactamente (y ‖v‖² = Σ⟨v, b_i⟩², Parseval). Si la base deja de ser
  ortogonal o unitaria, la suma de sombras se separa de v: las coordenadas verdaderas exigen resolver G c = s
  con la matriz de Gram G.
*/

const V0: Vec2 = [1.2, 2];
const PRESETS = [
  { name: 'Ortonormal', skew: 0, len: 1 },
  { name: 'Ortogonal, no unitaria', skew: 0, len: 1.6 },
  { name: 'Oblicua', skew: 35, len: 1 },
];

export default function OrthonormalShadows({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [theta, setTheta] = useState(25);
  const [skew, setSkew] = useState(0);
  const [len2, setLen2] = useState(1);
  const [v, setV] = useState<Vec2>(V0);
  const [showCoords, setShowCoords] = useState(false);

  const th = (theta * Math.PI) / 180;
  const th2 = th + ((90 - skew) * Math.PI) / 180;
  const b1: Vec2 = r9v([Math.cos(th), Math.sin(th)]);
  const b2: Vec2 = r9v([len2 * Math.cos(th2), len2 * Math.sin(th2)]);
  const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
  const s1 = dot(v, b1);
  const s2 = dot(v, b2);
  const c1v: Vec2 = r9v([s1 * b1[0], s1 * b1[1]]);
  const rec: Vec2 = r9v([c1v[0] + s2 * b2[0], c1v[1] + s2 * b2[1]]);
  const err = Math.hypot(v[0] - rec[0], v[1] - rec[1]);
  // pies de las perpendiculares (proyecciones ortogonales sobre cada recta)
  const g11 = dot(b1, b1);
  const g12 = dot(b1, b2);
  const g22 = dot(b2, b2);
  const foot1: Vec2 = r9v([(s1 / g11) * b1[0], (s1 / g11) * b1[1]]);
  const foot2: Vec2 = r9v([(s2 / g22) * b2[0], (s2 / g22) * b2[1]]);
  // coordenadas verdaderas: G c = s
  const det = g11 * g22 - g12 * g12;
  const c1 = (g22 * s1 - g12 * s2) / det;
  const c2 = (g11 * s2 - g12 * s1) / det;
  const P1: Vec2 = r9v([c1 * b1[0], c1 * b1[1]]);
  const P2: Vec2 = r9v([c2 * b2[0], c2 * b2[1]]);
  const nv2 = dot(v, v);
  const pars = s1 * s1 + s2 * s2;
  const orthonormal = Math.abs(skew) < 1e-9 && Math.abs(len2 - 1) < 1e-9;
  const preset = PRESETS.findIndex((p) => Math.abs(p.skew - skew) < 1e-9 && Math.abs(p.len - len2) < 1e-9);

  const reset = () => {
    setTheta(25);
    setSkew(0);
    setLen2(1);
    setV(V0);
    setShowCoords(false);
  };

  return (
    <Widget
      locale={locale}
      hint={english ? 'Drag $\\vb{v}$ and rotate the basis from the tip of $\\vb{b}_1$. Then deform the basis with the sliders.' : 'Arrastra $\\vb{v}$ y gira la base desde la punta de $\\vb{b}_1$. Luego deforma la base con los deslizadores.'}
      onReset={reset}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {PRESETS.map((p, i) => (
              <button
                key={p.name}
                type="button"
                style={i === preset ? chipActive : chipStyle}
                aria-pressed={i === preset}
                onClick={() => {
                  setSkew(p.skew);
                  setLen2(p.len);
                  if (p.skew !== 0) setShowCoords(true);
                }}
              >
                {english ? ['Orthonormal', 'Orthogonal, non-unit', 'Oblique'][i] : p.name}
              </button>
            ))}
          </div>
          <Slider label={english ? 'Basis rotation' : 'Giro de la base'} value={theta} min={-180} max={180} step={1} onChange={setTheta} format={(x) => `${x.toFixed(0)}°`} color={C.b1} />
          <ControlGroup title={english ? 'Deform the basis' : 'Deformar la base'}>
            <Slider label={english ? 'Deviation from right angle' : 'Desviación del ángulo recto'} value={skew} min={-50} max={50} step={1} onChange={setSkew} format={(x) => `${x.toFixed(0)}°`} color={C.b2} />
            <Slider label={english ? 'Length of $\\vb{b}_2$' : 'Longitud de $\\vb{b}_2$'} value={len2} min={0.4} max={2} step={0.05} onChange={setLen2} color={C.b2} />
          </ControlGroup>
          <Toggle label={english ? 'True coordinates' : 'Coordenadas verdaderas'} checked={showCoords} onChange={setShowCoords} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{G} = \\begin{bmatrix} ${num(g11, 2)} & ${num(g12, 2)} \\\\ ${num(g12, 2)} & ${num(g22, 2)} \\end{bmatrix}`} caption={english ? 'Gram matrix, $g_{ij} = \\inner{\\vb{b}_i}{\\vb{b}_j}$' : 'Matriz de Gram, $g_{ij} = \\inner{\\vb{b}_i}{\\vb{b}_j}$'} />
          <ControlGroup title={english ? 'Shadows and coordinates' : 'Sombras y coordenadas'}>
            <Readout label={english ? '$\\inner{\\vb{v}}{\\vb{b}_1}$ and $c_1$' : '$\\inner{\\vb{v}}{\\vb{b}_1}$ y $c_1$'} value={`${fixU(s1, 2)} | ${fixU(c1, 2)}`} color={C.b1} />
            <Readout label={english ? '$\\inner{\\vb{v}}{\\vb{b}_2}$ and $c_2$' : '$\\inner{\\vb{v}}{\\vb{b}_2}$ y $c_2$'} value={`${fixU(s2, 2)} | ${fixU(c2, 2)}`} color={C.b2} />
          </ControlGroup>
          <Readout label={english ? 'Error in sum of shadows' : 'Error de la suma de sombras'} value={fixU(err, 3)} color={C.y} emphasis />
          <ControlGroup title="Parseval">
            <Readout label="$\norm{\vb{v}}^2$" value={fixU(nv2, 3)} />
            <Readout label="$\inner{\vb{v}}{\vb{b}_1}^2 + \inner{\vb{v}}{\vb{b}_2}^2$" value={fixU(pars, 3)} />
          </ControlGroup>
          {orthonormal ? (
            <Callout tone="good">
              <RichText text={english ? 'Orthonormal basis: $\\mat{G} = \\mat{I}$, shadows are coordinates and Parseval holds.' : 'Base ortonormal: $\\mat{G} = \\mat{I}$, las sombras son las coordenadas y se cumple Parseval.'} />
            </Callout>
          ) : (
            <Callout tone="warn">
              <RichText text={Math.abs(skew) < 1e-9 ? (english ? 'Orthogonal but non-unit: the term $\\inner{\\vb{v}}{\\vb{b}_2}\\vb{b}_2$ is multiplied by $\\norm{\\vb{b}_2}^2$. The true coordinate is $c_2 = \\inner{\\vb{v}}{\\vb{b}_2}/\\norm{\\vb{b}_2}^2$.' : 'Ortogonal pero no unitaria: el término $\\inner{\\vb{v}}{\\vb{b}_2}\\vb{b}_2$ sale multiplicado por $\\norm{\\vb{b}_2}^2$. La coordenada verdadera es $c_2 = \\inner{\\vb{v}}{\\vb{b}_2}/\\norm{\\vb{b}_2}^2$.') : (english ? 'Oblique basis: $\\mat{G} \\neq \\mat{I}$ and shadows are no longer coordinates. The true coordinates solve $\\mat{G}\\vb{c} = (\\inner{\\vb{v}}{\\vb{b}_i})_i$.' : 'Base oblicua: $\\mat{G} \\neq \\mat{I}$ y las sombras ya no son coordenadas. Las verdaderas resuelven $\\mat{G}\\vb{c} = (\\inner{\\vb{v}}{\\vb{b}_i})_i$.')} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: '$\\vb{v}$', color: C.x, kind: 'arrow' },
            { label: '$\\inner{\\vb{v}}{\\vb{b}_1}\\vb{b}_1$', color: C.b1, kind: 'line' },
            { label: '$\\inner{\\vb{v}}{\\vb{b}_2}\\vb{b}_2$', color: C.b2, kind: 'line' },
            { label: english ? 'sum of shadows' : 'suma de sombras', color: C.result, kind: 'dot' },
            ...(err > 0.02 ? [{ label: 'error', color: C.y, kind: 'dash' as const }] : []),
            ...(showCoords ? [{ label: english ? 'true coordinates' : 'coordenadas verdaderas', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
      <Plot x={[-3, 3.4]} y={[-2.4, 3.4]} grid="major" xStep={1} yStep={1} ariaLabel={english ? 'A vector, a basis, and the shadows on each basis vector' : 'Un vector, una base y las sombras del vector sobre cada vector de la base'}>
        <Parametric f={(s) => r9v([Math.cos(s), Math.sin(s)])} color="var(--ink-3)" width={1} dashed />
        <InfiniteLine point={[0, 0]} direction={b1} color={C.b1} width={1} opacity={0.45} />
        <InfiniteLine point={[0, 0]} direction={b2} color={C.b2} width={1} opacity={0.45} />
        {/* perpendiculares de v a cada recta */}
        <Segment from={v} to={foot1} color="var(--ink-3)" width={1} dashed />
        <Segment from={v} to={foot2} color="var(--ink-3)" width={1} dashed />
        {Math.hypot(foot1[0], foot1[1]) > 0.15 && Math.hypot(v[0] - foot1[0], v[1] - foot1[1]) > 0.15 && <RightAngleMark at={foot1} u={[-foot1[0], -foot1[1]]} v={[v[0] - foot1[0], v[1] - foot1[1]]} size={7} />}
        {Math.hypot(foot2[0], foot2[1]) > 0.15 && Math.hypot(v[0] - foot2[0], v[1] - foot2[1]) > 0.15 && <RightAngleMark at={foot2} u={[-foot2[0], -foot2[1]]} v={[v[0] - foot2[0], v[1] - foot2[1]]} size={7} />}
        {showCoords && (
          <>
            <Segment from={P1} to={v} color="var(--ink-2)" width={1.25} dashed />
            <Segment from={P2} to={v} color="var(--ink-2)" width={1.25} dashed />
            <PointMark at={P1} r={3.5} color="var(--ink-2)" />
            <PointMark at={P2} r={3.5} color="var(--ink-2)" />
          </>
        )}
        {/* sombras apiladas punta con cola */}
        <Segment from={[0, 0]} to={c1v} color={C.b1} width={6} opacity={0.55} />
        <Segment from={c1v} to={rec} color={C.b2} width={6} opacity={0.55} />
        {err > 0.02 && <Arrow from={rec} to={v} color={C.y} width={1.75} dashed headSize={8} />}
        <PointMark at={rec} r={5} color={C.result} />
        <Arrow to={b2} color={C.b2} width={2.5} label="\vb{b}_2" labelOffset={[-26, -14]} />
        <Arrow to={b1} color={C.b1} width={2.5} />
        <Draggable
          value={b1}
          onChange={(p) => setTheta(r9(Math.round((Math.atan2(p[1], p[0]) * 180) / Math.PI)))}
          constrain={(p) => {
            const n = Math.hypot(p[0], p[1]) || 1;
            return [p[0] / n, p[1] / n];
          }}
          color={C.b1}
          r={5.5}
          label="\vb{b}_1"
          labelOffset={[Math.sin(th) * 16 - 4, Math.cos(th) * 16 - 2]}
          name={english ? 'vector b1 (rotate the basis)' : 'vector b1 (gira la base)'}
        />
        <DraggableVector value={v} onChange={setV} color={C.x} label="\vb{v}" snap={0.1} name="vector v" />
      </Plot>
    </Widget>
  );
}
