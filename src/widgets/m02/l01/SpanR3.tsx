import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  Widget,
  Segmented,
  Slider,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  rng,
  useThemeTokens,
  type Vec3,
  type LegendItem,
} from "@/widgets/kit";
import { Scene3D, PlaneSpan, Curve3D, Label3D } from "@/widgets/kit/Scene3D";
import { C, useElementWidth } from "./lib";

/* ---------------- álgebra 3D mínima ---------------- */
const sub3 = (a: Vec3, b: Vec3): Vec3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const add3 = (...vs: Vec3[]): Vec3 =>
  vs.reduce((acc, v) => [acc[0] + v[0], acc[1] + v[1], acc[2] + v[2]], [
    0, 0, 0,
  ] as Vec3);
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = (a: Vec3) => Math.sqrt(dot3(a, a));
const unit3 = (a: Vec3): Vec3 => scale3(a, 1 / (norm3(a) || 1));
const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/*
  Geometría fija del ejemplo. El plano de v1 y v2 es casi horizontal (se lee como un suelo visto en perspectiva) y
  su normal NRM forma unos 60° con la línea de visión: el plano se ve abierto y la altura de v3 sobre él, también.
*/
const NRM = unit3([-0.15, -0.2, 0.97]);
const E = unit3(sub3([1, 0.3, 0], scale3(NRM, dot3([1, 0.3, 0], NRM))));
const F = cross3(NRM, E);
const L1 = 2.3;
const L2 = 2;
/** Componente de v3 dentro del plano de v1 y v2 (a 220° de v1): separada de ±v1 y ±v2 para que, al aplastarse, la caja sea un hexágono. */
const V3_IN_PLANE: Vec3 = add3(
  scale3(E, 1.0 * Math.cos((220 * Math.PI) / 180)),
  scale3(F, 1.0 * Math.sin((220 * Math.PI) / 180)),
);
const H0 = 1.6;
/** Ejes sin rótulos: la envolvente no depende de las coordenadas y los rótulos x, y, z chocaban con los de los vectores. */
const AXES: [Vec3, Vec3][] = [
  [
    [-3.4, 0, 0],
    [3.4, 0, 0],
  ],
  [
    [0, -3.4, 0],
    [0, 3.4, 0],
  ],
  [
    [0, 0, -1.6],
    [0, 0, 3.2],
  ],
];

/** Coeficientes fijos (con semilla) de las combinaciones que forman la nube. */
const NPTS = 520;
const COEFS: Vec3[] = (() => {
  const r = rng(7);
  return Array.from(
    { length: NPTS },
    () => [r.uniform(), r.uniform(), r.uniform()] as Vec3,
  );
})();

type Count = "1" | "2" | "3";

/**
 * La envolvente lineal en R³: recta, plano o todo el espacio. La nube son combinaciones c1 v1 + c2 v2 + c3 v3 con
 * 0 ≤ ci ≤ 1 y las aristas dibujan el borde de ese conjunto (la imagen del cubo [0, 1]^m, cuyas aristas desde el
 * origen son los propios vectores): un segmento, un paralelogramo o un paralelepípedo. Su forma delata la dimensión
 * de la envolvente. El usuario cierra el ángulo entre v1 y v2 hasta hacerlos paralelos o saca v3 del plano de los
 * otros dos y ve cómo la caja se aplasta.
 */
