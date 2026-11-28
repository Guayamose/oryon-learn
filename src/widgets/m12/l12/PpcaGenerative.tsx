import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, Callout, RichText, Plot, PointMark, Parametric, Segment, Label, rng, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Points3D, Curve3D, PlaneSpan } from '@/widgets/kit/Scene3D';
import { fx, num, panelTitle, r2, useNarrow } from './lib';

/*
  Interactivo 1 de m12-l12: el modelo generativo de la PPCA.
  Modelo explícito: x = W z + ε, z ~ N(0, I2), ε ~ N(0, σ² I3), con W = U diag(s) (U 3x2 con columnas ortonormales, s = (1.9, 1.0)).
  Los 150 pares (z_i, e_i) salen de rng(7) y NO cambian: al mover σ solo se reescala el ruido, así que la nube se engrosa de forma continua.
  Para el punto elegido: media posterior m = M⁻¹ Wᵀ x con M = WᵀW + σ²I (diagonal, porque WᵀW = diag(s²)),
  covarianza posterior σ² M⁻¹, reconstrucción W m y proyección ortogonal P x = U Uᵀ x (coordenadas latentes S⁻¹ Uᵀ x).
*/

const N = 150;
const S_SV = [1.9, 1.0];
const gen = rng(7);
const Z: number[][] = Array.from({ length: N }, () => [gen.normal(), gen.normal()]);
const E: number[][] = Array.from({ length: N }, () => [gen.normal(), gen.normal(), gen.normal()]);

// U: Gram-Schmidt sobre dos vectores fijos
const U: Vec3[] = (() => {
  const a: Vec3 = [0.86, 0.3, 0.38];
  const na = Math.hypot(...a);
  const u1: Vec3 = [a[0] / na, a[1] / na, a[2] / na];
  const b: Vec3 = [-0.2, 0.9, 0.2];
  const pr = b[0] * u1[0] + b[1] * u1[1] + b[2] * u1[2];
  const c: Vec3 = [b[0] - pr * u1[0], b[1] - pr * u1[1], b[2] - pr * u1[2]];
  const nc = Math.hypot(...c);
  return [u1, [c[0] / nc, c[1] / nc, c[2] / nc]];
})();

const combo = (a: number, b: number): Vec3 => [a * U[0][0] + b * U[1][0], a * U[0][1] + b * U[1][1], a * U[0][2] + b * U[1][2]];

