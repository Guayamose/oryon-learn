import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, Callout, RichText, Plot, PointMark, Arrow, rng, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Points3D, Arrow3D, PlaneSpan } from '@/widgets/kit/Scene3D';
import { covOfCentered, centerM, eigSym, fx, matVec, num, panelTitle, r2, rot3, useNarrow, useWidth, type Mat } from './lib';

/*
  Interactivo 2 de m12-l10: ejes principales en 3D.
  Modelo explícito: x_i = R(yaw, pitch, roll) diag(σ1, σ2, σ3) z_i con z_i ~ N(0, I) (150 puntos, rng(11)), centrado exactamente.
  Los controles cambian σ2/σ1, σ3/σ1 (σ1 = 2.4) y la orientación R. Los ejes que se dibujan NO son los de R: son los autovectores
  de la covarianza muestral (Jacobi), con longitud 2√λ_i. El plano de proyección es el generado por los dos primeros.
*/

const N = 150;
const Z: Mat = (() => {
  const g = rng(11);
  return Array.from({ length: N }, () => [g.normal(), g.normal(), g.normal()]);
})();
const S1 = 2.4;

export default function Pca3dEllipsoid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [r2v, setR2] = useState(0.55);
  const [r3v, setR3] = useState(0.2);
  const [yaw, setYaw] = useState(35);
  const [pitch, setPitch] = useState(-25);
  const [roll, setRoll] = useState(20);
  const [showPlane, setShowPlane] = useState(true);
  const [showProj, setShowProj] = useState(true);
  const narrow = useNarrow();
  const t = useThemeTokens();
  const [barRef, barW] = useWidth<HTMLDivElement>(300, 200);

  const M = useMemo(() => {
    const R = rot3(yaw, pitch, roll);
    const sig = [S1, S1 * r2v, S1 * r3v];
    const X = centerM(Z.map((z) => matVec(R, z.map((v, j) => v * sig[j]))));
    const C = covOfCentered(X);
    const E = eigSym(C);
    const tr = E.values[0] + E.values[1] + E.values[2];
    const scores = X.map((x) => E.vectors.map((v) => v[0] * x[0] + v[1] * x[1] + v[2] * x[2]));
    const proj: Vec3[] = scores.map((s) => [
      s[0] * E.vectors[0][0] + s[1] * E.vectors[1][0],
      s[0] * E.vectors[0][1] + s[1] * E.vectors[1][1],
      s[0] * E.vectors[0][2] + s[1] * E.vectors[1][2],
    ]);
    return { X: X as Vec3[], E, tr, scores, proj };
  }, [r2v, r3v, yaw, pitch, roll]);

  const { E, tr } = M;
  const fr = E.values.map((l) => l / tr);
  const BW = Math.max(200, barW) - 8;
  const col = [t.viz[1], t.viz[2], t.viz[6]];
  const axes = E.vectors.map((v, i) => v.map((x) => x * 2 * Math.sqrt(Math.max(E.values[i], 0))) as Vec3);
  const spread = E.values[1] / E.values[0];
  const gap2 = E.values[2] / E.values[1];
  const sceneH = narrow ? 300 : 360;

  return (
    <Widget
      onReset={() => {
        setR2(0.55);
        setR3(0.2);
        setYaw(35);
        setPitch(-25);
        setRoll(20);
        setShowPlane(true);
        setShowProj(true);
      }}
      hint={en ? "Drag the scene to orbit. Change the ellipsoid shape and orientation: axes are recalculated and the chosen plane always has maximum variance." : "Arrastra la escena para orbitar. Cambia la forma del elipsoide y su orientación: los ejes se recalculan solos y el plano elegido siempre es el de mayor varianza."}
      controls={
        <>
          <Slider label={en ? "Width of second direction $\\sigma_2/\\sigma_1$" : "Anchura de la segunda dirección $\\sigma_2/\\sigma_1$"} value={r2v} min={0.1} max={1} step={0.01} onChange={setR2} format={(x) => num(x, 2)} color="var(--viz-3)" />
          <Slider label={en ? "Width of third direction $\\sigma_3/\\sigma_1$" : "Anchura de la tercera dirección $\\sigma_3/\\sigma_1$"} value={r3v} min={0.05} max={1} step={0.01} onChange={setR3} format={(x) => num(x, 2)} color="var(--viz-7)" />
          <Slider label={en ? "Rotate cloud: yaw" : "Girar la nube: guiñada"} value={yaw} min={-180} max={180} step={1} onChange={setYaw} format={(x) => `${num(x, 0)}°`} />
          <Slider label={en ? "Rotate cloud: pitch" : "Girar la nube: cabeceo"} value={pitch} min={-90} max={90} step={1} onChange={setPitch} format={(x) => `${num(x, 0)}°`} />
          <Slider label={en ? "Rotate cloud: roll" : "Girar la nube: alabeo"} value={roll} min={-180} max={180} step={1} onChange={setRoll} format={(x) => `${num(x, 0)}°`} />
          <Toggle label={en ? "Show plane of first two components" : "Mostrar el plano de las dos primeras componentes"} checked={showPlane} onChange={setShowPlane} />
          <Toggle label={en ? "Show projections onto plane" : "Mostrar las proyecciones sobre el plano"} checked={showProj} onChange={setShowProj} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\lambda_1$ (first eigenvalue)" : "$\\lambda_1$ (primer autovalor)"} value={fx(E.values[0], 2)} color="var(--viz-2)" />
          <Readout label="$\lambda_2$" value={fx(E.values[1], 2)} color="var(--viz-3)" />
          <Readout label="$\lambda_3$" value={fx(E.values[2], 2)} color="var(--viz-7)" />
          <Readout label={en ? "Variance explained by 2 components" : "Varianza explicada por 2 componentes"} value={`${num((fr[0] + fr[1]) * 100, 1)} %`} emphasis />
          <Readout label={en ? "Plane reconstruction error $=\\lambda_3$" : "Error de reconstrucción en el plano $=\\lambda_3$"} value={fx(E.values[2], 3)} />
          <Callout tone={spread > 0.85 || gap2 > 0.85 ? 'warn' : 'info'}>
            <RichText
              text={
                gap2 > 0.85
                  ? (en ? `With $\\lambda_3/\\lambda_2 = ${num(gap2, 2)}$ the second and third eigenvalues nearly coincide: the plane of the first two components itself is now undefined (axis $\\mathbf{v}_3$ can enter it at almost no cost).` : `Con $\\lambda_3/\\lambda_2 = ${num(gap2, 2)}$ el segundo y el tercer autovalor casi coinciden: ahora es el propio plano de las dos primeras componentes el que no está definido (el eje $\\mathbf{v}_3$ puede entrar en él casi sin coste).`)
                  : spread > 0.85
                  ? (en ? `With $\\lambda_2/\\lambda_1 = ${num(spread, 2)}$ the ellipsoid is nearly rotationally symmetric: axes $\\mathbf{v}_1$ and $\\mathbf{v}_2$ become unstable (any rotation in their plane is nearly as good), but their plane does not.` : `Con $\\lambda_2/\\lambda_1 = ${num(spread, 2)}$ el elipsoide es casi de revolución: los ejes $\\mathbf{v}_1$ y $\\mathbf{v}_2$ se vuelven inestables (cualquier giro dentro de su plano es casi igual de bueno), pero el plano que generan no.`)
                  : (en ? `The plane spanned by $\\mathbf{v}_1$ and $\\mathbf{v}_2$ retains ${num((fr[0] + fr[1]) * 100, 1)} % of variance; what is lost by flattening the cloud onto it is $\\lambda_3/\\operatorname{tr}\\mathbf{C} = ${num(fr[2] * 100, 1)}$ %.` : `El plano generado por $\\mathbf{v}_1$ y $\\mathbf{v}_2$ retiene el ${num((fr[0] + fr[1]) * 100, 1)} % de la varianza; lo que se pierde al aplastar la nube sobre él es $\\lambda_3/\\operatorname{tr}\\mathbf{C} = ${num(fr[2] * 100, 1)}$ %.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Scene3D height={sceneH} extent={4} camera={[7.5, -8.5, 5.5]} axisLabels={false} ariaLabel={en ? "3D point cloud with its three principal axes" : "Nube de puntos 3D con sus tres ejes principales"}>
            <Points3D points={M.X} color={t.viz[0]} size={0.075} />
            {showProj && <Points3D points={M.proj} color={t.viz[1]} size={0.04} />}
            {showPlane && <PlaneSpan u={E.vectors[0] as Vec3} v={E.vectors[1] as Vec3} color={t.viz[1]} extent={3.4} opacity={0.12} />}
            {axes.map((a, i) => (
              <Arrow3D key={i} to={a} color={col[i]} width={0.05} />
            ))}
          </Scene3D>
          <Legend
            items={[
              { label: en ? 'data' : 'datos', color: 'var(--viz-1)', kind: 'dot' },
              { label: '$\\mathbf{v}_1$', color: 'var(--viz-2)' },
              { label: '$\\mathbf{v}_2$', color: 'var(--viz-3)' },
              { label: '$\\mathbf{v}_3$', color: 'var(--viz-7)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Projected cloud: scores on $(\\mathbf{v}_1, \\mathbf{v}_2)$" : "Nube proyectada: puntuaciones en $(\\mathbf{v}_1, \\mathbf{v}_2)$"} />
          </div>
          <Plot x={[-8, 8]} y={[-6, 6]} grid axes ticks={false} margin={{ top: 4, bottom: 4, left: 4, right: 4 }} ariaLabel={en ? "Data scores on first two components" : "Puntuaciones de los datos en las dos primeras componentes"}>
            {M.scores.map((s, i) => (
              <PointMark key={i} at={[r2(s[0]), r2(s[1])]} color="var(--viz-1)" r={3} />
            ))}
            <Arrow to={[r2(2 * Math.sqrt(E.values[0])), 0]} color="var(--viz-2)" width={2.4} />
            <Arrow to={[0, r2(2 * Math.sqrt(E.values[1]))]} color="var(--viz-3)" width={2.4} />
          </Plot>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? "Variance explained by each component" : "Varianza explicada por cada componente"} />
          </div>
          <div ref={barRef} style={{ minWidth: 0 }}>
            <svg width={BW + 8} height={36} role="img" aria-label={en ? "Stacked bar of each component’s variance fraction" : "Barra apilada con la fracción de varianza de cada componente"}>
              <rect x={4} y={6} width={r2(fr[0] * BW)} height={24} fill="var(--viz-2)" />
              <rect x={r2(4 + fr[0] * BW)} y={6} width={r2(fr[1] * BW)} height={24} fill="var(--viz-3)" />
              <rect x={r2(4 + (fr[0] + fr[1]) * BW)} y={6} width={r2(fr[2] * BW)} height={24} fill="var(--viz-7)" />
              <rect x={4} y={6} width={BW} height={24} fill="none" stroke="var(--viz-axis)" strokeWidth={1.25} />
            </svg>
          </div>
          <Legend
            items={[
              { label: `${num(fr[0] * 100, 1)} %`, color: 'var(--viz-2)' },
              { label: `${num(fr[1] * 100, 1)} %`, color: 'var(--viz-3)' },
              { label: `${num(fr[2] * 100, 1)} %`, color: 'var(--viz-7)' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
