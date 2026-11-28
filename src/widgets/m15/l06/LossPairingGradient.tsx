import { useState } from 'react';
import {
  Widget, Plot, FunctionGraph, PointMark, Segment, Slider, Segmented,
  Readout, Legend, RichText, num, pct, useNarrow,
} from '@/widgets/kit';

type Label = 'positive' | 'negative';
const BCE = 'var(--viz-1)';
const MSE = 'var(--viz-2)';

// Ambas ramas evitan exp de un argumento positivo grande.
const sigmoid = (z: number) => z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
const bce = (z: number, y: number) => Math.max(z, 0) - z * y + Math.log1p(Math.exp(-Math.abs(z)));
const squared = (z: number, y: number) => 0.5 * (sigmoid(z) - y) ** 2;
const bceGradient = (z: number, y: number) => sigmoid(z) - y;
const squaredGradient = (z: number, y: number) => {
  const p = sigmoid(z);
  return (p - y) * p * (1 - p);
};

/** Compara pérdidas y gradientes por ejemplo para la misma probabilidad sigmoide. */
export default function LossPairingGradient({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [label, setLabel] = useState<Label>('positive');
  const [z, setZ] = useState(-5);
  const narrow = useNarrow();
  const y = label === 'positive' ? 1 : 0;
  const p = sigmoid(z);
  const bceLoss = bce(z, y);
  const mseLoss = squared(z, y);
  const bceGrad = bceGradient(z, y);
  const mseGrad = squaredGradient(z, y);
  const ratio = p * (1 - p);
  const gradientRange: [number, number] = y ? [-1.05, 0.05] : [-0.05, 1.05];

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Move the logit toward the side predicting the wrong class; then change the label and repeat.' : 'Mueve el logit hacia el lado que predice la clase equivocada; después cambia la etiqueta y repite.'}
      onReset={() => { setLabel('positive'); setZ(-5); }}
      controls={<>
        <Segmented label={en ? 'Label' : 'Etiqueta'} value={label} onChange={setLabel} options={[{ value: 'positive', label: '$y=1$' }, { value: 'negative', label: '$y=0$' }]} />
        <Slider label="Logit $z$" value={z} min={-8} max={8} step={0.1} onChange={setZ} format={(v) => num(v, 1)} />
      </>}
      readouts={<>
        <Readout label={en ? String.raw`Probability $p=\sigma(z)$` : String.raw`Probabilidad $p=\sigma(z)$`} value={pct(p, 2)} />
        <Readout label={en ? 'BCE loss' : 'Pérdida BCE'} value={num(bceLoss, 5)} />
        <Readout label={en ? '½ MSE loss' : 'Pérdida ½ MSE'} value={num(mseLoss, 5)} />
        <Readout label={en ? 'BCE gradient with respect to $z$' : 'Gradiente BCE respecto a $z$'} value={num(bceGrad, 5)} />
        <Readout label={en ? '½ MSE gradient with respect to $z$' : 'Gradiente ½ MSE respecto a $z$'} value={num(mseGrad, 5)} />
        <Readout label={en ? 'Magnitude ratio' : 'Cociente de magnitudes'} value={pct(ratio, 2)} emphasis />
      </>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', fontWeight: 600, padding: '0.3rem' }}>{en ? 'Loss per example' : 'Pérdida por ejemplo'}</div>
          <Plot x={[-8, 8]} y={[-0.2, 8.5]} equal={false} height={narrow ? 230 : 280} grid="major" xLabel="logit z" ariaLabel={en ? 'BCE and half squared error losses by logit' : 'Pérdidas BCE y medio error cuadrático según el logit'}>
            <Segment from={[z, -0.2]} to={[z, 8.5]} color="var(--ink-3)" width={1} dashed />
            <FunctionGraph f={(x) => bce(x, y)} color={BCE} width={2.5} />
            <FunctionGraph f={(x) => squared(x, y)} color={MSE} width={2.5} />
            <PointMark at={[z, bceLoss]} color={BCE} r={5} />
            <PointMark at={[z, mseLoss]} color={MSE} r={5} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', fontWeight: 600, padding: '0.3rem' }}><RichText text={en ? 'Derivative with respect to logit $z$' : 'Derivada respecto al logit $z$'} /></div>
          <Plot x={[-8, 8]} y={gradientRange} equal={false} height={narrow ? 230 : 280} grid="major" xLabel="logit z" ariaLabel={en ? 'BCE and half squared error gradients with respect to logit' : 'Gradientes de BCE y medio error cuadrático respecto al logit'}>
            <Segment from={[z, gradientRange[0]]} to={[z, gradientRange[1]]} color="var(--ink-3)" width={1} dashed />
            <FunctionGraph f={(x) => bceGradient(x, y)} color={BCE} width={2.5} />
            <FunctionGraph f={(x) => squaredGradient(x, y)} color={MSE} width={2.5} />
            <PointMark at={[z, bceGrad]} color={BCE} r={5} />
            <PointMark at={[z, mseGrad]} color={MSE} r={5} />
          </Plot>
        </div>
      </div>
      <Legend items={[
        { label: en ? 'BCE with logits' : 'BCE con logits', color: BCE, kind: 'line' },
        { label: en ? '½ MSE on sigmoid' : '½ MSE sobre sigmoide', color: MSE, kind: 'line' },
      ]} />
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.5rem' }}>
        <RichText text={en ? String.raw`For this example $p=\sigma(z)$, BCE has derivative $p-y$; the loss $\tfrac12(p-y)^2$ adds the factor $p(1-p)$. The displayed ratio is $|\partial_z L_{\rm MSE}|/|\partial_z L_{\rm BCE}|=p(1-p)$ for finite logits. The plots use different vertical scales. BCE is computed as $\max(z,0)-zy+\log(1+e^{-|z|})$, without evaluating $\log(0)$.` : String.raw`Para este ejemplo $p=\sigma(z)$, la BCE tiene derivada $p-y$; la pérdida $\tfrac12(p-y)^2$ añade el factor $p(1-p)$. El cociente mostrado es $|\partial_z L_{\rm MSE}|/|\partial_z L_{\rm BCE}|=p(1-p)$ para logit finito. Las dos gráficas usan escalas verticales diferentes. La BCE se calcula como $\max(z,0)-zy+\log(1+e^{-|z|})$, sin evaluar $\log(0)$.`} />
      </div>
    </Widget>
  );
}
