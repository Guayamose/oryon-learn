import { useState } from 'react';
import {
  Widget,
  Plot,
  DraggableVector,
  Polygon,
  Curve,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  useTween,
  ROLE,
  fmt,
  type Vec2,
} from '@/widgets/kit';
import { tnc, useMounted } from './lib';

/*
  La matriz de Gram solo ve longitudes y ángulos.
  Pregunta: ¿qué información sobre dos vectores guarda G = AᵀA y cuál pierde?
  El lector arrastra a₁ y a₂ y ve G, su determinante (el área del paralelogramo al cuadrado) y
  su definitud. Girar o reflejar los dos vectores a la vez no cambia G: la matriz de Gram
  determina los vectores salvo una transformación ortogonal. Si los vectores se alinean,
  det G = 0 y G pasa de definida a solo semidefinida.
*/

const A1_0: Vec2 = [2.2, 0.6];
const A2_0: Vec2 = [0.9, 1.9];

const rot = (v: Vec2, t: number): Vec2 => [Math.cos(t) * v[0] - Math.sin(t) * v[1], Math.sin(t) * v[0] + Math.cos(t) * v[1]];

/** Interactivo de m02-l13: matriz de Gram de dos vectores del plano. */
export default function GramVectors({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  // solo en el cliente: las funciones trigonométricas pueden diferir en el último bit entre servidor y navegador
  const mounted = useMounted();
  return mounted ? <Gram locale={locale} /> : <div style={{ minHeight: 470 }} aria-busy="true" />;
}

function Gram({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a1, setA1] = useState<Vec2>(A1_0);
  const [a2, setA2] = useState<Vec2>(A2_0);
  const [angTarget, setAngTarget] = useState(0);
  const [flip, setFlip] = useState(1); // 1 o -1 (reflexión respecto al eje vertical, animada)
  const ang = useTween(angTarget, 700);
  const fl = useTween(flip, 700);

  // vectores mostrados: reflexión (escala en x de 1 a -1) y giro
  const show = (v: Vec2): Vec2 => rot([v[0] * fl, v[1]], ang);
  const unshow = (w: Vec2): Vec2 => {
    const r = rot(w, -ang);
    return [Math.abs(fl) > 1e-3 ? r[0] / fl : r[0], r[1]];
  };
  const v1 = show(a1);
  const v2 = show(a2);

  const g11 = v1[0] * v1[0] + v1[1] * v1[1];
  const g12 = v1[0] * v2[0] + v1[1] * v2[1];
  const g22 = v2[0] * v2[0] + v2[1] * v2[1];
  const detG = g11 * g22 - g12 * g12;
  const area = Math.abs(v1[0] * v2[1] - v1[1] * v2[0]);
  const cos = g12 / Math.sqrt(Math.max(g11 * g22, 1e-12));
  const angle = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  const singular = detG < 1e-3 * Math.max(1, g11 * g22);

  const arc = (() => {
    const t1 = Math.atan2(v1[1], v1[0]);
    let t2 = Math.atan2(v2[1], v2[0]);
    while (t2 - t1 > Math.PI) t2 -= 2 * Math.PI;
    while (t2 - t1 < -Math.PI) t2 += 2 * Math.PI;
    const r = 0.55;
    const pts: Vec2[] = [];
    for (let i = 0; i <= 30; i++) {
      const t = t1 + ((t2 - t1) * i) / 30;
      pts.push([r * Math.cos(t), r * Math.sin(t)]);
    }
    return pts;
  })();

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the tips of $\\vb{a}_1$ and $\\vb{a}_2$. Then rotate or reflect both together and watch $\\mat{G}$." : "Arrastra las puntas de $\\vb{a}_1$ y $\\vb{a}_2$. Luego gira o refleja los dos a la vez y mira $\\mat{G}$."}
      onReset={() => {
        setA1(A1_0);
        setA2(A2_0);
        setAngTarget(0);
        setFlip(1);
      }}
      controls={
        <>
          <Button onClick={() => setAngTarget((t) => t + Math.PI / 4)}>{en ? "Rotate both 45°" : "Girar ambos 45°"}</Button>
          <Button onClick={() => setFlip((f) => -f)}>{en ? "Reflect both" : "Reflejar ambos"}</Button>
          <Button
            onClick={() => {
              const n = Math.hypot(a1[0], a1[1]) || 1;
              const k = 0.75 * Math.hypot(a2[0], a2[1]);
              setA2([(a1[0] / n) * k, (a1[1] / n) * k]);
            }}
          >
            <RichText text={en ? "Align $\\vb{a}_2$ with $\\vb{a}_1$" : "Alinear $\\vb{a}_2$ con $\\vb{a}_1$"} />
          </Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{G} = \\mat{A}\\T\\mat{A} = \\begin{bmatrix} ${tnc(g11)} & ${tnc(g12)} \\\\ ${tnc(g12)} & ${tnc(g22)} \\end{bmatrix}`} />
          <Readout label="$\norm{\vb{a}_1}^2,\ \norm{\vb{a}_2}^2$" value={`${fmt(g11, 2)}, ${fmt(g22, 2)}`} />
          <Readout label={en ? "Angle between them" : "Ángulo entre ellos"} value={`${fmt(angle, 1)}°`} />
          <Readout label="$\det\mat{G}$" value={fmt(detG, 3)} emphasis={singular} />
          <Readout label={en ? "Squared area of the parallelogram" : "Área del paralelogramo al cuadrado"} value={fmt(area * area, 3)} />
          <Callout tone={singular ? 'warn' : 'good'}>
            <RichText
              text={
                singular
                  ? (en ? 'Aligned vectors: $\\det\\mat{G} = 0$, and $\\mat{G}$ is **positive semidefinite** but not definite. $\\mat{G}\\vb{c} = \\vb{0}$ for the dependence coefficients.' : 'Vectores alineados: $\\det\\mat{G} = 0$, y $\\mat{G}$ es **semidefinida** pero no definida. $\\mat{G}\\vb{c} = \\vb{0}$ para los coeficientes de la dependencia.')
                  : (en ? 'Independent vectors: $\\mat{G}$ is **positive definite** and $\\det\\mat{G}$ is the area squared.' : 'Vectores independientes: $\\mat{G}$ es **definida positiva** y $\\det\\mat{G}$ es el área al cuadrado.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: '$\\vb{a}_1$', color: ROLE.e1, kind: 'arrow' },
            { label: '$\\vb{a}_2$', color: ROLE.e2, kind: 'arrow' },
            { label: (en ? 'parallelogram, area $\\sqrt{\\det\\mat{G}}$' : 'paralelogramo, área $\\sqrt{\\det\\mat{G}}$'), color: ROLE.u, kind: 'area' },
          ]}
        />
      </div>
      <Plot x={[-3.4, 3.4]} y={[-2.7, 2.7]} height={380} ariaLabel={en ? "Two vectors, their parallelogram, and their Gram matrix" : "Dos vectores, su paralelogramo y su matriz de Gram"}>
        <Polygon points={[[0, 0], v1, [v1[0] + v2[0], v1[1] + v2[1]], v2]} fill={ROLE.u} fillOpacity={0.13} stroke={ROLE.u} width={1} />
        <Curve points={arc} color="var(--ink-2)" width={1.4} />
        <DraggableVector value={v1} onChange={(w) => setA1(unshow(w))} color={ROLE.e1} label="\vb{a}_1" name="vector a1" />
        <DraggableVector value={v2} onChange={(w) => setA2(unshow(w))} color={ROLE.e2} label="\vb{a}_2" name="vector a2" />
      </Plot>
    </Widget>
  );
}
