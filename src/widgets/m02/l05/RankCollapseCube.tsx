import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { Widget, Slider, Button, Segmented, Readout, LiveTex, Callout, RichText, Legend, ControlGroup, useThemeTokens, useTween, ROLE, fmt, type Vec3 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { WheelZoomWithModifier, OrbitTarget, SubspaceShape, Dot } from './parts3d';
import { svd, numericalRank, add3, sub3, scale3, lerp3, norm3, det3, SUB, SUB_IDX, texN, useElementWidth, type Mat } from './lib';

/*
  Aplastar el cubo.
  Pregunta: ¿qué se pierde cuando una columna pasa a ser combinación de las demás? El cubo unidad se transforma en
  el sólido que generan las columnas de A (con «Antes / Después» se ve la deformación continua de I a A). Con el
  primer deslizador, a3 se acerca al plano de a1 y a2 y el sólido se aplana; con el segundo, a2 se alinea con a1 y
  todo cae sobre una recta. En rojo, la dirección v que menos se estira y segmentos del cubo paralelos a ella: al
  transformar, se encogen, y cuando el rango baja se reducen a puntos. Esa dirección es entonces el núcleo.
*/

const A1: Vec3 = [1.35, 0.6, 0.1];
const A2: Vec3 = [-0.35, 1.3, 0.15];
const A3: Vec3 = [0.1, -0.2, 1.3];
const ALPHA = 0.5; // destino de a3: ALPHA a1 + BETA a2
const BETA = 0.6;
const GAMMA = -0.5; // destino de a2: GAMMA a1
const T1_0 = 0.6;

const CAM: Vec3 = [5.0, -0.9, 3.1];
const TARGET: Vec3 = [0.4, 0.75, 0.45];
// en pantallas estrechas la cámara se aleja para que el sólido quepa entero
const CAM_NARROW: Vec3 = [6.4, -1.4, 3.9];

const fromCols = (c1: Vec3, c2: Vec3, c3: Vec3): Mat => [0, 1, 2].map((i) => [c1[i], c2[i], c3[i]]);
const apply = (M: Mat, p: Vec3): Vec3 => [0, 1, 2].map((i) => M[i][0] * p[0] + M[i][1] * p[1] + M[i][2] * p[2]) as Vec3;

/** Paralelepípedo (zonotopo) generado por tres vectores: la imagen del cubo unidad. */
function Zonotope({ a, b, c, color }: { a: Vec3; b: Vec3; c: Vec3; color: string }) {
  const { geom, edges } = useMemo(() => {
    const v = (i: number, j: number, k: number): Vec3 => add3(add3(scale3(a, i), scale3(b, j)), scale3(c, k));
    const faces: Vec3[][] = [
      [v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)],
      [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
      [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
      [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)],
      [v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)],
      [v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)],
    ];
    const pos: number[] = [];
    for (const f of faces) pos.push(...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const E: [Vec3, Vec3][] = [];
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      E.push([v(i, j, 0), v(i, j, 1)], [v(i, 0, j), v(i, 1, j)], [v(0, i, j), v(1, i, j)]);
    }
    return { geom: g, edges: E };
  }, [a.join(), b.join(), c.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group>
      <mesh geometry={geom}>
        <meshStandardMaterial color={color} transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} roughness={0.85} />
      </mesh>
      {edges.map(([p, q], i) => (
        <Line key={i} points={[p, q]} color={color} lineWidth={1.3} transparent opacity={0.9} />
      ))}
    </group>
  );
}

/** Cubo unidad del dominio, en alambre fino discontinuo (referencia fija). */
function UnitCube({ color }: { color: string }) {
  const edges = useMemo(() => {
    const out: [Vec3, Vec3][] = [];
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      out.push([[i, j, 0], [i, j, 1]], [[i, 0, j], [i, 1, j]], [[0, i, j], [1, i, j]]);
    }
    return out;
  }, []);
  return (
    <group>
      {edges.map(([p, q], i) => (
        <Line key={i} points={[p, q]} color={color} lineWidth={1} transparent opacity={0.6} dashed dashSize={0.06} gapSize={0.05} />
      ))}
    </group>
  );
}

