import { useMemo, useState } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import {
  Widget,
  Plot,
  Curve,
  Polygon,
  InfiniteLine,
  Slider,
  Segmented,
  Select,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  useThemeTokens,
  fmt,
  type Vec2,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Label3D } from '@/widgets/kit/Scene3D';
import { eigSym2, ellipsePoints, tnc, useElementWidth, useMounted } from './lib';
import { OrbitTarget } from './lib3d';

/*
  El cono de matrices semidefinidas.
  Pregunta: ¿qué forma tiene el conjunto de matrices simétricas 2x2 semidefinidas positivas y qué
  significa estar dentro, en la frontera o fuera?
  Coordenadas: X = (a - c)/2, Y = b, Z = (a + c)/2. Como λ = Z ± sqrt(X² + Y²), la matriz es
  semidefinida si y solo si Z >= sqrt(X² + Y²): un cono circular de 45°. A la derecha, la elipse
  {A^{1/2}u : ||u|| <= 1}: se aplana en un segmento en la frontera (rango 1) y no existe fuera.
  Modo comparar: A ⪰ B equivale a que la elipse de B quepa en la de A (y a que A esté en el cono
  trasladado B + S₊). Con los cuadrados se ve que A ⪰ B no implica A² ⪰ B².
*/

type Abc = [number, number, number];
type Cmp = 'none' | 'ab' | 'sq';
const HC = 2.4; // altura del cono dibujado
const TOL = 1e-9;

const toCone = ([a, b, c]: Abc): Vec3 => [(a - c) / 2, b, (a + c) / 2];
const sq = ([a, b, c]: Abc): Abc => [a * a + b * b, b * (a + c), b * b + c * c];

const PRESETS: { name: string; A: Abc; B: Abc; cmp: Cmp }[] = [
  { name: 'Dentro del cono', A: [1.6, 0.5, 0.9], B: [1, 0, 0], cmp: 'none' },
  { name: 'En la frontera (rango 1)', A: [1, 1, 1], B: [1, 0, 0], cmp: 'none' },
  { name: 'Fuera (indefinida)', A: [1, 1.2, 0.6], B: [1, 0, 0], cmp: 'none' },
  { name: 'A ⪰ B', A: [2, 0.6, 1.4], B: [1, 0.3, 0.6], cmp: 'ab' },
  { name: 'A y B no comparables', A: [2, 0, 0.5], B: [0.6, 0, 1.2], cmp: 'ab' },
  { name: 'A ⪰ B pero no A² ⪰ B²', A: [2, 1, 1], B: [1, 0, 0], cmp: 'sq' },
];
const CUSTOM = 'Personalizado';

function ConeMesh({ apex, color, opacity, wire }: { apex: Vec3; color: string; opacity: number; wire?: boolean }) {
  const geom = useMemo(() => {
    const nh = 1;
    const ns = 72;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= nh; i++) {
      const h = (HC * i) / nh;
      for (let j = 0; j <= ns; j++) {
        const t = (2 * Math.PI * j) / ns;
        pos.push(h * Math.cos(t), h * Math.sin(t), h);
      }
    }
    for (let i = 0; i < nh; i++)
      for (let j = 0; j < ns; j++) {
        const a = i * (ns + 1) + j;
        const b = a + ns + 1;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, []);
  const rim = useMemo(() => {
    const pts: Vec3[] = [];
    for (let j = 0; j <= 96; j++) {
      const t = (2 * Math.PI * j) / 96;
      pts.push([HC * Math.cos(t), HC * Math.sin(t), HC]);
    }
    return pts;
  }, []);
  const gens = useMemo(() => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
    const t = (2 * Math.PI * k) / 8;
    return [[0, 0, 0], [HC * Math.cos(t), HC * Math.sin(t), HC]] as Vec3[];
  }), []);
  return (
    <group position={apex}>
      {!wire && (
        <mesh geometry={geom}>
          <meshStandardMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} roughness={0.8} />
        </mesh>
      )}
      <Line points={rim} color={color} lineWidth={wire ? 1.2 : 1.6} transparent opacity={wire ? 0.75 : 0.9} dashed={wire} dashSize={0.1} gapSize={0.07} />
      {gens.map((g, i) => (
        <Line key={i} points={g} color={color} lineWidth={1} transparent opacity={wire ? 0.5 : 0.45} dashed={wire} dashSize={0.1} gapSize={0.07} />
      ))}
    </group>
  );
}

