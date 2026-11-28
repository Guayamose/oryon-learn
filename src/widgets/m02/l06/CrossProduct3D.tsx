import { useState, type ReactNode } from 'react';
import { Line } from '@react-three/drei';
import {
  Widget,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  ControlGroup,
  RichText,
  Legend,
  useThemeTokens,
  ROLE,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { SIGN, signColor, add3, sub3, scale3, dot3, cross3, norm3, detCols3, num, signedNum, tuple, useElementWidth, chipStyle } from './lib';
import { TipHandle, WheelZoomWithModifier, OrbitTarget, Parallelepiped, Parallelogram3D, TurnArc3D } from './lib3d';

/*
  Interactivo 6 de m02-l06: el producto vectorial y el producto mixto.
  Pregunta: ¿qué vector es u × v y por qué w · (u × v) es un volumen con signo?
  El lector mueve u y v: u × v (magenta) es perpendicular a los dos, su longitud es el área del paralelogramo
  (amarillo) y su sentido sigue la regla de la mano derecha (el arco de u a v gira en sentido antihorario visto
  desde la punta de u × v). Con w activado aparece el paralelepípedo: su volumen con signo es w · (u × v) = det[u v w],
  área de la base por la altura de w sobre el plano, positivo si w está del lado de u × v.
*/

const EXT = 3;
const NAMES = ['\\vb{u}', '\\vb{v}', '\\vb{w}'];
const VIZ_IDX = [1, 2, 6]; // naranja, aguamarina, violeta: las columnas de [u v w]
const CSS_COL = [ROLE.e1, ROLE.e2, ROLE.e3];
const U0: Vec3 = [2, 0.4, 0];
const V0: Vec3 = [0.6, 1.6, 0.3];
const W0: Vec3 = [0.4, 0.5, 1.5];

const CAM_WIDE: { position: Vec3; target: Vec3 } = { position: [5.6, -5.9, 4.9], target: [0.7, 0.4, 1.25] };
const CAM_NARROW: { position: Vec3; target: Vec3 } = { position: [6.5, -6.9, 5.6], target: [0.7, 0.4, 1.25] };

/** Producto vectorial u × v como normal con longitud igual al área, y producto mixto como volumen con signo. */
export default function CrossProduct3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const [vs, setVs] = useState<[Vec3, Vec3, Vec3]>([U0, V0, W0]);
  const [sel, setSel] = useState(0);
  const [showW, setShowW] = useState(false);
  const [showArc, setShowArc] = useState(true);
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>();
  const narrow = sceneW < 520;

  const [u, v, w] = vs;
  const c = cross3(u, v);
  const nc = norm3(c);
  const nu = norm3(u);
  const nv = norm3(v);
  const cosT = nu > 1e-9 && nv > 1e-9 ? dot3(u, v) / (nu * nv) : 1;
  const area = nu * nv * Math.sqrt(Math.max(0, 1 - cosT * cosT));
  const triple = dot3(w, c);
  const det = detCols3(u, v, w);
  const parallel = nc < 1e-6;
  const nHat: Vec3 = parallel ? [0, 0, 1] : scale3(c, 1 / nc);
  const hSigned = dot3(w, nHat);
  const foot = sub3(w, scale3(nHat, hSigned));
  const color = signColor(triple, 1e-6);
  const volColor = triple > 1e-6 ? t.divPos : triple < -1e-6 ? t.divNeg : t.ink3;

  const sv = showW ? sel : Math.min(sel, 1);
  const setV = (i: number, nv3: Vec3) => setVs((cur) => cur.map((x, j) => (j === i ? nv3 : x)) as [Vec3, Vec3, Vec3]);
  const tip = (p: Vec3, k = 0.32): Vec3 => {
    const n = norm3(p);
    return n < 1e-6 ? p : add3(p, scale3(p, k / n));
  };
  // la flecha de u × v puede ser muy larga: se dibuja entera, pero la escena se encuadra para longitudes moderadas
  const reset = () => {
    setVs([U0, V0, W0]);
    setSel(0);
    setShowW(false);
    setShowArc(true);
  };

  let status: ReactNode = null;
  if (parallel)
    status = (
      <Callout tone="warn">
        <RichText text={en ? "$\\vb{u}$ and $\\vb{v}$ are parallel: they generate no parallelogram and $\\vb{u}\\times\\vb{v} = \\vb{0}$." : "$\\vb{u}$ y $\\vb{v}$ son paralelos: no generan paralelogramo y $\\vb{u}\\times\\vb{v} = \\vb{0}$."} />
      </Callout>
    );
  else if (showW && Math.abs(triple) < 1e-6)
    status = (
      <Callout tone="warn">
        <RichText text={en ? "$\\vb{w}$ lies in the plane of $\\vb{u}$ and $\\vb{v}$: the parallelepiped is flat and $\\det[\\vb{u}\\;\\vb{v}\\;\\vb{w}] = 0$." : "$\\vb{w}$ está en el plano de $\\vb{u}$ y $\\vb{v}$: el paralelepípedo es plano y $\\det[\\vb{u}\\;\\vb{v}\\;\\vb{w}] = 0$."} />
      </Callout>
    );
  else if (showW && triple < 0)
    status = (
      <Callout tone="info">
        <RichText text={en ? "$\\vb{w}$ and $\\vb{u}\\times\\vb{v}$ are on opposite sides of the plane: $(\\vb{u}, \\vb{v}, \\vb{w})$ is left-handed and the scalar triple product is negative." : "$\\vb{w}$ y $\\vb{u}\\times\\vb{v}$ quedan a lados opuestos del plano: la terna $(\\vb{u}, \\vb{v}, \\vb{w})$ es levógira y el producto mixto es negativo."} />
      </Callout>
    );

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the vector tips or use the sliders. Rotate the scene by dragging the background; Ctrl + wheel zooms." : "Arrastra las puntas de los vectores o usa los deslizadores. Gira la escena arrastrando el fondo; Ctrl + rueda la acerca."}
      onReset={reset}
      controls={
        <>
          <ControlGroup>
            <Segmented
              label={en ? "Vector to edit" : "Vector que se edita"}
              value={String(sv)}
              onChange={(x) => setSel(Number(x))}
              options={NAMES.slice(0, showW ? 3 : 2).map((n, i) => ({ value: String(i), label: `$\\textcolor{${t.viz[VIZ_IDX[i]]}}{${n}}$` }))}
            />
            {(['x', 'y', 'z'] as const).map((ax, j) => (
              <Slider key={ax} label={`$${ax}$`} value={vs[sv][j]} min={-EXT} max={EXT} step={0.05} color={CSS_COL[sv]} format={(x) => num(x, 2)} onChange={(val) => setV(sv, vs[sv].map((cc, jj) => (jj === j ? val : cc)) as Vec3)} />
            ))}
          </ControlGroup>
          <Toggle label={en ? "Turn from $\\vb{u}$ to $\\vb{v}$" : "Giro de $\\vb{u}$ a $\\vb{v}$"} checked={showArc} onChange={setShowArc} color="var(--ink-2)" />
          <Toggle label={en ? "Third vector $\\vb{w}$" : "Tercer vector $\\vb{w}$"} checked={showW} onChange={setShowW} color={ROLE.e3} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" style={chipStyle} onClick={() => setVs([v, u, w])}>
              {en ? "Swap u and v" : "Intercambiar u y v"}
            </button>
            <button type="button" style={chipStyle} onClick={() => setVs([u, scale3(u, -0.7).map((x) => Number(x.toFixed(3))) as Vec3, w])}>
              {en ? "v parallel to u" : "v paralelo a u"}
            </button>
            {showW && (
              <button type="button" style={chipStyle} onClick={() => setVs([u, v, add3(scale3(u, 0.4), scale3(v, 0.6)).map((x) => Number(x.toFixed(3))) as Vec3])}>
                {en ? "w in the plane" : "w en el plano"}
              </button>
            )}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\vb{u}\times\vb{v}$" value={tuple(c, 2)} color={ROLE.w} />
          <Readout label="$\norm{\vb{u}\times\vb{v}}$" value={num(nc, 3)} emphasis />
          <Readout label={en ? "Area $\\norm{\\vb{u}}\\norm{\\vb{v}}\\sin\\theta$" : "Área $\\norm{\\vb{u}}\\norm{\\vb{v}}\\sin\\theta$"} value={num(area, 3)} />
          <Readout label={en ? "Dot product with $\\vb{u}$ and $\\vb{v}$" : "Producto escalar con $\\vb{u}$ y con $\\vb{v}$"} value={`${num(dot3(u, c), 3)}, ${num(dot3(v, c), 3)}`} />
          {showW && <Readout label="$\vb{w}\cdot(\vb{u}\times\vb{v})$" value={signedNum(triple, 3)} emphasis color={color} />}
          {showW && <Readout label="$\det[\vb{u}\;\vb{v}\;\vb{w}]$" value={signedNum(det, 3)} />}
          {showW && !parallel && <Readout label={en ? "Area × height $h$" : "Área × altura $h$"} value={`${num(nc, 2)} × ${num(Math.abs(hSigned), 2)}`} />}
          {status}
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: en ? 'parallelogram of $\\vb{u}, \\vb{v}$' : 'paralelogramo de $\\vb{u}, \\vb{v}$', color: 'var(--viz-4)', kind: 'area' },
            { label: '$\\vb{u}\\times\\vb{v}$', color: ROLE.w, kind: 'arrow' },
            ...(showW ? [{ label: en ? 'parallelepiped, sign of $\\det$' : 'paralelepípedo, signo de $\\det$', color: triple >= 0 ? SIGN.pos : SIGN.neg, kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <div ref={sceneRef}>
        <Scene3D key={narrow ? 'estrecha' : 'ancha'} height={narrow ? 380 : 430} extent={3} camera={narrow ? CAM_NARROW.position : CAM_WIDE.position} ariaLabel={en ? "Vectors u and v, their cross product and the parallelepiped with w" : "Vectores u y v, su producto vectorial y el paralelepípedo con w"}>
          <WheelZoomWithModifier />
          <OrbitTarget target={narrow ? CAM_NARROW.target : CAM_WIDE.target} />
          {!parallel && <Parallelogram3D a={u} b={v} color={t.viz[3]} opacity={0.28} edgeOpacity={0.9} />}
          {showW && !parallel && <Parallelepiped a={u} b={v} c={w} color={volColor} faceOpacity={0.1} edgeOpacity={0.7} edgeWidth={1.2} />}
          {showW && !parallel && Math.abs(hSigned) > 0.05 && (
            <group>
              <Line points={[w, foot]} color={t.ink2} lineWidth={1.6} dashed dashSize={0.1} gapSize={0.07} />
              {Math.abs(hSigned) > 0.4 && <Label3D at={add3(scale3(add3(w, foot), 0.5), [0.16, 0.16, 0])} tex="h" />}
            </group>
          )}
          {showArc && !parallel && <TurnArc3D u={u} v={v} radius={0.65} color={t.ink2} />}
          {!parallel && <Arrow3D to={c} color={t.viz[4]} width={0.045} />}
          {!parallel && <Label3D at={tip(c, 0.38)} tex="\vb{u}\times\vb{v}" />}
          {vs.slice(0, showW ? 3 : 2).map((p, i) => (
            <group key={i}>
              <Arrow3D to={p} color={t.viz[VIZ_IDX[i]]} width={0.04} />
              {norm3(p) > 1e-6 && <Label3D at={tip(p)} tex={NAMES[i]} />}
              <TipHandle pos={p} color={t.viz[VIZ_IDX[i]]} selected={i === sv} onSelect={() => setSel(i)} onChange={(nv3) => setV(i, nv3)} ext={EXT} />
            </group>
          ))}
        </Scene3D>
      </div>
    </Widget>
  );
}
