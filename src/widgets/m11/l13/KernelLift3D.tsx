import { useCallback, useMemo, useState } from 'react';
import { Line as DreiLine } from '@react-three/drei';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, ControlGroup, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Surface, Points3D, Label3D, PlaneSpan } from '@/widgets/kit/Scene3D';
import { useNarrow, makeRng, rings, conicData, gram, poly2, fitSVC, contourSegments, pct, sn, num, type LPt, type P2 } from './lib';

/*
  Interactivo 1 de m11-l13: levantar los datos para separarlos.
  Pregunta: ¿por qué un modelo lineal en un espacio de características da una frontera curva en el plano?
  Modo «radial»: dos anillos concéntricos se elevan con φ(x) = (x₁, x₂, x₁² + x₂²) (deslizador de elevación de 0 a 1);
  un plano horizontal z = h los separa arriba y su proyección es el círculo x₁² + x₂² = h abajo. El lector gira la
  escena y mueve h; la lectura da la exactitud del plano.
  Modo «cuadrático completo»: datos separados por una elipse inclinada o por el signo de x₁x₂ (cónica degenerada).
  Se entrena un SVM con k(x, z) = (xᵀz + 1)², que es un hiperplano en el espacio de φ de grado 2 (6 coordenadas, no
  se puede dibujar); se dibuja lo que ese hiperplano ve, la altura f(x) = wᵀφ(x) + b (una cuádrica), y su corte con
  z = 0, la frontera: una cónica cuyo tipo se lee del discriminante B² − 4AC. Una lectura comprueba que
  k(x, z) = φ(x)ᵀφ(z) con la φ explícita.
  Datos: modelos explícitos con semilla (anillos de radios 0.76 y 1.68 con ruido 0.14; uniformes en [−2.4, 2.4]²
  etiquetados por la cónica, sin los que están a menos de un margen de la frontera). SVM con SMO, C = 10.
*/

type Mode = 'radial' | 'cuadratico';
type ConicKind = 'elipse' | 'xor';

const EXT = 2.5;
const INIT = { mode: 'radial' as Mode, t: 1, h: 1.45, kind: 'elipse' as ConicKind };
const S2 = Math.SQRT2;
const phi = (p: P2) => [1, S2 * p[0], S2 * p[1], p[0] * p[0], S2 * p[0] * p[1], p[1] * p[1]];

