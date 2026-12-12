import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Toggle, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { makeToy, trainVicreg, covSpectrum, centroidAcc, effRank, num, pct, panelTitle, SvgText, GROUP_COLORS, useWidth, useNarrow, p2, TOY } from './lib';

/*
  Interactivo «Cada término de VICReg evita un fallo» de m12-l23.
  Pregunta: ¿qué fallo aparece al quitar cada término de VICReg?
  Codificador lineal z = W x ∈ R^4 sobre los datos de juguete (5 grupos en 4 direcciones de contenido compartidas por
  las dos vistas, 4 direcciones de «estilo» independientes en cada vista y ruido isótropo), entrenado 600 pasos de Adam
  con ℓ = λ s + μ (v + v') + ν (c + c'), μ = 25. Se dibuja la nube de la vista 1 en sus dos componentes principales
  (con segmentos hasta la vista 2 de 40 puntos), el espectro de su covarianza y las lecturas de cada término.
  Las etiquetas de grupo solo colorean y evalúan (centroide más cercano); el entrenamiento no las ve.
*/

const TOYDATA = makeToy();
const NU = ['1', '5', '25'] as const;
const LAM = ['5', '25', '100'] as const;
const AX = 5;

export default function VicregTerms({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const narrow = useNarrow();
  const [useV, setV] = useState(true);
  const [useI, setI] = useState(true);
  const [useC, setC] = useState(true);
  const [nu, setNu] = useState<(typeof NU)[number]>('25');
  const [lam, setLam] = useState<(typeof LAM)[number]>('25');
  const res = useMemo(
    () => trainVicreg(TOYDATA, { lam: useI ? Number(lam) : 0, mu: useV ? 25 : 0, nu: useC ? Number(nu) : 0 }),
    [useV, useI, useC, nu, lam],
  );
  const sp = useMemo(() => covSpectrum(res.Z1), [res]);
  const acc = centroidAcc(res.Z1, TOYDATA.labels, TOY.K);
  const sds = sp.values.map((v) => Math.sqrt(v));
  const er = effRank(sds);
  const last = res.hist[res.hist.length - 1];
  const maxSd = Math.max(...sds);
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);

  const reset = () => {
    setV(true);
    setI(true);
    setC(true);
    setNu('25');
    setLam('25');
  };

  // proyección en las dos primeras componentes principales de la vista 1
  const v1 = sp.vectors.map((r) => r[0]);
  const v2 = sp.vectors.map((r) => r[1]);
  const mean = res.Z1[0].map((_, j) => res.Z1.reduce((s, z) => s + z[j], 0) / res.Z1.length);
  const proj = (z: number[]): [number, number] => {
    let a = 0;
    let b = 0;
    z.forEach((v, j) => {
      a += (v - mean[j]) * v1[j];
      b += (v - mean[j]) * v2[j];
    });
    return [a, b];
  };
  const P1 = res.Z1.map(proj);
  const P2 = res.Z2.map(proj);

  const W = Math.max(260, w);
  const side = Math.min(narrow ? W : W * 0.6, 340);
  const sx = (v: number) => p2(side / 2 + (v / AX) * (side / 2 - 8));
  const sy = (v: number) => p2(side / 2 - (v / AX) * (side / 2 - 8));
  const clampAx = (v: number) => Math.max(-AX * 1.02, Math.min(AX * 1.02, v));
  const specW = narrow ? W - 10 : Math.max(150, W - side - 24);
  const specH = narrow ? 140 : side - 30;
  const maxBar = Math.max(1.5, ...sp.values) * 1.1;

  let verdict: { tone: 'good' | 'warn' | 'info'; text: string };
  if (maxSd < 0.05) verdict = { tone: 'warn', text: (en ? "Complete collapse: without the variance term, a constant representation minimizes the invariance term." : 'Colapso completo: sin el término de varianza, la invarianza se minimiza con una representación constante.') };
  else if (er < 1.6) verdict = { tone: 'warn', text: (en ? "Dimensional collapse: each component has unit variance, but all repeat the same direction." : 'Colapso dimensional: cada componente tiene varianza 1, pero todas repiten la misma dirección.') };
  else if (last.s > 2) verdict = { tone: 'info', text: (en ? "Without invariance, the representation also uses each view's style. Pairs lie far apart and groups mix." : 'Sin invarianza, la representación usa también el «estilo» propio de cada vista: los pares quedan lejos y los grupos se mezclan.') };
  else if (er < 3.5) verdict = { tone: 'info', text: (en ? "Partial dimensional collapse: covariance has little weight relative to invariance, so some directions repeat." : 'Colapso dimensional parcial: la covarianza pesa poco frente a la invarianza y algunas direcciones se repiten.') };
  else verdict = { tone: 'good', text: (en ? "All four content directions survive, with decorrelated directions and nearby pairs." : 'Las cuatro direcciones de contenido sobreviven, decorrelacionadas y con los pares juntos.') };

  const spectrum = (
    <svg viewBox={`0 0 ${p2(specW)} ${p2(specH)}`} width={p2(specW)} height={p2(specH)} role="img" aria-label={en ? "Representation variances along the principal directions" : "Varianzas de la representación en sus direcciones principales"} style={{ display: 'block', maxWidth: '100%' }}>
      <line x1={0} x2={p2(specW)} y1={p2(specH - 20)} y2={p2(specH - 20)} stroke="var(--viz-axis)" />
      <line x1={0} x2={p2(specW)} y1={p2(specH - 20 - (1 / maxBar) * (specH - 40))} y2={p2(specH - 20 - (1 / maxBar) * (specH - 40))} stroke="var(--ink-3)" strokeDasharray="4 3" />
      <SvgText x={specW - 2} y={specH - 20 - (1 / maxBar) * (specH - 40) - 4} anchor="end" size={10} color="var(--ink-3)">
        γ² = 1
      </SvgText>
      {sp.values.map((v, i) => {
        const bw = specW / sp.values.length;
        const hh = p2((Math.min(v, maxBar) / maxBar) * (specH - 40));
        return (
          <g key={i}>
            <rect x={p2(i * bw + bw * 0.22)} y={p2(specH - 20 - hh)} width={p2(bw * 0.56)} height={hh} fill="var(--viz-3)" opacity={0.85} rx={2} />
            <SvgText x={i * bw + bw / 2} y={specH - 20 - hh - 4} anchor="middle" size={10} weight={500}>
              {num(v, v < 0.01 ? 3 : 2)}
            </SvgText>
            <SvgText x={i * bw + bw / 2} y={specH - 5} anchor="middle" size={10}>{`λ${i + 1}`}</SvgText>
          </g>
        );
      })}
    </svg>
  );

  if (!mounted) return <div aria-label={en ? "Preparing the VICReg experiment" : "Preparando el experimento de VICReg"} />;
  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Turn off one term at a time and see what breaks. Line segments join the two views of 40 examples, and colors mark groups hidden during training." : "Desactiva un término cada vez y mira qué se rompe. Los segmentos unen la vista 1 y la vista 2 de 40 ejemplos; los colores son los grupos, que el entrenamiento no ve."}
      controls={
        <>
          <Toggle label={en ? "Variance $\\mu\\,[v(\\mat{Z}) + v(\\mat{Z}')]$, $\\mu = 25$" : "Varianza $\\mu\\,[v(\\mat{Z}) + v(\\mat{Z}')]$, $\\mu = 25$"} checked={useV} onChange={setV} />
          <Toggle label={en ? "Invariance $\\lambda\\, s(\\mat{Z}, \\mat{Z}')$" : "Invarianza $\\lambda\\, s(\\mat{Z}, \\mat{Z}')$"} checked={useI} onChange={setI} />
          <Toggle label={en ? "Covariance $\\nu\\,[c(\\mat{Z}) + c(\\mat{Z}')]$" : "Covarianza $\\nu\\,[c(\\mat{Z}) + c(\\mat{Z}')]$"} checked={useC} onChange={setC} />
          <Segmented label={en ? "Invariance weight $\\lambda$" : "Peso de la invarianza $\\lambda$"} value={lam} onChange={setLam} options={LAM.map((v) => ({ value: v, label: v }))} />
          <Segmented label={en ? "Covariance weight $\\nu$" : "Peso de la covarianza $\\nu$"} value={nu} onChange={setNu} options={NU.map((v) => ({ value: v, label: v }))} />
        </>
      }
      readouts={
        <>
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
          <Readout label={en ? "Invariance $s(\\mat{Z}, \\mat{Z}')$" : "Invarianza $s(\\mat{Z}, \\mat{Z}')$"} value={num(last.s, 3)} />
          <Readout label={en ? "Variance $v + v'$ (0 if all std. devs. ≥ 1)" : "Varianza $v + v'$ (0 si toda desv. típica ≥ 1)"} value={num(last.v, 3)} />
          <Readout label={en ? "Covariance $c + c'$" : "Covarianza $c + c'$"} value={num(last.c, 3)} />
          <Readout label={en ? "Min. / max. principal standard deviation" : "Desviación principal mínima / máxima"} value={`${num(Math.min(...sds), 2)} / ${num(Math.max(...sds), 2)}`} />
          <Readout label={en ? "Effective rank" : "Rango efectivo"} value={maxSd < 0.05 ? (en ? "undefined: all ≈ 0" : 'sin sentido: todo ≈ 0') : (en ? `${num(er, 2)} of 4` : `${num(er, 2)} de 4`)} emphasis />
          <Readout label={en ? "Nearest-centroid accuracy" : "Acierto del centroide más cercano"} value={pct(acc, 1)} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? "View 1 along its two principal components" : "Vista 1 en sus dos componentes principales"} />
            </div>
            <svg viewBox={`0 0 ${p2(side)} ${p2(side)}`} width={p2(side)} height={p2(side)} role="img" aria-label={en ? "Representation scatter plot" : "Nube de representaciones"} style={{ display: 'block', maxWidth: '100%' }}>
              <rect x={0} y={0} width={p2(side)} height={p2(side)} fill="none" stroke="var(--viz-grid)" />
              <line x1={sx(-AX)} x2={sx(AX)} y1={sy(0)} y2={sy(0)} stroke="var(--viz-grid)" />
              <line x1={sx(0)} x2={sx(0)} y1={sy(-AX)} y2={sy(AX)} stroke="var(--viz-grid)" />
              <circle cx={sx(0)} cy={sy(0)} r={p2((1 / AX) * (side / 2 - 8))} fill="none" stroke="var(--ink-3)" strokeDasharray="3 3" />
              {P1.slice(0, 40).map((p, i) => (
                <line key={`s${i}`} x1={sx(clampAx(p[0]))} y1={sy(clampAx(p[1]))} x2={sx(clampAx(P2[i][0]))} y2={sy(clampAx(P2[i][1]))} stroke="var(--ink-3)" strokeWidth={1} opacity={0.7} />
              ))}
              {P1.map((p, i) => (
                <circle key={i} cx={sx(clampAx(p[0]))} cy={sy(clampAx(p[1]))} r={2.6} fill={GROUP_COLORS[TOYDATA.labels[i]]} opacity={0.8} />
              ))}
              <SvgText x={side - 6} y={14} anchor="end" size={10} color="var(--ink-3)">
                {(en ? `axes ±${AX}, circle radius 1` : `ejes ±${AX}; círculo: radio 1`)}
              </SvgText>
            </svg>
          </div>
          <div style={{ minWidth: 0, flex: narrow ? '1 1 100%' : '1 1 0' }}>
            <div style={panelTitle}>
              <RichText text={en ? "Covariance spectrum of view 1" : "Espectro de la covarianza de la vista 1"} />
            </div>
            {spectrum}
          </div>
        </div>
        <Legend
          items={[
            ...GROUP_COLORS.map((c, i) => ({ label: (en ? `group ${i + 1}` : `grupo ${i + 1}`), color: c, kind: 'dot' as const })),
            { label: (en ? "paired views" : 'par de vistas'), color: 'var(--ink-3)', kind: 'line' as const },
          ]}
        />
        <details>
          <summary>{en ? 'Projected points and group labels' : 'Puntos proyectados y etiquetas de grupo'}</summary>
          <p>{en ? 'On narrow screens, scroll the table horizontally.' : 'En pantallas estrechas, desplaza la tabla horizontalmente.'}</p>
          <div role="region" aria-label={en ? 'Projected points' : 'Puntos proyectados'} tabIndex={0} style={{ maxWidth: '100%', overflowX: 'auto', maxHeight: 280, overflowY: 'auto' }}>
            <table style={{ display: 'table', maxWidth: 'none', width: 'max-content', minWidth: '100%', whiteSpace: 'nowrap' }}><thead><tr><th scope="col" style={{ position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{en ? 'Sample' : 'Muestra'}</th><th scope="col">{en ? 'Group' : 'Grupo'}</th><th scope="col">PC1</th><th scope="col">PC2</th></tr></thead>
              <tbody>{P1.map((p, i) => <tr key={i}><th scope="row" style={{ position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{i + 1}</th><td>{TOYDATA.labels[i] + 1}</td><td>{num(p[0], 3)}</td><td>{num(p[1], 3)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </div>
    </Widget>
  );
}