export default function SpanR3({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [count, setCount] = useState<Count>("3");
  const [phiDeg, setPhiDeg] = useState(70);
  const [h, setH] = useState(H0);
  const [edgeOn, setEdgeOn] = useState(false);
  // contador que cambia la cámara en una millonésima: obliga a reaplicarla aunque el usuario haya girado la escena
  const [camNonce, setCamNonce] = useState(0);
  const t = useThemeTokens();
  // en lienzos estrechos el campo de visión horizontal se reduce: se aleja la cámara para que la caja quepa
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(700);
  const narrow = width < 520;
  const camBase: Vec3 = edgeOn
    ? scale3(unit3(add3(scale3(F, -1), scale3(NRM, 0.02))), narrow ? 13.7 : 9.7)
    : narrow
      ? [7.4, -9.1, 6.6]
      : [5.3, -6.5, 4.9];
  const cam: Vec3 = scale3(camBase, 1 + 1e-6 * (camNonce % 2));

  const phi = (phiDeg * Math.PI) / 180;
  const v1: Vec3 = scale3(E, L1);
  const v2: Vec3 = scale3(
    add3(scale3(E, Math.cos(phi)), scale3(F, Math.sin(phi))),
    L2,
  );
  const v3: Vec3 = add3(V3_IN_PLANE, scale3(NRM, h));
  const m = Number(count);
  const vs = [v1, v2, v3].slice(0, m);
  const key = `${m}|${phiDeg}|${h}`;

  const { dim, basis } = useMemo(() => spanInfo(vs), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const pts = useMemo(
    () => COEFS.map((c) => add3(...vs.map((v, i) => scale3(v, c[i])))),
    [key],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const edges = useMemo(() => boundaryEdges(vs), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const v3InPlane = m === 3 && Math.abs(h) < 1e-9;
  const parallel12 = m >= 2 && (phiDeg === 0 || phiDeg === 180);

  let status: { tone: "info" | "good" | "warn"; text: string };
  if (m === 1)
    status = {
      tone: "info",
      text: "Un vector no nulo genera una recta: todos sus múltiplos $c_1\\vb{v}_1$. Con $0 \\le c_1 \\le 1$ se obtiene el segmento de $\\vb{0}$ a $\\vb{v}_1$.",
    };
  else if (m === 2 && parallel12)
    status = {
      tone: "warn",
      text: "$\\vb{v}_1$ y $\\vb{v}_2$ son paralelos: el paralelogramo se ha aplastado en un segmento y la envolvente es solo una recta.",
    };
  else if (m === 2)
    status = {
      tone: "info",
      text: "Dos vectores no paralelos: las combinaciones con $0 \\le c_i \\le 1$ forman el paralelogramo de lados $\\vb{v}_1$ y $\\vb{v}_2$, y la envolvente es un plano por el origen.",
    };
  else if (parallel12 && v3InPlane)
    status = {
      tone: "warn",
      text: "Tres vectores y solo un plano: $\\vb{v}_1 \\parallel \\vb{v}_2$ y $\\vb{v}_3$ está en su plano.",
    };
  else if (parallel12)
    status = {
      tone: "warn",
      text: "$\\vb{v}_1 \\parallel \\vb{v}_2$: aunque $\\vb{v}_3$ salga del plano, solo hay dos direcciones independientes y la envolvente es un plano.",
    };
  else if (v3InPlane)
    status = {
      tone: "warn",
      text: "$\\vb{v}_3$ está en el plano de $\\vb{v}_1$ y $\\vb{v}_2$: es combinación de ellos, no amplía la envolvente y la caja se aplasta.",
    };
  else
    status = {
      tone: "good",
      text: "$\\vb{v}_3$ sale del plano: las combinaciones llenan un paralelepípedo sólido y la envolvente es todo $\\R^3$.",
    };


  if (en) {
    if (m === 1) status = { tone: 'info', text: 'A nonzero vector spans a line: all its multiples $c_1\\vb{v}_1$. With $0 \\le c_1 \\le 1$ we obtain the segment from $\\vb{0}$ to $\\vb{v}_1$.' };
    else if (m === 2 && parallel12) status = { tone: 'warn', text: '$\\vb{v}_1$ and $\\vb{v}_2$ are parallel: the parallelogram has collapsed to a segment and the span is only a line.' };
    else if (m === 2) status = { tone: 'info', text: 'Two nonparallel vectors: combinations with $0 \\le c_i \\le 1$ form the parallelogram with sides $\\vb{v}_1$ and $\\vb{v}_2$, and the span is a plane through the origin.' };
    else if (parallel12 && v3InPlane) status = { tone: 'warn', text: 'Three vectors and only a plane: $\\vb{v}_1 \\parallel \\vb{v}_2$ and $\\vb{v}_3$ lies in their plane.' };
    else if (parallel12) status = { tone: 'warn', text: '$\\vb{v}_1 \\parallel \\vb{v}_2$: although $\\vb{v}_3$ leaves the plane, only two independent directions remain and the span is a plane.' };
    else if (v3InPlane) status = { tone: 'warn', text: '$\\vb{v}_3$ lies in the plane of $\\vb{v}_1$ and $\\vb{v}_2$: it is their combination, does not enlarge the span, and the box flattens.' };
    else status = { tone: 'good', text: '$\\vb{v}_3$ leaves the plane: combinations fill a solid parallelepiped and the span is all of $\\R^3$.' };
  }

  const dimText =
    dim === 0
      ? (en ? "0\\ (\\text{the origin})" : "0\\ (\\text{el origen})")
      : dim === 1
        ? (en ? "1\\ (\\text{line})" : "1\\ (\\text{recta})")
        : dim === 2
          ? (en ? "2\\ (\\text{plane})" : "2\\ (\\text{plano})")
          : (en ? "3\\ (\\text{all of } \\R^3)" : "3\\ (\\text{todo } \\R^3)");

  const reset = () => {
    setCount("3");
    setPhiDeg(70);
    setH(H0);
    setEdgeOn(false);
    setCamNonce((n) => n + 1);
  };
  const toggleEdge = () => {
    setEdgeOn((e) => !e);
    setCamNonce((n) => n + 1);
  };

  const colA = [t.viz[1], t.viz[2], t.viz[6]];
  // plano de v1 y v2 como referencia tenue y caída de v3 sobre él, cuando v3 sale del plano
  const showRef = m === 3 && dim === 3 && !parallel12;
  const legendItems: LegendItem[] = [
    { label: "$\\vb{v}_1$", color: C.a1, kind: "arrow" },
    ...(m >= 2
      ? [{ label: "$\\vb{v}_2$", color: C.a2, kind: "arrow" } as LegendItem]
      : []),
    ...(m >= 3
      ? [{ label: "$\\vb{v}_3$", color: C.a3, kind: "arrow" } as LegendItem]
      : []),
    {
      label: (en ? "$\\sum_i c_i\\vb{v}_i$ with $0 \\le c_i \\le 1$" : "$\\sum_i c_i\\vb{v}_i$ con $0 \\le c_i \\le 1$"),
      color: C.result,
      kind: "dot",
    },
    ...(dim === 2
      ? [
          {
            label: (en ? "span (plane)" : "envolvente (plano)"),
            color: C.result,
            kind: "area",
          } as LegendItem,
        ]
      : dim === 1
        ? [
            {
              label: (en ? "span (line)" : "envolvente (recta)"),
              color: C.result,
              kind: "line",
            } as LegendItem,
          ]
        : []),
    ...(showRef
      ? [
          {
            label: (en ? "plane of $\\vb{v}_1$ and $\\vb{v}_2$" : "plano de $\\vb{v}_1$ y $\\vb{v}_2$"),
            color: "var(--ink-3)",
            kind: "area",
          } as LegendItem,
        ]
      : []),
  ];
  const dimStyle = (off: boolean) => ({
    opacity: off ? 0.4 : 1,
    transition: "opacity var(--dur-2) var(--ease-out)",
  });

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag to rotate the scene. Remove or add vectors, close the angle between $\\vb{v}_1$ and $\\vb{v}_2$, or set the height of $\\vb{v}_3$ to zero." : "Gira la escena arrastrando. Quita y añade vectores, cierra el ángulo entre $\\vb{v}_1$ y $\\vb{v}_2$ o lleva la altura de $\\vb{v}_3$ a cero."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={en ? "Vectors in the set" : "Vectores del conjunto"}
            value={count}
            onChange={setCount}
            options={[
              { value: "1", label: "$\\vb{v}_1$" },
              { value: "2", label: "$\\vb{v}_1, \\vb{v}_2$" },
              { value: "3", label: "$\\vb{v}_1, \\vb{v}_2, \\vb{v}_3$" },
            ]}
          />
          <div style={dimStyle(m < 2)}>
            <Slider
              label={en ? "Angle between $\\vb{v}_1$ and $\\vb{v}_2$" : "Ángulo entre $\\vb{v}_1$ y $\\vb{v}_2$"}
              value={phiDeg}
              min={0}
              max={180}
              step={1}
              onChange={setPhiDeg}
              format={(v) => `${v}°`}
              color={C.a2}
              disabled={m < 2}
            />
          </div>
          <div style={dimStyle(m < 3)}>
            <Slider
              label={en ? "Height $h$ of $\\vb{v}_3$" : "Altura $h$ de $\\vb{v}_3$"}
              value={h}
              min={-2}
              max={2}
              step={0.05}
              onChange={setH}
              format={(v) =>
                Math.abs(v) < 1e-9 ? "0" : v.toFixed(2).replace("-", "−")
              }
              color={C.a3}
              disabled={m < 3}
            />
          </div>
          <div>
            <Button onClick={toggleEdge}>
              {edgeOn ? (en ? "Initial view" : "Vista inicial") : (en ? "View edge-on" : "Ver de canto")}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Dimension" : "Dimensión"} value={dimText} tex emphasis />
          <Readout label={en ? "Shape" : "Forma"} value={en ? ({ 'un punto': 'a point', 'segmento': 'line segment', 'paralelepípedo': 'parallelepiped', 'hexágono plano': 'flat hexagon', 'paralelogramo': 'parallelogram' } as Record<string, string>)[shapeName(dim, vs)] : shapeName(dim, vs)} />
          {m === 3 && (
            <Readout
              label="$\vb{v}_3 \in \spn\{\vb{v}_1, \vb{v}_2\}$"
              value={spanContains([v1, v2], v3) ? (en ? "yes" : "sí") : "no"}
            />
          )}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: "0 2px 6px" }}>
        <Legend items={legendItems} />
      </div>
      <div ref={wrapRef}>
        <Scene3D
          key={narrow ? "n" : "w"}
          height={narrow ? 380 : 420}
          extent={3}
          axes={false}
          camera={cam}
          ariaLabel={en ? "Vectors in space, cloud of linear combinations and their span" : "Vectores en el espacio, nube de combinaciones lineales y su envolvente"}
        >
          {AXES.map((a, i) => (
            <Curve3D key={`ax${i}`} points={a} color={t.axis} width={1.5} />
          ))}
          {dim === 1 && basis[0] && (
            <Curve3D
              points={[scale3(basis[0], -4.3), scale3(basis[0], 4.3)]}
              color={t.viz[4]}
              width={3}
            />
          )}
          {dim === 2 && basis[1] && (
            <PlaneSpan
              u={basis[0]}
              v={basis[1]}
              color={t.viz[4]}
              extent={3.4}
              opacity={0.14}
            />
          )}
          {showRef && (
            <>
              <PlaneSpan
                u={E}
                v={F}
                color={t.ink3}
                extent={2.8}
                opacity={0.06}
              />
              <Curve3D points={[V3_IN_PLANE, v3]} color={t.viz[6]} width={1.5} />
              {/* rótulo a la izquierda de la caída (hacia −v1, que es la izquierda en la vista inicial y en la de canto) */}
              {Math.abs(h) >= 0.5 && (
                <Label3D
                  at={add3(scale3(add3(V3_IN_PLANE, v3), 0.5), scale3(E, -0.62))}
                  tex={`h = ${h.toFixed(2)}`}
                  color={t.ink2}
                />
              )}
            </>
          )}
          <Cloud points={pts} color={t.viz[4]} />
          {edges.map(([a, b], i) => (
            <Curve3D
              key={`${m}-${i}`}
              points={[a, b]}
              color={t.viz[4]}
              width={1.6}
            />
          ))}
          {vs.map((v, i) => (
            <FlatArrow key={i} to={v} color={colA[i]} />
          ))}
          {vs.map((v, i) => (
            <Label3D
              key={`l${i}`}
              at={labelPos(v, i)}
              tex={`\\vb{v}_${i + 1}`}
            />
          ))}
        </Scene3D>
      </div>
    </Widget>
  );
}

/** Posición de la etiqueta: un poco más allá de la punta y apartada hacia la normal del plano (evita los ejes). */
function labelPos(v: Vec3, i: number): Vec3 {
  const u = unit3(v);
  // v2 queda dentro de la nube más densa: su etiqueta se aparta más hacia la normal del plano
  const off = i === 2 ? 0.1 : i === 1 ? 0.5 : 0.22;
  return add3(v, scale3(u, 0.32), scale3(NRM, off));
}

/** Nombre de la figura que forman las combinaciones con 0 ≤ cᵢ ≤ 1: en el plano, 2k lados si hay k direcciones distintas. */
function shapeName(dim: number, vs: Vec3[]): string {
  if (dim === 0) return "un punto";
  if (dim === 1) return "segmento";
  if (dim === 3) return "paralelepípedo";
  const dirs: Vec3[] = [];
  for (const v of vs)
    if (
      norm3(v) > 1e-9 &&
      !dirs.some((d) => norm3(cross3(d, v)) < 1e-6 * norm3(d) * norm3(v))
    )
      dirs.push(v);
  return dirs.length >= 3 ? "hexágono plano" : "paralelogramo";
}

/** Dimensión de la envolvente y una base ortonormal (Gram-Schmidt con tolerancia). */
function spanInfo(vs: Vec3[]): { dim: number; basis: Vec3[] } {
  const basis: Vec3[] = [];
  for (const v of vs) {
    let w = v;
    for (const b of basis) w = sub3(w, scale3(b, dot3(w, b)));
    if (norm3(w) > 1e-6 * Math.max(1, norm3(v))) basis.push(unit3(w));
  }
  return { dim: basis.length, basis };
}

function spanContains(vs: Vec3[], x: Vec3): boolean {
  const { basis } = spanInfo(vs);
  let w = x;
  for (const b of basis) w = sub3(w, scale3(b, dot3(w, b)));
  return norm3(w) < 1e-6 * Math.max(1, norm3(x));
}

/**
 * Borde del conjunto {Σ cᵢ vᵢ : 0 ≤ cᵢ ≤ 1}, la imagen del cubo [0, 1]^m. Si los vectores son independientes, son
 * las aristas del cubo transformado (vértices Σ sᵢ vᵢ con sᵢ ∈ {0, 1} que difieren en un solo sᵢ). Si no, el conjunto
 * es plano o lineal y varias de esas aristas quedan dentro: se dibuja solo su contorno, el casco convexo de los
 * vértices dentro de la envolvente.
 */
function boundaryEdges(vs: Vec3[]): [Vec3, Vec3][] {
  const m = vs.length;
  const vert = (mask: number): Vec3 =>
    add3(...vs.map((v, i) => scale3(v, mask & (1 << i) ? 1 : 0)));
  const verts = Array.from({ length: 1 << m }, (_, mask) => vert(mask));
  const { dim, basis } = spanInfo(vs);
  if (dim === m) {
    const out: [Vec3, Vec3][] = [];
    for (let mask = 0; mask < 1 << m; mask++)
      for (let i = 0; i < m; i++)
        if (!(mask & (1 << i))) out.push([verts[mask], verts[mask | (1 << i)]]);
    return out;
  }
  if (dim === 0) return [];
  if (dim === 1) {
    const s = verts.map((p) => dot3(p, basis[0]));
    const lo = verts[s.indexOf(Math.min(...s))];
    const hi = verts[s.indexOf(Math.max(...s))];
    return [[lo, hi]];
  }
  // dim === 2: casco convexo (cadena monótona de Andrew) en coordenadas del plano
  const pts = verts
    .map((p) => ({ p, x: dot3(p, basis[0]), y: dot3(p, basis[1]) }))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  type P = (typeof pts)[number];
  const cross = (o: P, a: P, b: P) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: P[]) => {
    const h: P[] = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-9)
        h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  const hull = [...half(pts), ...half([...pts].reverse())];
  return hull.map((q, i) => [q.p, hull[(i + 1) % hull.length].p]);
}