/** Elipse {M^{1/2} u : ||u|| <= 1} de una semidefinida, o nada si no lo es. */
function EllipseOf({ m, color, dashed, fill = true }: { m: Abc; color: string; dashed?: boolean; fill?: boolean }) {
  const e = eigSym2(m[0], m[1], m[2]);
  if (e.l2 < -TOL) return null;
  const pts = ellipsePoints(m[0], m[1], m[2], 180);
  const flat = e.l2 <= 1e-6 * Math.max(1, e.l1);
  if (flat) {
    const h = Math.sqrt(Math.max(e.l1, 0));
    return <Curve points={[[-h * e.v1[0], -h * e.v1[1]], [h * e.v1[0], h * e.v1[1]]]} color={color} width={3.5} />;
  }
  return fill ? <Polygon points={pts} fill={color} fillOpacity={0.12} stroke={color} width={2} /> : <Curve points={pts} color={color} width={2} dashed={dashed} />;
}

/** Interactivo de m02-l13: el cono semidefinido 2x2, sus elipses y el orden de Löwner. */
export default function PsdCone3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Cone locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Cone({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const [wrapRef, w] = useElementWidth<HTMLDivElement>();
  const narrow = w < 600;
  const [A, setA] = useState<Abc>(PRESETS[0].A);
  const [B, setB] = useState<Abc>(PRESETS[0].B);
  const [cmp, setCmp] = useState<Cmp>('none');
  const [edit, setEdit] = useState<'A' | 'B'>('A');
  const [preset, setPreset] = useState(PRESETS[0].name);

  const cur = edit === 'A' || cmp === 'none' ? A : B;
  const setCur = (i: number, v: number) => {
    setPreset(CUSTOM);
    const up = (m: Abc) => m.map((x, j) => (j === i ? v : x)) as Abc;
    if (edit === 'A' || cmp === 'none') setA(up);
    else setB(up);
  };

  const eA = eigSym2(...A);
  const pA = toCone(A);
  const rA = Math.hypot(pA[0], pA[1]);
  const where = eA.l2 > 1e-6 ? 'in' : eA.l2 >= -1e-6 ? 'edge' : 'out';
  const D: Abc = [A[0] - B[0], A[1] - B[1], A[2] - B[2]];
  const eD = eigSym2(...D);
  const A2 = sq(A);
  const B2 = sq(B);
  const eD2 = eigSym2(A2[0] - B2[0], A2[1] - B2[1], A2[2] - B2[2]);
  const pB = toCone(B);

  // vista 2D: cabe la mayor de las elipses dibujadas
  const shownMats: Abc[] = cmp === 'sq' ? [A2, B2] : cmp === 'ab' ? [A, B] : [A];
  // con los cuadrados se encuadra la elipse de B² (la de A² puede salirse): lo que importa es ver por dónde asoma
  const ext =
    cmp === 'sq'
      ? Math.max(1.2, 1.6 * Math.sqrt(Math.max(eigSym2(...B2).l1, 0)))
      : Math.max(1.6, ...shownMats.map((m) => 1.18 * Math.sqrt(Math.max(eigSym2(...m).l1, 0))));

  // rectas donde la forma se anula, si A es indefinida
  const nullDirs: Vec2[] = (() => {
    if (!(eA.l1 > TOL && eA.l2 < -TOL)) return [];
    const phi = Math.atan(Math.sqrt(eA.l1 / -eA.l2));
    return [phi, -phi].map((p) => [Math.cos(p) * eA.v1[0] + Math.sin(p) * eA.v2[0], Math.cos(p) * eA.v1[1] + Math.sin(p) * eA.v2[1]] as Vec2);
  })();

  // sección horizontal del cono a la altura de A
  const section = useMemo(() => {
    const z = Math.max(0, pA[2]);
    const pts: Vec3[] = [];
    for (let j = 0; j <= 96; j++) {
      const th = (2 * Math.PI * j) / 96;
      pts.push([z * Math.cos(th), z * Math.sin(th), z]);
    }
    return pts;
  }, [pA[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  const colA = 'var(--viz-1)';
  const colB = 'var(--viz-2)';

  const status = (() => {
    if (cmp === 'ab') {
      const ok = eD.l2 >= -1e-9;
      return ok
        ? { tone: 'good' as const, text: (en ? `$\\mat{A} - \\mat{B}$ has $\\lambda_{\\min} = ${tnc(eD.l2)} \\ge 0$: $\\mat{A} \\succeq \\mat{B}$, and the ellipse of $\\mat{B}$ fits inside that of $\\mat{A}$.` : `$\\mat{A} - \\mat{B}$ tiene $\\lambda_{\\min} = ${tnc(eD.l2)} \\ge 0$: $\\mat{A} \\succeq \\mat{B}$, y la elipse de $\\mat{B}$ cabe en la de $\\mat{A}$.`) }
        : { tone: 'warn' as const, text: (en ? `$\\lambda_{\\min}(\\mat{A} - \\mat{B}) = ${tnc(eD.l2)} < 0$: $\\mat{A} \\succeq \\mat{B}$ does **not** hold. The ellipse of $\\mat{B}$ extends outside. ${eD.l1 > 1e-9 ? 'Nor does $\\mat{B} \\succeq \\mat{A}$ hold, because $\\mat{A} - \\mat{B}$ is indefinite: they are **incomparable**.' : 'Instead, $\\mat{B} \\succeq \\mat{A}$.'}` : `$\\lambda_{\\min}(\\mat{A} - \\mat{B}) = ${tnc(eD.l2)} < 0$: **no** es $\\mat{A} \\succeq \\mat{B}$. La elipse de $\\mat{B}$ se sale por algún lado.${eD.l1 > 1e-9 ? ' Tampoco es $\\mat{B} \\succeq \\mat{A}$, porque $\\mat{A} - \\mat{B}$ es indefinida: **no son comparables**.' : ' En cambio, $\\mat{B} \\succeq \\mat{A}$.'}`) };
    }
    if (cmp === 'sq') {
      const ok1 = eD.l2 >= -1e-9;
      const ok2 = eD2.l2 >= -1e-9;
      return {
        tone: ok1 && !ok2 ? ('warn' as const) : ('info' as const),
        text: (en ? `$\\lambda_{\\min}(\\mat{A} - \\mat{B}) = ${tnc(eD.l2)}$ and $\\lambda_{\\min}(\\mat{A}^2 - \\mat{B}^2) = ${tnc(eD2.l2)}$.${ok1 && !ok2 ? ' Although $\\mat{A} \\succeq \\mat{B}$, the ellipse of $\\mat{B}^2$ extends outside that of $\\mat{A}^2$: squaring does **not** preserve the order.' : ''}` : `$\\lambda_{\\min}(\\mat{A} - \\mat{B}) = ${tnc(eD.l2)}$ y $\\lambda_{\\min}(\\mat{A}^2 - \\mat{B}^2) = ${tnc(eD2.l2)}$.${ok1 && !ok2 ? ' Aunque $\\mat{A} \\succeq \\mat{B}$, la elipse de $\\mat{B}^2$ asoma fuera de la de $\\mat{A}^2$: elevar al cuadrado **no** respeta el orden.' : ''}`),
      };
    }
    if (where === 'in') return { tone: 'good' as const, text: (en ? `Inside the cone: positive definite. Semiaxes $\\sqrt{\\lambda_1} = ${tnc(Math.sqrt(eA.l1))}$ and $\\sqrt{\\lambda_2} = ${tnc(Math.sqrt(eA.l2))}$.` : `Interior del cono: definida positiva. Semiejes $\\sqrt{\\lambda_1} = ${tnc(Math.sqrt(eA.l1))}$ y $\\sqrt{\\lambda_2} = ${tnc(Math.sqrt(eA.l2))}$.`) };
    if (where === 'edge') return { tone: 'info' as const, text: (en ? 'Cone boundary: $\\lambda_2 = 0$, rank 1. The ellipse flattens to a segment: a Gaussian with this covariance lives on a line.' : 'Frontera del cono: $\\lambda_2 = 0$, rango 1. La elipse se aplana en un segmento: una gaussiana con esta covarianza vive en una recta.') };
    return { tone: 'warn' as const, text: (en ? `Outside the cone: $\\lambda_2 = ${tnc(eA.l2)} < 0$. There is no ellipse (or Gaussian) for this matrix; the form vanishes on the dashed lines.` : `Fuera del cono: $\\lambda_2 = ${tnc(eA.l2)} < 0$. No hay elipse (ni gaussiana) con esta matriz; en las rectas discontinuas la forma se anula.`) };
  })();

  const legend = [
    { label: (en ? 'cone $\\mathbb{S}^2_+$' : 'cono $\\mathbb{S}^2_+$'), color: 'var(--viz-1)', kind: 'area' as const },
    { label: cmp === 'sq' ? (en ? 'ellipse of $\\mat{A}^2$' : 'elipse de $\\mat{A}^2$') : (en ? 'ellipse of $\\mat{A}$' : 'elipse de $\\mat{A}$'), color: colA, kind: 'line' as const },
    ...(cmp !== 'none' ? [{ label: cmp === 'sq' ? (en ? 'ellipse of $\\mat{B}^2$' : 'elipse de $\\mat{B}^2$') : (en ? '$\\mat{B}$ and its cone $\\mat{B} + \\mathbb{S}^2_+$' : '$\\mat{B}$ y su cono $\\mat{B} + \\mathbb{S}^2_+$'), color: colB, kind: 'line' as const }] : []),
  ];

  const cam: Vec3 = narrow ? [6.2, -7.0, 4.9] : [6.0, -6.9, 4.6];

  return (
    <Widget
      locale={locale}
      hint={en ? "Move $a$, $b$, and $c$: the point moves in the cone and the ellipse changes. Try the comparison examples." : "Mueve $a$, $b$ y $c$: el punto se mueve en el cono y la elipse cambia. Prueba los ejemplos de comparación."}
      onReset={() => {
        setA(PRESETS[0].A);
        setB(PRESETS[0].B);
        setCmp('none');
        setEdit('A');
        setPreset(PRESETS[0].name);
      }}
      controls={
        <>
          <Select
            label={en ? "Examples" : "Ejemplos"}
            value={preset}
            onChange={(v) => {
              setPreset(v);
              const p = PRESETS.find((pp) => pp.name === v);
              if (p) {
                setA(p.A);
                setB(p.B);
                setCmp(p.cmp);
                setEdit('A');
              }
            }}
            options={[...PRESETS.map((p, i) => ({ value: p.name, label: en ? ['Inside the cone', 'On the boundary (rank 1)', 'Outside (indefinite)', 'A ⪰ B', 'A and B incomparable', 'A ⪰ B but not A² ⪰ B²'][i] : p.name })), ...(preset === CUSTOM ? [{ value: CUSTOM, label: en ? "Custom" : CUSTOM }] : [])]}
          />
          <Segmented
            label={en ? "Compare" : "Comparar"}
            value={cmp}
            onChange={setCmp}
            options={[
              { value: 'none', label: 'No' },
              { value: 'ab', label: (en ? '$\\mat{A}$ with $\\mat{B}$' : '$\\mat{A}$ con $\\mat{B}$') },
              { value: 'sq', label: (en ? 'Squares' : 'Cuadrados') },
            ]}
          />
          {cmp !== 'none' && (
            <Segmented
              label={en ? "Editing" : "Editas"}
              value={edit}
              onChange={setEdit}
              options={[
                { value: 'A', label: '$\\mat{A}$' },
                { value: 'B', label: '$\\mat{B}$' },
              ]}
            />
          )}
          <Slider label="$a$" value={cur[0]} min={-1} max={3} step={0.05} color={edit === 'B' && cmp !== 'none' ? colB : colA} format={(x) => fmt(x, 2)} onChange={(v) => setCur(0, v)} />
          <Slider label="$b$" value={cur[1]} min={-2} max={2} step={0.05} color={edit === 'B' && cmp !== 'none' ? colB : colA} format={(x) => fmt(x, 2)} onChange={(v) => setCur(1, v)} />
          <Slider label="$c$" value={cur[2]} min={-1} max={3} step={0.05} color={edit === 'B' && cmp !== 'none' ? colB : colA} format={(x) => fmt(x, 2)} onChange={(v) => setCur(2, v)} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${tnc(A[0])} & ${tnc(A[1])} \\\\ ${tnc(A[1])} & ${tnc(A[2])} \\end{bmatrix}${cmp !== 'none' ? `,\\ \\mat{B} = \\begin{bmatrix} ${tnc(B[0])} & ${tnc(B[1])} \\\\ ${tnc(B[1])} & ${tnc(B[2])} \\end{bmatrix}` : ''}`} />
          <Readout label={en ? "$\\lambda_1, \\lambda_2$ of $\\mat{A}$" : "$\\lambda_1, \\lambda_2$ de $\\mat{A}$"} value={`${fmt(eA.l1, 2)}, ${fmt(eA.l2, 2)}`} />
          <Readout label={en ? "Height and distance from axis" : "Altura y distancia al eje"} value={`${fmt(pA[2], 2)}, ${fmt(rA, 2)}`} />
          <Readout label={en ? "$\\lambda_2$ = height − distance" : "$\\lambda_2$ = altura − distancia"} value={fmt(pA[2] - rA, 2)} emphasis={pA[2] - rA < -1e-9} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend items={legend} />
      </div>
      <div ref={wrapRef} style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 'var(--s-3)', alignItems: 'center' }}>
        <div>
          <Scene3D key={narrow ? 'n' : 'w'} height={narrow ? 320 : 360} extent={2} camera={cam} axisLabels={false} ariaLabel={en ? "Cone of positive semidefinite symmetric 2x2 matrices" : "Cono de matrices simétricas 2x2 semidefinidas positivas"}>
            <OrbitTarget target={[0, 0, 1.0]} />
            <ConeMesh apex={[0, 0, 0]} color={t.viz[0]} opacity={0.16} />
            {cmp === 'ab' && <ConeMesh apex={pB} color={t.viz[1]} opacity={0.1} wire />}
            <Line points={section} color={t.ink3} lineWidth={1.2} dashed dashSize={0.07} gapSize={0.05} />
            <Line points={[[pA[0], pA[1], 0], pA]} color={t.ink3} lineWidth={1} dashed dashSize={0.06} gapSize={0.05} />
            <mesh position={pA}>
              <sphereGeometry args={[0.085, 20, 20]} />
              <meshStandardMaterial color={where === 'out' ? t.ink : t.viz[0]} emissive={where === 'out' ? t.ink : t.viz[0]} emissiveIntensity={0.35} />
            </mesh>
            <Label3D at={[pA[0] + 0.22, pA[1], pA[2] + 0.25]} tex="\mat{A}" />
            {cmp === 'ab' && (
              <>
                <mesh position={pB}>
                  <sphereGeometry args={[0.075, 20, 20]} />
                  <meshStandardMaterial color={t.viz[1]} emissive={t.viz[1]} emissiveIntensity={0.35} />
                </mesh>
                <Label3D at={[pB[0] + 0.22, pB[1], pB[2] - 0.22]} tex="\mat{B}" />
              </>
            )}
            <Label3D at={[2.95, 0, 0]} tex="\tfrac{a-c}{2}" color={t.ink2} />
            <Label3D at={[0, 2.85, 0]} tex="b" color={t.ink2} />
            <Label3D at={[0, 0, 3.25]} tex="\tfrac{a+c}{2}" color={t.ink2} />
          </Scene3D>
        </div>
        <div>
          <Plot x={[-ext, ext]} y={[-ext, ext]} height={narrow ? 300 : 340} ticks={false} ariaLabel={en ? "Ellipse associated with the matrix" : "Elipse asociada a la matriz"}>
            {cmp === 'sq' ? (
              <>
                <EllipseOf m={A2} color={colA} />
                <EllipseOf m={B2} color={colB} />
              </>
            ) : (
              <>
                <EllipseOf m={A} color={colA} />
                {cmp === 'ab' && <EllipseOf m={B} color={colB} />}
                {cmp === 'none' && nullDirs.map((d, i) => <InfiniteLine key={i} point={[0, 0]} direction={d} color="var(--ink-2)" dashed width={1.5} />)}
              </>
            )}
          </Plot>
          <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: 4 }}>
            <RichText text={cmp === 'sq' ? (en ? 'Ellipses of $\\mat{A}^2$ and $\\mat{B}^2$, that is, $\\{\\mat{A}\\vb{u}\\}$ and $\\{\\mat{B}\\vb{u}\\}$ with $\\norm{\\vb{u}} \\le 1$' : 'Elipses de $\\mat{A}^2$ y $\\mat{B}^2$, es decir, $\\{\\mat{A}\\vb{u}\\}$ y $\\{\\mat{B}\\vb{u}\\}$ con $\\norm{\\vb{u}} \\le 1$') : (en ? 'Ellipse $\\{\\mat{A}^{1/2}\\vb{u} : \\norm{\\vb{u}} \\le 1\\} = \\{\\vb{x} : \\vb{x}\\T\\mat{A}\\inv\\vb{x} \\le 1\\}$' : 'Elipse $\\{\\mat{A}^{1/2}\\vb{u} : \\norm{\\vb{u}} \\le 1\\} = \\{\\vb{x} : \\vb{x}\\T\\mat{A}\\inv\\vb{x} \\le 1\\}$')} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
