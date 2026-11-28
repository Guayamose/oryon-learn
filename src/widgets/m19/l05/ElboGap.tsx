import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Plot, FunctionGraph, Slider, Button, Readout, Legend, num, r2 } from '@/widgets/kit';

const normal = (z: number, mean: number, sigma: number) =>
  Math.exp(-0.5 * ((z - mean) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));

/** Una posterior gaussiana exacta permite medir la brecha del ELBO sin aproximaciones. */
export default function ElboGap({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [x, setX] = useState(1);
  const [noise, setNoise] = useState(0.7);
  const [mu, setMu] = useState(-0.8);
  const [sigma, setSigma] = useState(1.4);
  // z~N(0,1); x|z~N(z,noise²). La marginal y la posterior son gaussianas.
  const variance = noise * noise;
  const postMean = x / (1 + variance);
  const postVar = variance / (1 + variance);
  const postSigma = Math.sqrt(postVar);
  const logEvidence = -0.5 * (Math.log(2 * Math.PI * (1 + variance)) + x * x / (1 + variance));
  const kl = Math.max(0, 0.5 * ((sigma * sigma + (mu - postMean) ** 2) / postVar - 1 + Math.log(postVar / (sigma * sigma))));
  const elbo = logEvidence - kl;
  const maxDensity = Math.max(normal(mu, mu, sigma), normal(postMean, postMean, postSigma));

  // Barras con cero común: ELBO + KL = log p(x). La KL empieza en el extremo del ELBO.
  const lo = Math.min(0, elbo, logEvidence);
  const hi = Math.max(0, elbo, logEvidence);
  const margin = Math.max(0.15, (hi - lo) * 0.08);
  const left = lo - margin;
  const right = hi + margin;
  const sx = (n: number) => r2(120 + 250 * (n - left) / (right - left));
  const bar = (a: number, b: number) => ({ x: Math.min(sx(a), sx(b)), width: Math.abs(sx(b) - sx(a)) });
  const e = bar(0, elbo);
  const gap = bar(elbo, logEvidence);
  const evidenceBar = bar(0, logEvidence);

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Mueve los parámetros de q y observa la brecha. Igualar q a la posterior la lleva exactamente a cero.")}
      onReset={() => { setX(1); setNoise(0.7); setMu(-0.8); setSigma(1.4); }}
      controls={
        <>
          <Slider label={tr("Observación x")} value={x} min={-2} max={2} step={0.1} onChange={setX} />
          <Slider label={tr("Desviación del ruido")} value={noise} min={0.2} max={2} step={0.05} onChange={setNoise} />
          <Slider label={tr("Media de q")} value={mu} min={-3} max={3} step={0.01} onChange={setMu} />
          <Slider label={tr("Desviación de q")} value={sigma} min={0.15} max={2} step={0.01} onChange={setSigma} />
          <Button onClick={() => { setMu(postMean); setSigma(postSigma); }}>{""}{tr("Igualar q a la posterior")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Posterior: media")} value={num(postMean, 3)} />
          <Readout label={tr("Posterior: desviación")} value={num(postSigma, 3)} />
          <Readout label="log p(x)" value={num(logEvidence, 3)} />
          <Readout label="ELBO" value={num(elbo, 3)} />
          <Readout label={tr("Brecha KL")} value={num(kl, 3)} emphasis />
        </>
      }
    >
      <Legend items={[
        { label: tr("Posterior exacta"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("Aproximación q"), color: 'var(--viz-2)', kind: 'line' },
      ]} />
      <Plot x={[-5, 5]} y={[0, maxDensity * 1.15]} equal={false} height={220} xLabel="z" yLabel={tr("densidad")} ariaLabel={tr("Posterior exacta y aproximación variacional")}>
        <FunctionGraph f={(z) => normal(z, postMean, postSigma)} color="var(--viz-1)" width={2.5} />
        <FunctionGraph f={(z) => normal(z, mu, sigma)} color="var(--viz-2)" width={2.5} />
      </Plot>
      <svg viewBox="0 0 400 136" role="img" aria-label={tr("Barras firmadas del ELBO, la brecha y la evidencia")} style={{ display: 'block', width: '100%', maxHeight: 180, marginTop: '0.7rem' }}>
        <line x1={sx(0)} x2={sx(0)} y1="8" y2="122" stroke="var(--ink-3)" />
        <text x="112" y="29" textAnchor="end" fontSize="11" fill="var(--ink-2)">ELBO</text>
        <rect x={e.x} y="14" width={e.width} height="20" fill="var(--viz-2)" fillOpacity="0.7" />
        <text x="112" y="64" textAnchor="end" fontSize="11" fill="var(--ink-2)">{""}{tr("Brecha KL")}{""}</text>
        <rect x={gap.x} y="49" width={gap.width} height="20" fill="var(--viz-5)" fillOpacity="0.7" />
        <text x="112" y="99" textAnchor="end" fontSize="11" fill="var(--ink-2)">log p(x)</text>
        <rect x={evidenceBar.x} y="84" width={evidenceBar.width} height="20" fill="var(--viz-1)" fillOpacity="0.7" />
        <text x={sx(0)} y="130" textAnchor="middle" fontSize="10" fill="var(--ink-2)">0</text>
      </svg>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.2rem 0 0' }}>
        {"\n        "}{tr("Modelo: prior normal estándar y observación gaussiana con media z. La barra de la KL empieza en el extremo del ELBO y termina en la evidencia. Todo se calcula en nats; como se trata de densidades continuas, la log-evidencia no tiene que ser negativa en general.")}{"\n      "}</p>
    </Widget>
  );
}
