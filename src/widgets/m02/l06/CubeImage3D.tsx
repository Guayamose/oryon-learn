import { useMemo, useState } from 'react';
import {
  Widget,
  MatrixInput,
  Slider,
  Segmented,
  Select,
  Readout,
  Callout,
  RichText,
  Legend,
  useThemeTokens,
  useTween,
  ROLE,
  rng,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { SIGN, signColor, col3, fromCols3, det3, lerpM, matVec3, projectOntoSpan, scale3, add3, norm3, cross3, num, signedNum, I3, useElementWidth, labelStyle, type M3 } from './lib';
import { Parallelepiped, PointCloud, Quad3D, WheelZoomWithModifier, OrbitTarget } from './lib3d';

/*
  Interactivo 2 de m02-l06: el cubo unidad y su imagen por una matriz 3×3.
  Pregunta: ¿por qué |det A| es el volumen del paralelepípedo y qué ocurre cuando det A = 0?
  Un cubo relleno de puntos uniformes se transforma en el paralelepípedo generado por las columnas de A.
  El deslizador λ lleva la tercera columna hacia el plano de las otras dos: el determinante decrece linealmente,
  (1 − λ) det A, se anula en λ = 1 (el sólido se aplana) y cambia de signo después (la imagen sale «en espejo»).
  Los mismos N puntos ocupan |det A| veces más volumen: su densidad se divide por |det A|.
*/

const N = 600;
const CUBE_PTS: Vec3[] = (() => {
  const r = rng(11);
  return Array.from({ length: N }, () => [r.uniform(), r.uniform(), r.uniform()] as Vec3);
})();

const PRESETS: Record<string, { label: string; m: M3 }> = {
  inicial: {
    label: 'La del principio',
    m: [
      [1.5, 0.5, 0.2],
      [0.3, 1.4, -0.2],
      [0, 0.4, 1.2],
    ],
  },
  cizalla: {
    label: 'Cizalla (det = 1)',
    m: [
      [1, 0.8, 0.4],
      [0, 1, 0.6],
      [0, 0, 1],
    ],
  },
  escalado: {
    label: 'Escalado diag(2, 1, 0.5)',
    m: [
      [2, 0, 0],
      [0, 1, 0],
      [0, 0, 0.5],
    ],
  },
  intercambio: {
    label: 'Intercambiar x e y',
    m: [
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
  },
  reflexion: {
    label: 'Reflexión z → −z',
    m: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
    ],
  },
  singular: {
    label: 'Columnas coplanarias',
    m: [
      [1.5, 0.2, 1.7],
      [0.2, 1.2, 1.4],
      [0.1, 0.3, 0.4],
    ],
  },
};

const CAM_WIDE: { position: Vec3; target: Vec3 } = { position: [3.9, -3.9, 3.0], target: [0.85, 0.75, 0.45] };
const CAM_NARROW: { position: Vec3; target: Vec3 } = { position: [4.6, -4.6, 3.5], target: [0.85, 0.75, 0.45] };

/** Cubo unidad y su imagen por A, con λ para aplastar la tercera columna sobre el plano de las otras dos. */
export default function CubeImage3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const [M, setM] = useState<M3>(PRESETS.inicial.m);
  const [preset, setPreset] = useState('inicial');
  const [lambda, setLambda] = useState(0);
  const [view, setView] = useState<'cubo' | 'imagen'>('imagen');
  const s = useTween(view === 'imagen' ? 1 : 0, 900);
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>();
  const narrow = sceneW < 520;

  const a1 = col3(M, 0);
  const a2 = col3(M, 1);
  const a3 = col3(M, 2);
  const p3 = projectOntoSpan(a3, a1, a2);
  const a3l = add3(scale3(a3, 1 - lambda), scale3(p3, lambda));
  const Ml = fromCols3(a1, a2, a3l);
  const d0 = det3(M);
  const d = det3(Ml);
  // en λ = 1 la tercera columna está en el plano: el determinante es 0 salvo restos de redondeo
  const dShown = Math.abs(d) < 1e-9 ? 0 : d;
  const flat = Math.abs(dShown) < 1e-9;
  const shown = lerpM(I3(), Ml, s) as M3;
  const c1 = col3(shown, 0);
  const c2 = col3(shown, 1);
  const c3 = col3(shown, 2);
  const dNow = det3(shown);
  const pts = useMemo(() => CUBE_PTS.map((p) => matVec3(shown, p)), [shown.flat().join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const faceColor = dNow > 1e-9 ? t.divPos : dNow < -1e-9 ? t.divNeg : t.ink3;

  // plano de a₁ y a₂ (hacia el que se lleva a₃), dibujado como un paralelogramo amplio
  const n12 = cross3(a1, a2);
  const showPlane = lambda > 0.005 && norm3(n12) > 1e-6 && s > 0.5;
  const planeCorners: [Vec3, Vec3, Vec3, Vec3] = [
    add3(scale3(a1, -0.35), scale3(a2, -0.35)),
    add3(scale3(a1, 1.35), scale3(a2, -0.35)),
    add3(scale3(a1, 1.35), scale3(a2, 1.35)),
    add3(scale3(a1, -0.35), scale3(a2, 1.35)),
  ];

  const tip = (v: Vec3, k = 0.3): Vec3 => {
    const n = norm3(v);
    return n < 1e-6 ? v : add3(v, scale3(v, k / n));
  };

  const reset = () => {
    setM(PRESETS.inicial.m);
    setPreset('inicial');
    setLambda(0);
    setView('imagen');
  };

  const orient = flat ? (en ? 'none (flat)' : 'ninguna (plano)') : dShown > 0 ? (en ? 'preserved' : 'se conserva') : (en ? 'reversed' : 'se invierte');
  const density = flat ? `${N} → ∞` : `${N} → ${num(N / Math.abs(dShown), 0)}`;
  const moving = s > 0.001 && s < 0.999;

  return (
    <Widget
      locale={locale}
      hint={en ? "Rotate the scene by dragging the background (Ctrl + wheel zooms). Drag the numbers in $\\mat{A}$ and move $\\lambda$ to 1 and beyond." : "Gira la escena arrastrando el fondo (Ctrl + rueda acerca). Arrastra los números de $\\mat{A}$ y lleva $\\lambda$ hasta 1 y más allá."}
      onReset={reset}
      controls={
        <>
          <div>
            <span style={labelStyle}>
              <RichText text={en ? "Matrix $\\mat{A} = [\\,\\vb{a}_1\\;\\vb{a}_2\\;\\vb{a}_3\\,]$" : "Matriz $\\mat{A} = [\\,\\vb{a}_1\\;\\vb{a}_2\\;\\vb{a}_3\\,]$"} />
            </span>
            <MatrixInput
              value={M}
              onChange={(m) => {
                setM(m as M3);
                setPreset('custom');
              }}
              columnColors={[ROLE.e1, ROLE.e2, ROLE.e3]}
              step={0.1}
              min={-2.5}
              max={2.5}
              digits={1}
              name="A"
            />
          </div>
          <Select
            label={en ? "Examples" : "Ejemplos"}
            value={preset}
            onChange={(p) => {
              if (p === 'custom') return;
              setPreset(p);
              setM(PRESETS[p].m);
              setLambda(0);
            }}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom', label: en ? 'Custom' : 'Personalizada' }] : []),
              ...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? ({ inicial: 'Initial matrix', cizalla: 'Shear (det = 1)', escalado: 'Scaling diag(2, 1, 0.5)', intercambio: 'Swap x and y', reflexion: 'Reflection z → −z', singular: 'Coplanar columns' } as Record<string, string>)[k] : v.label })),
            ]}
          />
          <Slider label={en ? "Flatten $\\vb{a}_3$ toward the plane of $\\vb{a}_1, \\vb{a}_2$: $\\lambda$" : "Aplastar $\\vb{a}_3$ hacia el plano de $\\vb{a}_1, \\vb{a}_2$: $\\lambda$"} value={lambda} min={0} max={1.6} step={0.01} onChange={setLambda} color={ROLE.e3} />
          <Segmented
            label={en ? "Show" : "Mostrar"}
            value={view}
            onChange={setView}
            options={[
              { value: 'cubo', label: en ? 'Cube $[0,1]^3$' : 'Cubo $[0,1]^3$' },
              { value: 'imagen', label: en ? 'Its image under $\\mat{A}$' : 'Su imagen por $\\mat{A}$' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\det \mat{A}$" value={signedNum(dShown, 3)} emphasis color={signColor(dShown)} />
          <Readout label={en ? "Volume $= \\abs{\\det \\mat{A}}$" : "Volumen $= \\abs{\\det \\mat{A}}$"} value={num(Math.abs(dShown), 3)} />
          {lambda > 0 && <Readout label="$(1 - \lambda)\det \mat{A}_{\lambda = 0}$" value={`${num(1 - lambda)} × ${num(d0, 3)}`} />}
          <Readout label={en ? "Orientation" : "Orientación"} value={orient} />
          <Readout label={en ? "Points per unit³" : "Puntos por unidad³"} value={density} />
          {flat ? (
            <Callout tone="warn">
              <RichText text={en ? "$\\det \\mat{A} = 0$: the three columns lie in a plane and the cube is flattened onto it. Distinct points map to the same place and $\\mat{A}$ is not invertible." : "$\\det \\mat{A} = 0$: las tres columnas están en un plano y el cubo se aplasta sobre él. Puntos distintos van al mismo sitio y $\\mat{A}$ no se puede invertir."} />
            </Callout>
          ) : dShown < 0 ? (
            <Callout tone="info">
              <RichText text={en ? "$\\det \\mat{A} < 0$: the triple $(\\vb{a}_1, \\vb{a}_2, \\vb{a}_3)$ is left-handed and the image is a mirror image of the cube, like a left hand versus a right hand." : "$\\det \\mat{A} < 0$: la terna $(\\vb{a}_1, \\vb{a}_2, \\vb{a}_3)$ es levógira y la imagen es una versión en espejo del cubo, como una mano izquierda frente a una derecha."} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: en ? 'unit cube (volume 1)' : 'cubo unidad (volumen 1)', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'image, $\\det > 0$' : 'imagen, $\\det > 0$', color: SIGN.pos, kind: 'area' },
            { label: en ? 'image, $\\det < 0$' : 'imagen, $\\det < 0$', color: SIGN.neg, kind: 'area' },
            { label: en ? 'uniform points' : 'puntos uniformes', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
      <div ref={sceneRef}>
        <Scene3D key={narrow ? 'estrecha' : 'ancha'} height={narrow ? 360 : 410} extent={2} camera={narrow ? CAM_NARROW.position : CAM_WIDE.position} ariaLabel={en ? "Unit cube, its points and their image under matrix A" : "Cubo unidad, sus puntos y su imagen por la matriz A"}>
          <WheelZoomWithModifier />
          <OrbitTarget target={narrow ? CAM_NARROW.target : CAM_WIDE.target} />
          <Parallelepiped a={[1, 0, 0]} b={[0, 1, 0]} c={[0, 0, 1]} color={t.ink2} faceOpacity={0} edgeOpacity={0.9} edgeWidth={1.4} dashed />
          {showPlane && <Quad3D corners={planeCorners} color={t.ink3} opacity={0.1} edgeOpacity={0.45} />}
          <Parallelepiped a={c1} b={c2} c={c3} color={faceColor} faceOpacity={0.2} edgeOpacity={0.95} edgeWidth={1.6} />
          <PointCloud points={pts} color={t.ink2} size={narrow ? 2.8 : 3.2} opacity={0.75} />
          <Arrow3D to={c1} color={t.viz[1]} width={0.04} />
          <Arrow3D to={c2} color={t.viz[2]} width={0.04} />
          <Arrow3D to={c3} color={t.viz[6]} width={0.04} />
          {s > 0.98 && (
            <>
              <Label3D at={tip(c1)} tex="\vb{a}_1" />
              <Label3D at={tip(c2)} tex="\vb{a}_2" />
              <Label3D at={tip(c3)} tex={lambda > 0 ? '\\vb{a}_3(\\lambda)' : '\\vb{a}_3'} />
            </>
          )}
          {s < 0.02 && (
            <>
              <Label3D at={[1.3, 0, 0]} tex="\vb{e}_1" />
              <Label3D at={[0, 1.3, 0]} tex="\vb{e}_2" />
              <Label3D at={[0, 0, 1.3]} tex="\vb{e}_3" />
            </>
          )}
        </Scene3D>
      </div>
      <div style={{ padding: '0.5rem 0.25rem 0', textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
        <RichText
          text={
            moving
              ? (en ? `Transition: drawing $(1-s)\\mat{I} + s\\mat{A}$, with $\\det = ${num(dNow, 3).replace('−', '-')}$ at this instant.` : `Transición: se dibuja $(1-s)\\mat{I} + s\\mat{A}$, con $\\det = ${num(dNow, 3).replace('−', '-')}$ en este instante.`)
              : s >= 0.999
                ? flat
                  ? (en ? `The ${N} points have fallen onto a plane: volume 0.` : `Los ${N} puntos han caído sobre un plano: volumen 0.`)
                  : (en ? `The same ${N} points now occupy a volume $${num(Math.abs(dShown), 3)}$: their density has been divided by $\\abs{\\det \\mat{A}}$.` : `Los mismos ${N} puntos ocupan ahora un volumen $${num(Math.abs(dShown), 3)}$: su densidad se ha dividido por $\\abs{\\det \\mat{A}}$.`)
                : (en ? `${N} uniform points in the unit cube, of volume 1.` : `${N} puntos uniformes en el cubo unidad, de volumen 1.`)
          }
        />
      </div>
    </Widget>
  );
}