/** Segmento de la recta p + t d dentro del cubo unidad [0, 1]³ (null si no lo corta). */
function clipToCube(p: Vec3, d: Vec3): [Vec3, Vec3] | null {
  let lo = -Infinity;
  let hi = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) {
      if (p[i] < 0 || p[i] > 1) return null;
      continue;
    }
    const a = (0 - p[i]) / d[i];
    const b = (1 - p[i]) / d[i];
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  }
  if (!(hi > lo + 1e-6)) return null;
  return [add3(p, scale3(d, lo)), add3(p, scale3(d, hi))];
}

/** Vector escalado para que su mayor componente valga 1 (más legible que el normalizado). */
function niceDir(v: Vec3): Vec3 {
  const k = v.reduce((bi, x, i) => (Math.abs(x) > Math.abs(v[bi]) ? i : bi), 0);
  const s = v[k] !== 0 ? 1 / v[k] : 1;
  return v.map((x) => x * s) as Vec3;
}

export default function RankCollapseCube({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const [t1, setT1] = useState(T1_0);
  const [t2, setT2] = useState(0);
  const [view, setView] = useState<'antes' | 'despues'>('despues');
  const tau = useTween(view === 'despues' ? 1 : 0, 900);
  const anim = useRef<number | null>(null);
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>(700);
  const narrow = sceneW < 520;

  // animación corta de los deslizadores hacia (g1, g2)
  const animateTo = (g1: number, g2: number) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    setView('despues');
    const s1 = t1;
    const s2 = t2;
    const t0 = performance.now();
    const D = 900;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / D);
      const e = 1 - (1 - u) ** 3;
      setT1(s1 + (g1 - s1) * e);
      setT2(s2 + (g2 - s2) * e);
      if (u < 1) anim.current = requestAnimationFrame(step);
      else anim.current = null;
    };
    anim.current = requestAnimationFrame(step);
  };
  useEffect(
    () => () => {
      if (anim.current) cancelAnimationFrame(anim.current);
    },
    [],
  );

  const a1 = A1;
  const a2 = lerp3(A2, scale3(A1, GAMMA), t2);
  const a3 = lerp3(A3, add3(scale3(A1, ALPHA), scale3(a2, BETA)), t1);
  const A = fromCols(a1, a2, a3);
  const S = useMemo(() => svd(A), [A.flat().join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = numericalRank(S.s, 1e-7);
  const vol = Math.abs(det3(A));
  const sMin = S.s[2];
  const vRaw: Vec3 = [S.V[0][2], S.V[1][2], S.V[2][2]];
  // orientación estable de v (hacia z ≥ 0)
  const v = (vRaw[2] < 0 || (vRaw[2] === 0 && vRaw[0] < 0) ? scale3(vRaw, -1) : vRaw) as Vec3;
  const w1: Vec3 = [S.V[0][0], S.V[1][0], S.V[2][0]];

  // estado intermedio de la deformación: M(τ) = (1 − τ) I + τ A
  const M: Mat = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (1 - tau) * (i === j ? 1 : 0) + tau * A[i][j]));
  const m1 = apply(M, [1, 0, 0]);
  const m2 = apply(M, [0, 1, 0]);
  const m3 = apply(M, [0, 0, 1]);

  // segmentos del cubo paralelos a v (por el centro y dos puntos vecinos)
  const C0: Vec3 = [0.5, 0.5, 0.5];
  const fibers = [C0, add3(C0, scale3(w1, 0.28)), add3(C0, scale3(w1, -0.28))]
    .map((p) => clipToCube(p, v))
    .filter((f): f is [Vec3, Vec3] => f !== null);

  const cols = (Mx: Mat, idx: number[]) => idx.map((j) => [Mx[0][j], Mx[1][j], Mx[2][j]] as Vec3);
  const colBasis = cols(S.U, [0, 1, 2].slice(0, r));
  const nullBasis = cols(S.V, [0, 1, 2].slice(r));

  const reset = () => {
    if (anim.current) cancelAnimationFrame(anim.current);
    setT1(T1_0);
    setT2(0);
    setView('despues');
  };

  const c = { e1: t.viz[1], e2: t.viz[2], e3: t.viz[6], res: t.viz[SUB_IDX.result], null: t.viz[SUB_IDX.null], col: t.viz[SUB_IDX.col] };
  const tip = (p: Vec3, d = 0.26): Vec3 => (norm3(p) > 1e-6 ? add3(p, scale3(p, d / norm3(p))) : p);
  const after = tau > 0.98;

  let status: ReactNode;
  if (r === 3)
    status = (
      <Callout tone="good">
        <RichText text={(en ? `Rank 3: volume ${fmt(vol, 2)}, no direction is lost. The red one, $\\vb{v}$, is stretched the least: $\\norm{\\mat{A}\\vb{v}} = ${texN(sMin, 2)}$.` : `Rango 3: volumen ${fmt(vol, 2)}, ninguna dirección se pierde. La roja, $\\vb{v}$, es la que menos se estira: $\\norm{\\mat{A}\\vb{v}} = ${texN(sMin, 2)}$.`)} />
      </Callout>
    );
  else if (r === 2) {
    const n = niceDir(nullBasis[0]);
    status = (
      <Callout tone="warn">
        <RichText text={(en ? `Rank 2: the solid is flat (volume 0) and each red segment maps to a single point. $\\nullsp(\\mat{A}) = \\spn\\{(${n.map((x) => texN(x, 2)).join(',\\ ')})\\}$.` : `Rango 2: el sólido es plano (volumen 0) y cada segmento rojo va a un solo punto. $\\nullsp(\\mat{A}) = \\spn\\{(${n.map((x) => texN(x, 2)).join(',\\ ')})\\}$.`)} />
      </Callout>
    );
  } else
    status = (
      <Callout tone="warn">
        <RichText text={en ? "Rank 1: everything falls onto a line and the null space is a whole plane: two independent directions are lost." : "Rango 1: todo cae sobre una recta y el núcleo es un plano entero: se pierden dos direcciones independientes."} />
      </Callout>
    );

  return (
    <Widget
      locale={locale}
      hint={en ? "Move the sliders or use the buttons; Before and After animate the deformation. Drag to rotate the scene." : "Mueve los deslizadores o usa los botones; «Antes» y «Después» animan la deformación. Gira la escena arrastrando."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={en ? "Transformation" : "Transformación"}
            value={view}
            onChange={setView}
            options={[
              { value: 'antes', label: (en ? 'Before' : 'Antes') },
              { value: 'despues', label: (en ? 'After' : 'Después') },
            ]}
          />
          <ControlGroup title={en ? "Columns of $\\mat{A}$" : "Columnas de $\\mat{A}$"}>
            <Slider label="$\vb{a}_3 \to 0.5\,\vb{a}_1 + 0.6\,\vb{a}_2$" value={t1} min={0} max={1} step={0.01} onChange={setT1} color={ROLE.e3} format={(x) => `${Math.round(100 * x)} %`} />
            <Slider label="$\vb{a}_2 \to -0.5\,\vb{a}_1$" value={t2} min={0} max={1} step={0.01} onChange={setT2} color={ROLE.e2} format={(x) => `${Math.round(100 * x)} %`} />
          </ControlGroup>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Button onClick={() => animateTo(0, 0)}>{en ? "Cube" : "Cubo"}</Button>
            <Button onClick={() => animateTo(1, 0)}>{en ? "Flatten to a plane" : "Aplanar a un plano"}</Button>
            <Button onClick={() => animateTo(1, 1)}>{en ? "Flatten to a line" : "Aplanar a una recta"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${[0, 1, 2].map((i) => A[i].map((x) => texN(x, 2)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`} />
          <Readout label={en ? "Rank $r$" : "Rango $r$"} value={String(r)} emphasis />
          <Readout label={en ? "Volume $\\abs{\\det\\mat{A}}$" : "Volumen $\\abs{\\det\\mat{A}}$"} value={vol < 5e-4 ? '0.000' : fmt(vol, 3)} />
          <Readout label="$\dim\nullsp(\mat{A}) = 3 - r$" value={String(3 - r)} color={SUB.null} />
          <Readout label={en ? "$\\norm{\\mat{A}\\vb{v}}$ (red direction)" : "$\\norm{\\mat{A}\\vb{v}}$ (dirección roja)"} value={sMin < 5e-4 ? '0.000' : fmt(sMin, 3)} />
          {status}
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: (en ? 'unit cube' : 'cubo unidad'), color: 'var(--ink-3)', kind: 'dash' },
            { label: (en ? 'its image' : 'su imagen'), color: SUB.result, kind: 'area' },
            { label: r < 3 ? (en ? 'segments parallel to $\\nullsp(\\mat{A})$' : 'segmentos paralelos a $\\nullsp(\\mat{A})$') : (en ? 'segments parallel to $\\vb{v}$' : 'segmentos paralelos a $\\vb{v}$'), color: SUB.null, kind: 'line' },
            ...(r < 3 ? [{ label: '$\\col(\\mat{A})$', color: SUB.col, kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <div ref={sceneRef}>
      <Scene3D height={narrow ? 400 : 530} extent={2} camera={narrow ? CAM_NARROW : CAM} ariaLabel={en ? "The unit cube, its image under A and segments parallel to the direction that is most compressed" : "El cubo unidad, su imagen por A y los segmentos paralelos a la dirección que más se aplasta"}>
        <WheelZoomWithModifier />
        <OrbitTarget target={TARGET} />
        <UnitCube color={t.ink3} />
        {after && r < 3 && <SubspaceShape basis={colBasis} color={c.col} size={1.9} opacity={0.08} lineWidth={2.4} />}
        <Zonotope a={m1} b={m2} c={m3} color={c.res} />
        {/* recta de v por el origen, transformada: con rango deficiente se reduce al origen */}
        {(() => {
          const P = apply(M, scale3(v, -1.8));
          const Q = apply(M, scale3(v, 1.8));
          return norm3(sub3(P, Q)) > 0.03 ? <Line points={[P, Q]} color={c.null} lineWidth={1.6} dashed dashSize={0.1} gapSize={0.07} transparent opacity={0.85} /> : null;
        })()}
        {fibers.map(([p, q], i) => {
          const P = apply(M, p);
          const Q = apply(M, q);
          const collapsed = norm3(sub3(P, Q)) < 0.025;
          return (
            <group key={i}>
              {collapsed ? (
                <Dot at={P} color={c.null} r={0.055} />
              ) : (
                <>
                  <Line points={[P, Q]} color={c.null} lineWidth={3} />
                  <Dot at={P} color={c.null} r={0.035} />
                  <Dot at={Q} color={c.null} r={0.035} />
                </>
              )}
            </group>
          );
        })}
        <Arrow3D to={m1} color={c.e1} width={0.04} />
        <Arrow3D to={m2} color={c.e2} width={0.04} />
        <Arrow3D to={m3} color={c.e3} width={0.04} />
        <Label3D at={tip(m1)} tex={after ? '\\vb{a}_1' : '\\vb{e}_1'} />
        {norm3(m2) > 0.15 && <Label3D at={tip(m2)} tex={after ? '\\vb{a}_2' : '\\vb{e}_2'} />}
        <Label3D at={tip(m3)} tex={after ? '\\vb{a}_3' : '\\vb{e}_3'} />
      </Scene3D>
      </div>
    </Widget>
  );
}