/**
 * Flecha 3D con el color de la leyenda. La flecha del kit usa un material iluminado que oscurece los tonos
 * (el naranja se ve marrón); aquí se compensa con emisión para que el color coincida con el de la leyenda.
 */
function FlatArrow({
  to,
  color,
  width = 0.05,
}: {
  to: Vec3;
  color: string;
  width?: number;
}) {
  const { quaternion, length } = useMemo(() => {
    const dir = new THREE.Vector3(...to);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    return { quaternion: q, length: len };
  }, [to[0], to[1], to[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (length < 1e-6) return null;
  const head = Math.min(0.34, length * 0.35);
  return (
    <group quaternion={quaternion}>
      <mesh position={[0, (length - head) / 2, 0]}>
        <cylinderGeometry args={[width, width, length - head, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.55}
          roughness={0.6}
        />
      </mesh>
      <mesh position={[0, length - head / 2, 0]}>
        <coneGeometry args={[width * 2.7, head, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.55}
          roughness={0.6}
        />
      </mesh>
    </group>
  );
}

/** Nube de puntos como esferas instanciadas (sombreadas, baratas de actualizar). */
function Cloud({ points, color }: { points: Vec3[]; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    points.forEach((p, i) => {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.count = points.length;
    mesh.instanceMatrix.needsUpdate = true;
  }, [points, dummy]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, NPTS]}>
      <sphereGeometry args={[0.032, 10, 10]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.25}
        roughness={0.55}
        transparent
        opacity={0.8}
      />
    </instancedMesh>
  );
}
