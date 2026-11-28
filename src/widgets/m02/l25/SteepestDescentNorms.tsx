import { useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Parametric,
  Polygon,
  Segment,
  PointMark,
  InfiniteLine,
  Slider,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  type Vec2,
} from '@/widgets/kit';
import { num, useNarrow } from './lib';

/*
  Interactivo 4 de m02-l25: máximo descenso según la norma.
  Pregunta: si solo puedo mover los pesos una distancia fija, ¿en qué dirección bajo más deprisa? Depende de cómo
  mida la distancia.
  Por la desigualdad de von Neumann, el maximizador de ⟨G, D⟩ comparte vectores singulares con G = U diag(σ₁, σ₂)Vᵀ,
  así que el problema vive en el plano (d₁, d₂) de los valores singulares de D: ⟨G, D⟩ = σ₁d₁ + σ₂d₂. Las bolas
  unidad de Frobenius, espectral y nuclear son ahí el disco, el cuadrado y el rombo, y los maximizadores, G/‖G‖_F,
  UVᵀ y u₁v₁ᵀ. A la derecha, cómo transforma cada dirección el círculo unidad: una elipse con la forma de G, un
  círculo (UVᵀ es ortogonal) o un segmento (rango uno).
*/

const C_G = 'var(--viz-2)';
const C_F = 'var(--viz-1)';
const C_S = 'var(--viz-5)';
const C_N = 'var(--viz-3)';
const C_P = 'var(--viz-7)';
const DEF = { g: [1.35, 0.5] as Vec2, showP: false, p: 4 };
const TU = (35 * Math.PI) / 180;
const TV = (-20 * Math.PI) / 180;

const rot = (t: number, v: Vec2): Vec2 => [Math.cos(t) * v[0] - Math.sin(t) * v[1], Math.sin(t) * v[0] + Math.cos(t) * v[1]];
/** D = U diag(d) Vᵀ aplicado a x, con U = R(TU), V = R(TV) */
const applyD = (d: Vec2, x: Vec2): Vec2 => {
  const y = rot(-TV, x);
  return rot(TU, [d[0] * y[0], d[1] * y[1]]);
};
const CIRCLE: Vec2[] = Array.from({ length: 144 }, (_, i) => [Math.cos((i / 144) * 2 * Math.PI), Math.sin((i / 144) * 2 * Math.PI)]);
const sgnPow = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e;

