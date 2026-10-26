import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, LineChart, rng } from '@/widgets/kit';
import { singularValues, randomOrthogonal, matmul, vnorm2, nf, sci, type Mat } from './lib';

/*
  Lipschitz de una pila de capas lineales.
  Pregunta: ¿cuánto puede amplificar una perturbación una red lineal de L capas, y cuánto la amplifica de verdad?
  Red x ↦ W_L ⋯ W_1 x con matrices 16×16 gaussianas (entradas N(0, c²/d)) u ortogonales escaladas por c, con normalización
  espectral opcional (Wᵢ / σ₁(Wᵢ)). Para cada profundidad ℓ se comparan la cota Π‖Wᵢ‖₂, la amplificación en la peor
  dirección (σ₁ del producto, alcanzada en su primer vector singular derecho) y la de 64 direcciones aleatorias (mediana
  y rango). La cota es exacta con matrices ortogonales y muy pesimista con gaussianas.
*/

const D = 16;
const N_DIR = 64;
const C_BOUND = 'var(--viz-8)';
const C_WORST = 'var(--viz-5)';
const C_TYP = 'var(--viz-1)';

type Init = 'gauss' | 'orth';

/** Interactivo de m02-l16: cota del producto de normas espectrales frente a la amplificación real de una red lineal. */
export default function LipschitzPila() {
  const [L, setL] = useState(12);
  const [c, setC] = useState(1);
  const [init, setInit] = useState<Init>('gauss');
  const [sn, setSn] = useState(false);
  const [seed, setSeed] = useState(3);

  const data = useMemo(() => {
    const g = rng(seed);
    const Ws: Mat[] = [];
    const layerNorms: number[] = [];
    for (let l = 0; l < 24; l++) {
      let W: Mat = init === 'gauss' ? Array.from({ length: D }, () => Array.from({ length: D }, () => (g.normal() * c) / Math.sqrt(D))) : randomOrthogonal(D, g.normal).map((r) => r.map((v) => v * c));
      let s1 = singularValues(W).s[0];
      if (sn && s1 > 0) {
        W = W.map((r) => r.map((v) => v / s1));
        s1 = 1;
      }
      Ws.push(W);
      layerNorms.push(s1);
    }
    // direcciones aleatorias unitarias
    let X: number[][] = Array.from({ length: N_DIR }, () => {
      const v = Array.from({ length: D }, () => g.normal());
      const n = vnorm2(v);
      return v.map((x) => x / n);
    });
    let P: Mat = Ws[0];
    let bound = 1;
    const rows: { l: number; bound: number; worst: number; med: number; lo: number; hi: number }[] = [];
    for (let l = 0; l < L; l++) {
      const W = Ws[l];
      if (l > 0) P = matmul(W, P);
      bound *= layerNorms[l];
      X = X.map((x) => W.map((r) => r.reduce((s, a, j) => s + a * x[j], 0)));
      const gains = X.map(vnorm2).sort((a, b) => a - b);
      const worst = singularValues(P).s[0];
      rows.push({ l: l + 1, bound, worst, med: (gains[N_DIR / 2 - 1] + gains[N_DIR / 2]) / 2, lo: gains[0], hi: gains[N_DIR - 1] });
    }
    const meanLayer = layerNorms.slice(0, L).reduce((a, b) => a + b, 0) / L;
    return { rows, meanLayer };
  }, [L, c, init, sn, seed]);

  const last = data.rows[data.rows.length - 1];
  const all = data.rows.flatMap((r) => [r.bound, r.worst, r.lo, r.hi]).filter((v) => v > 0);
  const yLo = 10 ** Math.floor(Math.log10(Math.min(...all)) - 0.1);
  const yHi = 10 ** Math.ceil(Math.log10(Math.max(...all)) + 0.1);
  const gap = last.bound / last.worst;

  const series = [
    { name: 'cota Π‖Wᵢ‖₂', color: C_BOUND, dashed: true, points: data.rows.map((r) => [r.l, r.bound] as [number, number]) },
    { name: 'peor dirección (σ₁ del producto)', color: C_WORST, points: data.rows.map((r) => [r.l, r.worst] as [number, number]) },
    {
      name: 'direcciones aleatorias (mediana y rango)',
      color: C_TYP,
      points: data.rows.map((r) => [r.l, r.med] as [number, number]),
      band: data.rows.map((r) => [r.l, r.lo, r.hi] as [number, number, number]),
    },
  ];

  let msg: string;
  if (init === 'orth')
    msg = 'Con matrices ortogonales todos los valores singulares valen $c$: cada dirección se estira igual y la cota $\\prod\\norm{\\mat{W}_i}_2 = c^\\ell$ es exacta.';
  else if (sn)
    msg = 'Con normalización espectral cada capa tiene $\\norm{\\mat{W}_i}_2 = 1$, así que la red es 1-Lipschitz garantizado. Pero la amplificación real cae con la profundidad: los vectores singulares de capas consecutivas no se alinean.';
  else
    msg = `Con matrices gaussianas $\\norm{\\mat{W}_i}_2 \\approx 1.85c$ (en $d = 16$; tiende a $2c$ al crecer $d$) pero una dirección típica solo se estira $\\approx c$. La cota supera a la peor dirección real en un factor ${sci(gap, 1)} y crece exponencialmente con la profundidad.`;

  return (
    <Widget
      layout="bottom"
      hint="Mueve la profundidad y la escala de inicialización; activa la normalización espectral o cambia a matrices ortogonales."
      onReset={() => {
        setL(12);
        setC(1);
        setInit('gauss');
        setSn(false);
        setSeed(3);
      }}
      controls={
        <>
          <Slider label="Profundidad $L$" value={L} min={1} max={24} step={1} onChange={setL} format={(v) => String(v)} />
          <Slider label="Escala de inicialización $c$" value={c} min={0.5} max={1.5} step={0.01} onChange={setC} format={(v) => v.toFixed(2)} />
          <Segmented label="Matrices" value={init} onChange={setInit} options={[{ value: 'gauss', label: 'Gaussianas' }, { value: 'orth', label: 'Ortogonales' }]} />
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <Toggle label="Normalización espectral" checked={sn} onChange={setSn} />
            <Button onClick={() => setSeed((s) => s + 1)}>Nuevas matrices</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={`cota $\\prod_{i \\le ${L}}\\norm{\\mat{W}_i}_2$`} value={sci(last.bound, 2)} color={C_BOUND} emphasis />
          <Readout label="peor dirección $\sigma_1(\mat{W}_L\cdots\mat{W}_1)$" value={sci(last.worst, 2)} color={C_WORST} emphasis />
          <Readout label="dirección aleatoria típica (mediana)" value={sci(last.med, 2)} color={C_TYP} />
          <Readout label="holgura de la cota (cota / peor)" value={sci(gap, 2)} />
          <Readout label="media de $\norm{\mat{W}_i}_2$ por capa" value={nf(data.meanLayer, 3)} />
          <Callout tone={init === 'gauss' && !sn && gap > 100 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', padding: '0 4px 6px' }}>
          <RichText text={`Amplificación $\\norm{\\mat{W}_\\ell\\cdots\\mat{W}_1\\vb{x}}_2 / \\norm{\\vb{x}}_2$ tras $\\ell$ capas ($d = ${D}$, escala logarítmica)`} />
        </div>
        <LineChart series={series} x={{ label: 'capa ℓ', domain: [1, Math.max(2, L)] }} y={{ label: 'amplificación', domain: [yLo, yHi], log: true }} height={320} />
      </div>
    </Widget>
  );
}