export default function KernelLift3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const t = useThemeTokens();
  const [mode, setMode] = useState<Mode>(INIT.mode);
  const [lift, setLift] = useState(INIT.t);
  const [h, setH] = useState(INIT.h);
  const [kind, setKind] = useState<ConicKind>(INIT.kind);

  const ringPts = useMemo(() => rings(120, makeRng(4)).map((q) => ({ ...q, x: 0.8 * q.x, y: 0.8 * q.y })), []);
  const conic = useMemo(() => {
    const D: LPt[] = conicData(kind, 120, makeRng(kind === 'elipse' ? 8 : 9));
    const X = D.map((p) => [p.x, p.y] as P2);
    const y = D.map((p) => p.c as number);
    const K = gram(X, poly2);
    const m = fitSVC(K, y, 10);
    // coeficientes de f(x) = A x1² + B x1x2 + C x2² + D x1 + E x2 + F
    let A = 0;
    let B = 0;
    let Cq = 0;
    let Dl = 0;
    let E = 0;
    let F = m.b;
    X.forEach((p, i) => {
      const c = m.coef[i];
      if (c === 0) return;
      A += c * p[0] * p[0];
      B += 2 * c * p[0] * p[1];
      Cq += c * p[1] * p[1];
      Dl += 2 * c * p[0];
      E += 2 * c * p[1];
      F += c;
    });
    const f = (x: number, yy: number) => A * x * x + B * x * yy + Cq * yy * yy + Dl * x + E * yy + F;
    let acc = 0;
    X.forEach((p, i) => ((f(p[0], p[1]) >= 0 ? 1 : -1) === y[i] ? acc++ : null));
    let fmax = 0;
    X.forEach((p) => (fmax = Math.max(fmax, Math.abs(f(p[0], p[1])))));
    // curva f = 0
    const cols = 90;
    const Fv = new Float64Array((cols + 1) * (cols + 1));
    const d = (2 * EXT) / cols;
    for (let r = 0; r <= cols; r++) for (let c = 0; c <= cols; c++) Fv[r * (cols + 1) + c] = f(-EXT + c * d, -EXT + r * d);
    const segs = contourSegments(Fv, cols, cols, -EXT, -EXT, d, d, 0);
    // comprobación del truco del kernel con dos puntos
    const k01 = poly2(X[0], X[1]);
    const p0 = phi(X[0]);
    const p1 = phi(X[1]);
    const ph01 = p0.reduce((s, v, i) => s + v * p1[i], 0);
    return { X, y, A, B, Cq, Dl, E, F, f, acc: acc / X.length, fmax, segs, nSV: m.nSV, k01, ph01 };
  }, [kind]);

  // ------- modo radial
  const radial = useMemo(() => {
    let ok = 0;
    for (const p of ringPts) if ((lift * (p.x * p.x + p.y * p.y) < h ? 1 : -1) === p.c) ok++;
    return ok / ringPts.length;
  }, [ringPts, h, lift]);
  const rad = lift > 0.02 ? Math.sqrt(h / lift) : NaN;

  const zs = 2 / (conic.fmax || 1); // escala vertical del modo cuadrático
  const surfR = useCallback((x: number, y: number) => lift * (x * x + y * y), [lift]);
  const surfQ = useCallback((x: number, y: number) => Math.max(-2.6, Math.min(2.6, zs * conic.f(x, y))), [conic, zs]);

  const circle = (rad: number, z: number): Vec3[] => Array.from({ length: 97 }, (_, k) => [rad * Math.cos((k * Math.PI) / 48), rad * Math.sin((k * Math.PI) / 48), z] as Vec3);

  const posR = ringPts.filter((p) => p.c > 0).map((p) => [p.x, p.y, lift * (p.x * p.x + p.y * p.y)] as Vec3);
  const negR = ringPts.filter((p) => p.c < 0).map((p) => [p.x, p.y, lift * (p.x * p.x + p.y * p.y)] as Vec3);
  const posQ = conic.X.filter((_, i) => conic.y[i] > 0).map((p) => [p[0], p[1], surfQ(p[0], p[1])] as Vec3);
  const negQ = conic.X.filter((_, i) => conic.y[i] < 0).map((p) => [p[0], p[1], surfQ(p[0], p[1])] as Vec3);

  const disc = conic.B * conic.B - 4 * conic.A * conic.Cq;
  const scaleTerm = Math.max(Math.abs(conic.A), Math.abs(conic.B), Math.abs(conic.Cq)) ** 2;
  const conicType = Math.abs(disc) < 0.02 * scaleTerm ? (en ? 'nearly a parabola' : 'casi parábola') : disc < 0 ? (en ? 'ellipse' : 'elipse') : (en ? 'hyperbola' : 'hipérbola');
  const norm = Math.max(Math.abs(conic.A), Math.abs(conic.Cq), Math.abs(conic.B)) || 1;
  const cf = (v: number) => sn(v / norm, 2);

  const msg =
    mode === 'radial'
      ? lift < 0.05
        ? { tone: 'info' as const, text: (en ? 'Without lifting, no plane (no line in the plane) separates the rings. Increase elevation.' : 'Sin elevar, ningún plano (ninguna recta en el plano) separa un anillo del otro. Sube la elevación.') }
        : radial === 1
          ? { tone: 'good' as const, text: (en ? `The plane $z = ${num(h, 2)}$ separates both classes; below, its intersection with the surface projects to the circle $t\\,(x_1^2 + x_2^2) = h$, with radius ${num(rad, 2)}.` : `El plano $z = ${num(h, 2)}$ separa las dos clases; abajo, su corte con la superficie se proyecta en el círculo $t\\,(x_1^2 + x_2^2) = h$, de radio ${num(rad, 2)}.`) }
          : { tone: 'info' as const, text: (en ? `The plane $z = ${num(h, 2)}$ correctly classifies ${pct(radial, 1)}. Move it until it separates both clouds.` : `El plano $z = ${num(h, 2)}$ clasifica bien el ${pct(radial, 1)}. Muévelo hasta que separe las dos nubes.`) }
      : {
          tone: 'info' as const,
          text: (en ? `The boundary $${cf(conic.A)}x_1^2 ${conic.B / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.B / norm), 2)}x_1x_2 ${conic.Cq / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.Cq / norm), 2)}x_2^2 ${conic.Dl / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.Dl / norm), 2)}x_1 ${conic.E / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.E / norm), 2)}x_2 ${conic.F / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.F / norm), 2)} = 0$ is a ${conicType} ($B^2 - 4AC ${disc < 0 ? '<' : '>'} 0$).` : `La frontera $${cf(conic.A)}x_1^2 ${conic.B / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.B / norm), 2)}x_1x_2 ${conic.Cq / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.Cq / norm), 2)}x_2^2 ${conic.Dl / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.Dl / norm), 2)}x_1 ${conic.E / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.E / norm), 2)}x_2 ${conic.F / norm >= 0 ? '+' : '−'} ${sn(Math.abs(conic.F / norm), 2)} = 0$ es una ${conicType} ($B^2 - 4AC ${disc < 0 ? '<' : '>'} 0$).`),
        };

  return (
    <Widget
      onReset={() => {
        setMode(INIT.mode);
        setLift(INIT.t);
        setH(INIT.h);
        setKind(INIT.kind);
      }}
      hint={en ? "Drag to rotate the scene. In radial mode, lower elevation to 0 and raise it again; change the plane height." : "Gira la escena arrastrando. En el modo radial, baja la elevación a 0 y vuelve a subirla; mueve la altura del plano."}
      controls={
        <>
          <Segmented
            label={en ? "Feature space" : "Espacio de características"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'radial', label: '(x₁, x₂, x₁² + x₂²)' },
              { value: 'cuadratico', label: en ? "Full degree 2" : "Grado 2 completo" },
            ]}
          />
          {mode === 'radial' ? (
            <ControlGroup title={en ? "Lifting" : "Levantamiento"}>
              <Slider label={en ? "Elevation $t$ in $z = t\\,(x_1^2 + x_2^2)$" : "Elevación $t$ en $z = t\\,(x_1^2 + x_2^2)$"} value={lift} min={0} max={1} step={0.01} onChange={setLift} />
              <Slider label={en ? "Plane height $h$" : "Altura del plano $h$"} value={h} min={0.2} max={4} step={0.01} onChange={setH} color="var(--viz-5)" />
            </ControlGroup>
          ) : (
            <Segmented
              label={en ? "Data" : "Datos"}
              value={kind}
              onChange={setKind}
              options={[
                { value: 'elipse', label: en ? "Tilted ellipse" : "Elipse inclinada" },
                { value: 'xor', label: en ? "Sign of x₁x₂" : "Signo de x₁x₂" },
              ]}
            />
          )}
        </>
      }
      readouts={
        mode === 'radial' ? (
          <>
            <Readout label={en ? "Accuracy of plane $z = h$" : "Exactitud del plano $z = h$"} value={pct(radial, 1)} emphasis />
            <Readout label={en ? "Radius of projected circle $\\sqrt{h/t}$" : "Radio del círculo proyectado $\\sqrt{h/t}$"} value={Number.isFinite(rad) ? num(rad, 2) : (en ? 'none' : 'ninguno')} />
            <Readout label={en ? "Dimension" : "Dimensión"} value={en ? "from 2 to 3" : "de 2 a 3"} />
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={en ? "Training accuracy" : "Exactitud de entrenamiento"} value={pct(conic.acc, 1)} emphasis />
            <Readout label={en ? "Support vectors" : "Vectores soporte"} value={`${conic.nSV} ${en ? 'of' : 'de'} ${conic.X.length}`} />
            <Readout label={en ? "$k(\\vb{x}_1, \\vb{x}_2)$ and $\\phi(\\vb{x}_1)\\T\\phi(\\vb{x}_2)$" : "$k(\\vb{x}_1, \\vb{x}_2)$ y $\\phi(\\vb{x}_1)\\T\\phi(\\vb{x}_2)$"} value={`${num(conic.k01, 4)} ${en ? 'and' : 'y'} ${num(conic.ph01, 4)}`} />
            <Readout label={en ? "Discriminant $B^2 - 4AC$ (normalized)" : "Discriminante $B^2 - 4AC$ (normalizado)"} value={sn(disc / norm / norm, 3)} />
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          </>
        )
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={
            mode === 'radial'
              ? [
                  { label: en ? "class +1 (inner ring)" : "clase +1 (anillo interior)", color: 'var(--viz-2)', kind: 'dot' },
                  { label: en ? "class −1 (outer ring)" : "clase −1 (anillo exterior)", color: 'var(--viz-1)', kind: 'dot' },
                  { label: en ? "plane $z = h$ and its circle" : "plano $z = h$ y su círculo", color: 'var(--viz-5)', kind: 'line' },
                ]
              : [
                  { label: en ? "class +1" : "clase +1", color: 'var(--viz-2)', kind: 'dot' },
                  { label: en ? "class −1" : "clase −1", color: 'var(--viz-1)', kind: 'dot' },
                  { label: en ? 'surface $z = f(\\vb{x})$' : 'superficie $z = f(\\vb{x})$', color: 'var(--seq-400)', kind: 'area' },
                  { label: en ? 'boundary $f(\\vb{x}) = 0$' : 'frontera $f(\\vb{x}) = 0$', color: 'var(--viz-5)', kind: 'line' },
                ]
          }
        />
      </div>
      <Scene3D height={narrow ? 330 : 400} extent={EXT} axisLabels={false} camera={narrow ? [6.2, -7.4, 5.4] : [5.4, -6.6, 4.6]} ariaLabel={en ? "Plane data lifted to a three-dimensional feature space" : "Datos del plano elevados a un espacio de características de tres dimensiones"}>
        {mode === 'radial' ? (
          <>
            <Surface f={surfR} x={[-EXT, EXT]} y={[-EXT, EXT]} resolution={40} opacity={0.18} />
            <Points3D points={posR} color={t.viz[1]} size={0.06} />
            <Points3D points={negR} color={t.viz[0]} size={0.06} />
            <mesh position={[0, 0, h]}>
              <planeGeometry args={[2 * EXT, 2 * EXT]} />
              <meshStandardMaterial color={t.viz[4]} transparent opacity={0.22} side={2} depthWrite={false} />
            </mesh>
            {Number.isFinite(rad) && rad < 3.6 && <DreiLine points={circle(rad, h)} color={t.viz[4]} lineWidth={2.5} />}
            {Number.isFinite(rad) && rad < 3.6 && <DreiLine points={circle(rad, 0.01)} color={t.viz[4]} lineWidth={2} dashed dashSize={0.12} gapSize={0.08} />}
            <Label3D at={[0, 0, Math.min(6, 4 * lift + 0.6)]} tex="z = x_1^2 + x_2^2" color={t.ink2} />
          </>
        ) : (
          <>
            <Surface f={surfQ} x={[-EXT, EXT]} y={[-EXT, EXT]} resolution={56} opacity={0.55} />
            <PlaneSpan u={[1, 0, 0]} v={[0, 1, 0]} color={t.ink3} extent={EXT} opacity={0.12} />
            <Points3D points={posQ} color={t.viz[1]} size={0.06} />
            <Points3D points={negQ} color={t.viz[0]} size={0.06} />
            {conic.segs.length > 0 && <DreiLine points={conic.segs.flatMap(([a, b]) => [[a[0], a[1], 0.02] as Vec3, [b[0], b[1], 0.02] as Vec3])} segments color={t.viz[4]} lineWidth={2.5} />}
            <Label3D at={[EXT + 0.35, 0, 0]} tex="x_1" color={t.ink2} />
            <Label3D at={[0, EXT + 0.35, 0]} tex="x_2" color={t.ink2} />
          </>
        )}
      </Scene3D>
    </Widget>
  );
}