export default function SteepestDescentNorms({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [g, setG] = useState<Vec2>(DEF.g);
  const [showP, setShowP] = useState(DEF.showP);
  const [p, setP] = useState(DEF.p);
  const narrow = useNarrow();

  const [s1, s2] = g;
  const nF = Math.hypot(s1, s2);
  const dF: Vec2 = [s1 / nF, s2 / nF];
  const dS: Vec2 = [1, s2 > 1e-3 ? 1 : 0];
  // con σ₁ = σ₂ vale todo el lado del rombo; se marca su punto medio, que está en la bola nuclear
  const dN: Vec2 = s1 - s2 < 1e-3 ? [0.5, 0.5] : [1, 0];
  const nucUnique = s1 - s2 >= 1e-3;
  const specUnique = s2 > 1e-3;
  // Schatten p: el dual es Schatten q, 1/p + 1/q = 1, y el maximizador es d_i ∝ σ_i^{q−1}
  const q = p / (p - 1);
  const raw: Vec2 = [s1 ** (q - 1), s2 ** (q - 1)];
  const nP = (raw[0] ** p + raw[1] ** p) ** (1 / p);
  const dP: Vec2 = [raw[0] / nP, raw[1] / nP];
  const valP = (s1 ** q + s2 ** q) ** (1 / q);

  const vals = { F: nF, S: s1 + s2, N: s1 };
  const R = 1.55;

  const status = !specUnique
    ? { tone: 'info' as const, text: (en ? 'With $\\sigma_2 = 0$, the gradient has rank one and the spectral maximizer is no longer unique: any point on the right side of the square works.' : 'Con $\\sigma_2 = 0$ el gradiente tiene rango uno y el maximizador espectral deja de ser único: vale cualquier punto del lado derecho del cuadrado.') }
    : !nucUnique
      ? { tone: 'info' as const, text: (en ? 'With $\\sigma_1 = \\sigma_2$, the nuclear maximizer is no longer unique: the entire side of the diamond works. All three directions agree with $\\mat{U}\\mat{V}\\T$ up to scale.' : 'Con $\\sigma_1 = \\sigma_2$ el maximizador nuclear deja de ser único: vale todo el lado del rombo. Y las tres direcciones coinciden con $\\mat{U}\\mat{V}\\T$ salvo escala.') }
      : s2 / s1 < 0.15
        ? { tone: 'good' as const, text: en ? `$\\sigma_2/\\sigma_1 = ${num(s2 / s1, 2)}$: Euclidean descent almost ignores the second direction; spectral descent moves it as much as the first.` : `$\\sigma_2/\\sigma_1 = ${num(s2 / s1, 2)}$: el descenso euclídeo casi ignora la segunda dirección; el espectral la mueve tanto como la primera.` }
        : null;

  const reset = () => {
    setG(DEF.g);
    setShowP(DEF.showP);
    setP(DEF.p);
  };

  const unitCircle = (t: number): Vec2 => [Math.cos(t), Math.sin(t)];
  const v1 = rot(TV, [1, 0]);
  const v2 = rot(TV, [0, 1]);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the gradient point $(\\sigma_1, \\sigma_2)$. Each norm chooses the point on its ball furthest in the direction of $\\mat{G}$." : "Arrastra el punto $(\\sigma_1, \\sigma_2)$ del gradiente. Cada norma elige el punto de su bola más avanzado en la dirección de $\\mat{G}$."}
      controls={
        <>
          <Toggle label={en ? "Add the Schatten ball $p$" : "Añadir la bola de Schatten $p$"} checked={showP} onChange={setShowP} color={C_P} />
          {showP && <Slider label="$p$" value={p} min={1.1} max={12} step={0.1} onChange={setP} format={(v) => num(v, 1)} color={C_P} />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Singular values of $\\mat{G}$" : "Valores singulares de $\\mat{G}$"} value={`${num(s1, 2)},  ${num(s2, 2)}`} color={C_G} />
          <Readout label="Frobenius: $\max\langle\mat{G},\mat{D}\rangle = \|\mat{G}\|_F$" value={num(vals.F, 3)} color={C_F} />
          <Readout label={en ? "Spectral: $\\max\\langle\\mat{G},\\mat{D}\\rangle = \\|\\mat{G}\\|_*$" : "Espectral: $\\max\\langle\\mat{G},\\mat{D}\\rangle = \\|\\mat{G}\\|_*$"} value={num(vals.S, 3)} color={C_S} emphasis />
          <Readout label="Nuclear: $\max\langle\mat{G},\mat{D}\rangle = \|\mat{G}\|_2$" value={num(vals.N, 3)} color={C_N} />
          {showP && <Readout label={`Schatten $p$: dual Schatten $q = ${num(q, 2)}$`} value={num(valP, 3)} color={C_P} />}
          <Readout label={en ? "Ratio $d_2/d_1$: Frobenius, spectral, nuclear" : "Cociente $d_2/d_1$: Frobenius, espectral, nuclear"} value={`${num(dF[1] / dF[0], 2)},  ${num(dS[1] / dS[0], 2)},  ${num(dN[1] / dN[0], 2)}`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Plane of singular values $(d_1, d_2)$ of $\\mat{D}$" : "Plano de los valores singulares $(d_1, d_2)$ de $\\mat{D}$"} />
          </div>
          <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 320 : 380} xStep={0.5} yStep={0.5} grid="major" ticks={!narrow} ariaLabel={en ? "Unit balls for three matrix norms and their maximizers" : "Bolas unidad de tres normas matriciales y sus maximizadores"}>
            <Polygon points={[[1, 1], [-1, 1], [-1, -1], [1, -1]]} fill={C_S} fillOpacity={0.07} stroke={C_S} width={1.75} />
            <Polygon points={CIRCLE} fill={C_F} fillOpacity={0.08} stroke={C_F} width={1.75} />
            <Polygon points={[[1, 0], [0, 1], [-1, 0], [0, -1]]} fill={C_N} fillOpacity={0.1} stroke={C_N} width={1.75} />
            {showP && <Parametric f={(t) => [sgnPow(Math.cos(t), 2 / p), sgnPow(Math.sin(t), 2 / p)]} t={[0, 2 * Math.PI]} samples={500} color={C_P} width={1.75} dashed />}
            {/* rectas de nivel ⟨G, D⟩ = máximo, perpendiculares a G */}
            <InfiniteLine point={dF} direction={[-s2, s1]} color={C_F} width={1} dashed opacity={0.7} />
            <InfiniteLine point={dS} direction={[-s2, s1]} color={C_S} width={1} dashed opacity={0.7} />
            <InfiniteLine point={dN} direction={[-s2, s1]} color={C_N} width={1} dashed opacity={0.7} />
            {!specUnique && <Segment from={[1, -1]} to={[1, 1]} color={C_S} width={5} opacity={0.45} />}
            {!nucUnique && <Segment from={[1, 0]} to={[0, 1]} color={C_N} width={5} opacity={0.45} />}
            <Arrow to={dF} color={C_F} width={2.25} />
            <Arrow to={dS} color={C_S} width={2.75} />
            <Arrow to={dN} color={C_N} width={2.25} />
            {showP && <Arrow to={dP} color={C_P} width={2} />}
            <PointMark at={dS} color={C_S} r={5} label="\mat{U}\mat{V}\T" labelOffset={[8, -14]} />
            <PointMark at={dN} color={C_N} r={4.5} label="\vb{u}_1\vb{v}_1\T" labelOffset={[10, 26]} />
            <PointMark at={dF} color={C_F} r={4.5} />
            <Segment from={[0, 0]} to={g} color={C_G} width={1.5} dashed />
            <Draggable
              value={g}
              onChange={(v) => setG(v)}
              constrain={(v) => {
                const a = Math.min(1.45, Math.max(0.05, v[0]));
                return [a, Math.min(a, Math.max(0, v[1]))];
              }}
              color={C_G}
              r={7}
              label="\mat{G}"
              labelOffset={[10, -10]}
              name={en ? "gradient singular values" : "valores singulares del gradiente"}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Image of the unit circle under each $\\mat{D}$" : "Imagen del círculo unidad por cada $\\mat{D}$"} />
          </div>
          <Plot x={[-1.25, 1.25]} y={[-1.25, 1.25]} height={narrow ? 260 : 300} grid={false} ticks={false} ariaLabel={en ? "Image of the unit circle under each descent direction" : "Imagen del círculo unidad por cada dirección de descenso"}>
            <Parametric f={unitCircle} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1} dashed />
            <Polygon points={CIRCLE.map((x) => applyD(dF, x))} fill={C_F} fillOpacity={0.1} stroke={C_F} width={2} />
            <Parametric f={(t) => applyD(dS, unitCircle(t))} t={[0, 2 * Math.PI]} color={C_S} width={2.25} />
            <Parametric f={(t) => applyD(dN, unitCircle(t))} t={[0, 2 * Math.PI]} color={C_N} width={3} />
            <Arrow to={applyD(dS, v1)} color={C_S} width={1.75} />
            <Arrow to={applyD(dS, v2)} color={C_S} width={1.75} />
            <Arrow to={applyD(dF, v2)} color={C_F} width={1.75} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? 'gradient $(\\sigma_1, \\sigma_2)$' : 'gradiente $(\\sigma_1, \\sigma_2)$'), color: C_G, kind: 'dash' },
            { label: (en ? 'Frobenius: disk, $\\mat{G}/\\|\\mat{G}\\|_F$' : 'Frobenius: disco, $\\mat{G}/\\|\\mat{G}\\|_F$'), color: C_F, kind: 'line' },
            { label: (en ? 'spectral: square, $\\mat{U}\\mat{V}\\T$' : 'espectral: cuadrado, $\\mat{U}\\mat{V}\\T$'), color: C_S, kind: 'line' },
            { label: (en ? 'nuclear: diamond, $\\vb{u}_1\\vb{v}_1\\T$' : 'nuclear: rombo, $\\vb{u}_1\\vb{v}_1\\T$'), color: C_N, kind: 'line' },
            ...(showP ? [{ label: 'Schatten $p$', color: C_P, kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