export default function PpcaGenerative({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [sigma, setSigma] = useState(0.7);
  const [idx, setIdx] = useState(131);
  const [showCloud, setShowCloud] = useState(true);
  const [showPlane, setShowPlane] = useState(true);
  const narrow = useNarrow();
  const t = useThemeTokens();

  const X = useMemo<Vec3[]>(
    () => Z.map((z, i) => {
      const p = combo(S_SV[0] * z[0], S_SV[1] * z[1]);
      return [p[0] + sigma * E[i][0], p[1] + sigma * E[i][1], p[2] + sigma * E[i][2]] as Vec3;
    }),
    [sigma],
  );
  const x = X[idx];
  const s2 = sigma * sigma;
  // coordenadas de x en la base U (la parte que ve el plano)
  const c = [0, 1].map((j) => U[j][0] * x[0] + U[j][1] * x[1] + U[j][2] * x[2]);
  const perp = Math.sqrt(Math.max(x[0] * x[0] + x[1] * x[1] + x[2] * x[2] - c[0] * c[0] - c[1] * c[1], 0));
  const zPca = [c[0] / S_SV[0], c[1] / S_SV[1]]; // proyección ortogonal en coordenadas latentes
  const shrink = S_SV.map((s) => (s * s) / (s * s + s2));
  const zPost = [shrink[0] * zPca[0], shrink[1] * zPca[1]]; // media posterior
  const sdPost = S_SV.map((s) => sigma / Math.sqrt(s * s + s2));
  const pPca = combo(c[0], c[1]);
  const pPost = combo(S_SV[0] * zPost[0], S_SV[1] * zPost[1]);
  const gap = Math.hypot(pPca[0] - pPost[0], pPca[1] - pPost[1], pPca[2] - pPost[2]);
  const zTrue = Z[idx];

  const sceneH = narrow ? 300 : 380;
  const ring = (rad: number) => (th: number): [number, number] => [r2(rad * Math.cos(th)), r2(rad * Math.sin(th))];

  return (
    <Widget locale={locale}
      onReset={() => {
        setSigma(0.7);
        setIdx(131);
        setShowCloud(true);
        setShowPlane(true);
      }}
      hint={en ? "Drag to orbit. Lower σ to nearly zero. The cloud flattens onto the plane, the posterior ellipse contracts, and the teal posterior mean approaches the orange orthogonal projection. Raise σ and see how much the weak direction shrinks toward the origin." : "Arrastra la escena para orbitar. Baja σ hasta casi 0: la nube se aplasta sobre el plano, la elipse posterior se encoge y la media posterior (aguamarina) llega a la proyección ortogonal (naranja). Súbela y mira cuánto se encoge hacia el origen la dirección débil."}
      controls={
        <>
          <Slider label={en ? "Noise standard deviation $\\sigma$" : "Desviación del ruido $\\sigma$"} value={sigma} min={0.02} max={1.6} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} color="var(--viz-8)" />
          <Slider label={en ? "Selected point $i$" : "Punto elegido $i$"} value={idx} min={0} max={N - 1} step={1} onChange={setIdx} format={(v) => String(v)} color="var(--viz-5)" />
          <Toggle label={en ? "Show data cloud" : "Mostrar la nube de datos"} checked={showCloud} onChange={setShowCloud} />
          <Toggle label={en ? "Show the plane of $\\mathbf{W}$" : "Mostrar el plano de $\\mathbf{W}$"} checked={showPlane} onChange={setShowPlane} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Noise variance $\\sigma^2$" : "Varianza del ruido $\\sigma^2$"} value={fx(s2, 3)} tex />
          <Readout label={en ? "Shrinkage $s_1^2/(s_1^2+\\sigma^2)$ (strong direction)" : "Encogimiento $s_1^2/(s_1^2+\\sigma^2)$ (dirección fuerte)"} value={fx(shrink[0], 3)} tex />
          <Readout label={en ? "Shrinkage $s_2^2/(s_2^2+\\sigma^2)$ (weak direction)" : "Encogimiento $s_2^2/(s_2^2+\\sigma^2)$ (dirección débil)"} value={fx(shrink[1], 3)} tex />
          <Readout label={en ? "Distance between $\\mathbf{W}\\mathbf{m}$ and the orthogonal projection" : "Distancia entre $\\mathbf{W}\\mathbf{m}$ y la proyección ortogonal"} value={fx(gap, 3)} emphasis />
          <Readout label={en ? "Distance from point to plane" : "Distancia del punto al plano"} value={fx(perp, 3)} />
          <Callout tone={sigma < 0.12 ? 'good' : 'info'}>
            <RichText
              text={
                sigma < 0.12
                  ? (en ? `At $\\sigma^2 = ${num(s2, 3)}$, the shrinkage factors are $${num(shrink[0], 3)}$ and $${num(shrink[1], 3)}$. The posterior mean is practically the orthogonal PCA projection, and the posterior is nearly a point.` : `Con $\\sigma^2 = ${num(s2, 3)}$ los factores de encogimiento valen $${num(shrink[0], 3)}$ y $${num(shrink[1], 3)}$: la media posterior es, a efectos prácticos, la proyección ortogonal de PCA, y la posterior casi un punto.`)
                  : (en ? `At $\\sigma^2 = ${num(s2, 2)}$, the weak direction ($s_2 = 1$) shrinks by ${num((1 - shrink[1]) * 100, 0)}% and the strong direction by ${num((1 - shrink[0]) * 100, 0)}%. The posterior mean differs from the orthogonal projection, and the posterior ellipse has standard deviations $${num(sdPost[0], 2)}$ and $${num(sdPost[1], 2)}$.` : `Con $\\sigma^2 = ${num(s2, 2)}$ la dirección débil ($s_2 = 1$) se encoge un ${num((1 - shrink[1]) * 100, 0)} % y la fuerte un ${num((1 - shrink[0]) * 100, 0)} %: la media posterior no es la proyección ortogonal, y la posterior es una elipse con desviaciones $${num(sdPost[0], 2)}$ y $${num(sdPost[1], 2)}$.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Data space $\\mathbb{R}^3$: $\\mathbf{x} = \\mathbf{W}\\mathbf{z} + \\boldsymbol\\varepsilon$" : "Espacio de los datos $\\mathbb{R}^3$: $\\mathbf{x} = \\mathbf{W}\\mathbf{z} + \\boldsymbol\\varepsilon$"} />
          </div>
          <Scene3D height={sceneH} extent={5} camera={[8.5, -9.5, 6.5]} axisLabels={false} ariaLabel={en ? "3D cloud flattened around the plane spanned by W" : "Nube de puntos 3D con forma de torta alrededor del plano generado por W"}>
            {showCloud && <Points3D points={X} color={t.viz[0]} size={0.06} />}
            {showPlane && <PlaneSpan u={U[0]} v={U[1]} color={t.viz[3]} extent={4.5} opacity={0.14} />}
            <Points3D points={[x]} color={t.viz[7]} size={0.17} />
            <Points3D points={[pPca]} color={t.viz[1]} size={0.13} />
            <Points3D points={[pPost]} color={t.viz[2]} size={0.13} />
            <Curve3D points={[x, pPca]} color={t.viz[1]} width={2} />
            <Curve3D points={[x, pPost]} color={t.viz[2]} width={2} />
          </Scene3D>
          <Legend
            items={[
              { label: (en ? "data" : 'datos'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? "selected point" : 'punto elegido'), color: 'var(--viz-8)', kind: 'dot' },
              { label: (en ? "orthogonal projection (PCA)" : 'proyección ortogonal (PCA)'), color: 'var(--viz-2)', kind: 'dot' },
              { label: (en ? "reconstruction $\\mathbf{W}\\mathbf{m}$ (posterior mean)" : 'reconstrucción $\\mathbf{W}\\mathbf{m}$ (media posterior)'), color: 'var(--viz-3)', kind: 'dot' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Latent space $\\mathbb{R}^2$: prior $\\mathcal{N}(\\mathbf{0}, \\mathbf{I})$ and posterior of the selected point" : "Espacio latente $\\mathbb{R}^2$: a priori $\\mathcal{N}(\\mathbf{0}, \\mathbf{I})$ y posterior del punto elegido"} />
          </div>
          <Plot x={[-3.2, 3.2]} y={[-3.2, 3.2]} grid axes ticks={false} margin={{ top: 4, bottom: 4, left: 4, right: 4 }} ariaLabel={en ? "Latent plane with the posterior ellipse, posterior mean and orthogonal projection" : "Plano latente con la elipse posterior, la media posterior y la proyección ortogonal"}>
            <Parametric f={ring(1)} color="var(--ink-3)" width={1.2} dashed />
            <Parametric f={ring(2)} color="var(--ink-3)" width={1.2} dashed />
            <Parametric f={(th) => [r2(zPost[0] + 2 * sdPost[0] * Math.cos(th)), r2(zPost[1] + 2 * sdPost[1] * Math.sin(th))]} color="var(--viz-3)" width={2.2} />
            <Segment from={[r2(zPca[0]), r2(zPca[1])]} to={[r2(zPost[0]), r2(zPost[1])]} color="var(--ink-3)" width={1.4} dashed />
            <PointMark at={[r2(zTrue[0]), r2(zTrue[1])]} color="var(--ink-2)" r={5} hollow />
            <PointMark at={[r2(zPca[0]), r2(zPca[1])]} color="var(--viz-2)" r={5.5} />
            <PointMark at={[r2(zPost[0]), r2(zPost[1])]} color="var(--viz-3)" r={5.5} />
            <Label at={[3.1, -0.25]} tex="z_1" color="var(--ink-2)" />
            <Label at={[0.2, 3.0]} tex="z_2" color="var(--ink-2)" />
          </Plot>
          <Legend
            items={[
              { label: (en ? "circles of radius 1 and 2 (prior)" : 'círculos de radio 1 y 2 (a priori)'), color: 'var(--ink-3)' },
              { label: (en ? "$\\mathbf{S}^{-1}\\mathbf{U}^\\top\\mathbf{x}$ (orthogonal projection)" : '$\\mathbf{S}^{-1}\\mathbf{U}^\\top\\mathbf{x}$ (proyección ortogonal)'), color: 'var(--viz-2)', kind: 'dot' },
              { label: (en ? "posterior mean $\\mathbf{m}$ and two-standard-deviation ellipse" : 'media posterior $\\mathbf{m}$ y elipse de dos desviaciones posteriores'), color: 'var(--viz-3)' },
              { label: (en ? "$\\mathbf{z}_i$ that generated this point" : '$\\mathbf{z}_i$ que generó el punto'), color: 'var(--ink-2)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
