import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { r2, num, useWidth } from './lib';

/**
 * Interactivo 4 de m00-l16: qué precisión usa cada operación bajo autocast.
 * Pregunta: ¿qué baja a 16 bits, qué se queda en float32 y por qué float16 necesita GradScaler y bfloat16 no?
 * Un paso de entrenamiento de un bloque pequeño (lineal, ReLU, layer_norm, lineal, cross_entropy) recorrido operación
 * a operación: cada tarjeta muestra el dtype de su salida en fp32, autocast fp16 y autocast bf16, tal como lo devuelve
 * PyTorch. Debajo, la distribución de los gradientes de activaciones en el backward frente al rango representable:
 * en float16 sin escala una parte cae a cero y la mayoría a subnormales; la escala S la desplaza a la zona segura.
 */

type Mode = 'fp32' | 'fp16' | 'bf16';
type DT = 'f32' | 'h';

const C32 = 'var(--viz-1)';
const C16 = 'var(--viz-2)';
const CBF = 'var(--viz-3)';
const C_LOST = 'var(--ink-3)';
const dtColor = (d: DT, m: Mode) => (d === 'f32' || m === 'fp32' ? C32 : m === 'fp16' ? C16 : CBF);
const dtName = (d: DT, m: Mode) => (d === 'f32' || m === 'fp32' ? 'float32' : m === 'fp16' ? 'float16' : 'bfloat16');

interface Node {
  id: string;
  phase: 'fwd' | 'bwd';
  op: string;
  out: DT;
  /** casts que inserta autocast */
  casts?: string;
  /** solo con GradScaler (fp16) */
  scaler?: boolean;
  text: Record<Mode, string>;
}

const NODES: Node[] = [
  {
    id: 'x', phase: 'fwd', op: 'x = lote', out: 'f32',
    text: {
      fp32: 'El lote llega del DataLoader en float32. Todo el paso va a ser float32 (con TF32 activado, las multiplicaciones usarían Tensor Cores con 10 bits de mantisa).',
      fp16: 'El lote llega en float32. Autocast **no convierte tensores al entrar**: decide el dtype operación a operación.',
      bf16: 'El lote llega en float32. Autocast decide el dtype operación a operación, igual que en float16.',
    },
  },
  {
    id: 'lin1', phase: 'fwd', op: 'h = linear(x, W₁)', out: 'h', casts: 'x, W₁ → 16 bits',
    text: {
      fp32: 'Producto de matrices en float32: unos 6 TFLOP/s en la RTX 4060 del laboratorio.',
      fp16: '`linear` está en la lista de operaciones que **bajan a float16**: autocast convierte `x` y `W₁` (la copia de `W₁` se cachea mientras dure el bloque `autocast`) y el producto va por Tensor Cores. Salida: float16.',
      bf16: '`linear` baja a bfloat16: las mismas copias y los mismos Tensor Cores. Salida: bfloat16.',
    },
  },
  {
    id: 'relu', phase: 'fwd', op: 'r = relu(h)', out: 'h',
    text: {
      fp32: 'Operación elemento a elemento en float32.',
      fp16: '`relu` no está en ninguna lista: se ejecuta en el dtype de su entrada, float16. Lo mismo pasa con `gelu`, `tanh`, `dropout`, `mean` o `max`.',
      bf16: '`relu` no está en ninguna lista: se ejecuta en bfloat16, el dtype de su entrada.',
    },
  },
  {
    id: 'ln', phase: 'fwd', op: 'n = layer_norm(r)', out: 'f32',
    text: {
      fp32: 'Normalización en float32.',
      fp16: '`layer_norm` está en la lista de **float32**: media y varianza necesitan rango y precisión. Autocast sube la entrada a float32 y la salida es float32. También van a float32 `softmax`, `log_softmax`, `exp`, `log`, `pow`, `sum`, `norm` y las pérdidas.',
      bf16: '`layer_norm` sube a float32 también con bfloat16: la lista de float32 es la misma.',
    },
  },
  {
    id: 'lin2', phase: 'fwd', op: 'z = linear(n, W₂)', out: 'h', casts: 'n, W₂ → 16 bits',
    text: {
      fp32: 'Los logits, en float32.',
      fp16: 'Otra vez `linear`: `n` baja de float32 a float16 y los logits salen en float16. Los casts son baratos frente al producto, pero cada uno escribe un tensor nuevo.',
      bf16: 'Logits en bfloat16.',
    },
  },
  {
    id: 'ce', phase: 'fwd', op: 'L = cross_entropy(z, y)', out: 'f32',
    text: {
      fp32: 'Pérdida en float32.',
      fp16: '`cross_entropy` está en la lista de float32: los logits suben a float32 antes del log-softmax. La pérdida es float32.',
      bf16: 'Pérdida en float32, como con float16.',
    },
  },
  {
    id: 'scale', phase: 'bwd', op: 'scaler.scale(L)', out: 'f32', scaler: true,
    text: {
      fp32: 'Sin precisión mixta no hace falta escalar: `GradScaler(enabled=False)` devuelve la pérdida tal cual.',
      fp16: 'Se multiplica la pérdida por $S$ (al principio $2^{16}$). Por la regla de la cadena, **todos** los gradientes del backward salen multiplicados por $S$: el histograma se desplaza $\\log_2 S$ posiciones a la derecha.',
      bf16: 'No hace falta: bfloat16 tiene los 8 bits de exponente de float32, así que su rango llega hasta $2^{-133}$ por abajo. Se puede usar `GradScaler`, pero no aporta nada.',
    },
  },
  {
    id: 'gz', phase: 'bwd', op: '∂L/∂z, ∂L/∂h', out: 'h',
    text: {
      fp32: 'Gradientes de activaciones en float32: el rango llega hasta $2^{-149}$ y nada se pierde.',
      fp16: 'El gradiente respecto a un tensor float16 es float16. Aquí está el peligro: lo que quede por debajo de $2^{-25}$ se redondea a **cero** y lo que quede por debajo de $2^{-14}$ es subnormal y pierde bits. Mira el histograma.',
      bf16: 'Gradientes de activaciones en bfloat16: solo 7 bits de mantisa, pero el rango de float32. No hay subdesbordamiento en la práctica.',
    },
  },
  {
    id: 'wg', phase: 'bwd', op: 'W.grad', out: 'f32',
    text: {
      fp32: 'Gradientes de los parámetros en float32.',
      fp16: 'Los parámetros son float32, así que sus gradientes también: el backward del cast float32 → float16 vuelve a convertir a float32. Gradientes y estado de Adam ocupan lo mismo que sin autocast.',
      bf16: 'Gradientes de los parámetros en float32, igual que con float16.',
    },
  },
  {
    id: 'step', phase: 'bwd', op: 'scaler.step(opt)', out: 'f32', scaler: true,
    text: {
      fp32: 'Un `opt.step()` normal sobre los pesos float32.',
      fp16: 'Primero `unscale_`: divide los gradientes por $S$ en float32 y busca inf o NaN. Si los hay, **se salta el paso**; si no, `opt.step()` actualiza los pesos float32 (las «copias maestras»).',
      bf16: '`opt.step()` directo sobre los pesos float32.',
    },
  },
  {
    id: 'upd', phase: 'bwd', op: 'scaler.update()', out: 'f32', scaler: true,
    text: {
      fp32: 'No aplica.',
      fp16: 'Ajusta $S$: si hubo inf o NaN lo multiplica por 0.5; tras 2000 pasos seguidos sin ellos, por 2. Así $S$ se mantiene cerca del mayor valor que no desborda.',
      bf16: 'No aplica.',
    },
  },
];

const EN_TEXT: Record<string, Record<Mode, string>> = {
  x: {
    fp32: 'The batch arrives from the DataLoader in float32. The whole step uses float32 (with TF32 enabled, matrix products would use Tensor Cores with a 10-bit mantissa).',
    fp16: 'The batch arrives in float32. Autocast **does not convert tensors on entry**: it chooses the dtype for each operation.',
    bf16: 'The batch arrives in float32. Autocast chooses the dtype operation by operation, as with float16.',
  },
  lin1: {
    fp32: 'Matrix multiplication in float32: about 6 TFLOP/s on the lab RTX 4060.',
    fp16: '`linear` is on the list of operations that **downcast to float16**: autocast converts `x` and `W₁` (the `W₁` copy is cached for the duration of the `autocast` block) and the product uses Tensor Cores. Output: float16.',
    bf16: '`linear` downcasts to bfloat16: the same copies and Tensor Cores. Output: bfloat16.',
  },
  relu: {
    fp32: 'Elementwise operation in float32.',
    fp16: '`relu` is on neither list: it runs in its input dtype, float16. The same applies to `gelu`, `tanh`, `dropout`, `mean` and `max`.',
    bf16: '`relu` is on neither list: it runs in bfloat16, its input dtype.',
  },
  ln: {
    fp32: 'Normalization in float32.',
    fp16: '`layer_norm` is on the **float32** list: mean and variance need range and precision. Autocast upcasts its input to float32 and outputs float32. `softmax`, `log_softmax`, `exp`, `log`, `pow`, `sum`, `norm` and losses also use float32.',
    bf16: '`layer_norm` also upcasts to float32 with bfloat16: the float32 list is the same.',
  },
  lin2: {
    fp32: 'Logits in float32.',
    fp16: 'Again `linear`: `n` is downcast from float32 to float16 and logits are float16. Casts are cheap relative to the product, but each writes a new tensor.',
    bf16: 'Logits in bfloat16.',
  },
  ce: {
    fp32: 'Loss in float32.',
    fp16: '`cross_entropy` is on the float32 list: logits are upcast to float32 before log-softmax. The loss is float32.',
    bf16: 'Loss in float32, as with float16.',
  },
  scale: {
    fp32: 'Without mixed precision scaling is unnecessary: `GradScaler(enabled=False)` returns the loss unchanged.',
    fp16: 'The loss is multiplied by $S$ (initially $2^{16}$). By the chain rule **all** backward gradients are multiplied by $S$: the histogram shifts $\\log_2 S$ positions right.',
    bf16: 'Unnecessary: bfloat16 has the 8 exponent bits of float32, so its range extends down to $2^{-133}$. `GradScaler` can be used, but adds no benefit.',
  },
  gz: {
    fp32: 'Activation gradients in float32: range extends to $2^{-149}$ and nothing is lost.',
    fp16: 'The gradient with respect to a float16 tensor is float16. This is the danger: values below $2^{-25}$ round to **zero** and values below $2^{-14}$ are subnormal and lose bits. See the histogram.',
    bf16: 'Activation gradients in bfloat16: only 7 mantissa bits, but float32 range. In practice there is no underflow.',
  },
  wg: {
    fp32: 'Parameter gradients in float32.',
    fp16: 'Parameters are float32, so their gradients are too: backward through the float32 → float16 cast converts back to float32. Gradients and Adam state occupy the same memory as without autocast.',
    bf16: 'Parameter gradients in float32, as with float16.',
  },
  step: {
    fp32: 'A normal `opt.step()` on float32 weights.',
    fp16: 'First `unscale_`: divide gradients by $S$ in float32 and check for inf or NaN. If present, **skip the step**; otherwise `opt.step()` updates float32 weights (the “master copies”).',
    bf16: 'Direct `opt.step()` on float32 weights.',
  },
  upd: {
    fp32: 'Not applicable.',
    fp16: 'Adjust $S$: multiply by 0.5 after inf or NaN, and by 2 after 2000 consecutive steps without them. This keeps $S$ near the largest value that does not overflow.',
    bf16: 'Not applicable.',
  },
};

/* ---------- distribución sintética de gradientes de activaciones (la misma que en la celda de la lección) ---------- */
const MIX = [
  { w: 0.7, mu: -21, sd: 3.5 },
  { w: 0.3, mu: -13, sd: 3 },
];
function erf(x: number) {
  // Abramowitz y Stegun 7.1.26 (error < 1.5e-7)
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
const cdf = (x: number) => MIX.reduce((acc, c) => acc + c.w * 0.5 * (1 + erf((x - c.mu) / (c.sd * Math.SQRT2))), 0);

/** límites en log2 del formato de 16 bits en el que se guardan los gradientes */
const FP16 = { zero: -25, sub: -14, over: Math.log2(65520) };
const XLO = -44;
const XHI = 20;

export default function AmpDtypeFlow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('fp16');
  const [scalerOn, setScalerOn] = useState(false);
  const [logS, setLogS] = useState(16);
  const stepper = useStepper(NODES.length, { interval: 1600 });
  const [ref, W] = useWidth<HTMLDivElement>(640);

  const node = NODES[stepper.step];
  const shift = mode === 'fp16' && scalerOn ? logS : 0;
  const frac = useMemo(() => {
    if (mode !== 'fp16') return { zero: 0, sub: 0, over: 0 };
    const z = cdf(FP16.zero - shift);
    const sb = cdf(FP16.sub - shift) - z;
    const ov = 1 - cdf(FP16.over - shift);
    return { zero: z, sub: sb, over: ov };
  }, [mode, shift]);

  // histograma en log2 |g·S|
  const bins = useMemo(() => {
    const out: { x0: number; x1: number; p: number }[] = [];
    for (let x = XLO; x < XHI; x += 1) out.push({ x0: x, x1: x + 1, p: cdf(x + 1 - shift) - cdf(x - shift) });
    return out;
  }, [shift]);
  const pMax = 0.13;

  const PL = 38;
  const PR = 10;
  const iw = Math.max(200, W - PL - PR);
  const HT = 24;
  const HH = 150;
  const X = (v: number) => r2(PL + ((v - XLO) / (XHI - XLO)) * iw);
  const Y = (p: number) => r2(HT + HH - (Math.min(p, pMax) / pMax) * HH);
  const zoneColor = (x0: number, x1: number) => {
    if (mode !== 'fp16') return mode === 'bf16' ? CBF : C32;
    const mid = (x0 + x1) / 2;
    if (mid < FP16.zero) return C_LOST;
    if (mid < FP16.sub) return 'var(--viz-4)';
    if (mid >= FP16.over) return C_LOST;
    return C16;
  };
  const histActive = node.id === 'gz' || node.id === 'scale';

  const status = (() => {
    if (mode !== 'fp16')
      return { tone: 'good' as const, text: mode === 'bf16' ? (en ? 'bfloat16: float32 range (from $2^{-133}$ to $2^{128}$) easily covers the entire axis. Scaling is unnecessary.' : 'bfloat16: el rango de float32 (de $2^{-133}$ a $2^{128}$) cubre de sobra todo el eje. No hace falta escalar.') : (en ? 'float32: nothing is lost to range.' : 'float32: nada se pierde por rango.') };
    if (frac.over > 1e-4 && en) return { tone: 'warn' as const, text: `With $S = 2^{${shift}}$, ${num(frac.over * 100, 2)}% of gradients overflow to inf: \`scaler.step\` skips the step and \`update\` halves $S$.` };
    if (frac.over > 1e-4) return { tone: 'warn' as const, text: `Con $S = 2^{${shift}}$ el ${num(frac.over * 100, 2)} % de los gradientes desborda a inf: \`scaler.step\` se salta el paso y \`update\` reduce $S$ a la mitad.` };
    if (frac.zero > 0.005 && en) return { tone: 'warn' as const, text: `${num(frac.zero * 100, 1)}% of gradients become **zero** and ${num(frac.sub * 100, 1)}% remain subnormal. Enable GradScaler.` };
    if (frac.zero > 0.005) return { tone: 'warn' as const, text: `El ${num(frac.zero * 100, 1)} % de los gradientes se vuelve **cero** y el ${num(frac.sub * 100, 1)} % queda en subnormales. Activa GradScaler.` };
    if (frac.sub > 0.02 && en) return { tone: 'info' as const, text: `Almost nothing vanishes, but ${num(frac.sub * 100, 1)}% remains subnormal with fewer precision bits. Increase the scale.` };
    if (frac.sub > 0.02) return { tone: 'info' as const, text: `Casi nada se anula, pero el ${num(frac.sub * 100, 1)} % sigue en subnormales, con menos bits de precisión. Sube la escala.` };
    if (en) return { tone: 'good' as const, text: `With $S = 2^{${shift}}$ almost everything falls in the normal float16 range and nothing overflows.` };
    return { tone: 'good' as const, text: `Con $S = 2^{${shift}}$ casi todo cae en el rango normal de float16 y nada desborda.` };
  })();

  const card = (n: Node, i: number) => {
    const active = i === stepper.step;
    const done = i < stepper.step;
    const disabled = n.scaler && mode !== 'fp16';
    const col = dtColor(n.out, mode);
    return (
      <button
        key={n.id}
        type="button"
        onClick={() => {
          stepper.setPlaying(false);
          stepper.setStep(i);
        }}
        style={{
          minWidth: 0,
          textAlign: 'left',
          padding: '0.4rem 0.5rem',
          borderRadius: 7,
          border: `1.5px solid ${active ? 'var(--accent)' : 'var(--line-strong)'}`,
          background: active ? 'var(--accent-softer)' : 'var(--surface)',
          opacity: disabled ? 0.45 : done || active ? 1 : 0.62,
          cursor: 'pointer',
          font: 'inherit',
          color: 'var(--ink)',
        }}
        aria-pressed={active}
      >
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', lineHeight: 1.3, overflowWrap: 'anywhere' }}>{en && n.id === 'x' ? 'x = batch' : n.op}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-block', padding: '0 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: disabled ? 'var(--surface-3)' : col, color: disabled ? 'var(--ink-3)' : 'var(--ink-inverse)' }}>
            {disabled ? (en ? 'not used' : 'no se usa') : dtName(n.out, mode)}
          </span>
          {n.casts && mode !== 'fp32' && <span style={{ fontSize: '0.66rem', color: 'var(--ink-3)' }}>{`cast: ${n.casts}`}</span>}
        </div>
      </button>
    );
  };

  const fwd = NODES.map((n, i) => [n, i] as const).filter(([n]) => n.phase === 'fwd');
  const bwd = NODES.map((n, i) => [n, i] as const).filter(([n]) => n.phase === 'bwd');
  const rowStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 7.6rem), 1fr))', gap: '0.35rem' } as const;
  const rowLabel = (t: string) => <div style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.35rem 0 0.2rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{t}</div>;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setMode('fp16');
        setScalerOn(false);
        setLogS(16);
        stepper.reset();
      }}
      hint={en ? 'Step through using the player or select a card. In float16, enable GradScaler and adjust the scale.' : 'Recorre el paso con el reproductor o pulsa una tarjeta. En float16, activa GradScaler y mueve la escala.'}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
          <Segmented
            label={en ? 'Precision' : 'Precisión'}
            value={mode}
            options={[
              { value: 'fp32', label: 'fp32' },
              { value: 'fp16', label: 'autocast fp16' },
              { value: 'bf16', label: 'autocast bf16' },
            ]}
            onChange={setMode}
          />
          </div>
          <Player locale={locale} stepper={stepper} label={(k) => en ? `operation ${k + 1} of ${NODES.length}` : `operación ${k + 1} de ${NODES.length}`} />
          <Toggle label="GradScaler" checked={scalerOn} onChange={setScalerOn} color={C16} />
          <Slider label={en ? 'Scale $\\log_2 S$' : 'Escala $\\log_2 S$'} value={logS} min={0} max={24} step={1} onChange={setLogS} format={(v) => `${v}  (S = ${String(2 ** v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')})`} color={C16} disabled={!scalerOn || mode !== 'fp16'} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Current operation output' : 'Salida de la operación actual'} value={node.scaler && mode !== 'fp16' ? (en ? '(not used)' : '(no se usa)') : dtName(node.out, mode)} color={dtColor(node.out, mode)} emphasis />
          <Readout label={en ? 'Gradients becoming zero' : 'Gradientes que se vuelven cero'} value={`${num(frac.zero * 100, 1)} %`} color={C_LOST} />
          <Readout label={en ? 'Subnormal gradients' : 'Gradientes subnormales'} value={`${num(frac.sub * 100, 1)} %`} />
          <Readout label={en ? 'Gradients overflowing to inf' : 'Gradientes que desbordan a inf'} value={`${num(frac.over * 100, 2)} %`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        {rowLabel(en ? 'Forward (inside autocast)' : 'Forward (dentro de autocast)')}
        <div style={rowStyle}>{fwd.map(([n, i]) => card(n, i))}</div>
        {rowLabel(en ? 'Backward and optimizer step (outside autocast)' : 'Backward y paso del optimizador (fuera de autocast)')}
        <div style={rowStyle}>{bwd.map(([n, i]) => card(n, i))}</div>
        <div style={{ marginTop: '0.5rem', padding: '0.5rem 0.65rem', borderRadius: 7, background: 'var(--surface-2)', fontSize: '0.84rem', lineHeight: 1.5, minHeight: '4.6rem' }}>
          <RichText text={en ? EN_TEXT[node.id][mode] : node.text[mode]} />
        </div>
        <div style={{ marginTop: '0.6rem', opacity: histActive || mode === 'fp16' ? 1 : 0.85 }}>
          <svg width={W} height={HT + HH + 40} viewBox={`0 0 ${W} ${HT + HH + 40}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Histogram of log2 absolute activation gradients against the float16 range' : 'Histograma de log2 del valor absoluto de los gradientes de activaciones frente al rango de float16'}>
            <text x={PL} y={13} fontSize={12} fontWeight={600} fill="var(--ink-2)">
              {`${W < 480 ? (en ? 'Activation gradients' : 'Gradientes de activaciones') : (en ? 'Activation gradients in backward' : 'Gradientes de activaciones en el backward')}: ${mode === 'fp16' && scalerOn ? `log₂|g·S|, S = 2^${logS}` : 'log₂|g|'}`}
            </text>
            {mode === 'fp16' && (
              <g>
                <rect x={X(XLO)} y={HT} width={r2(X(FP16.zero) - X(XLO))} height={HH} fill={C_LOST} fillOpacity={0.1} />
                <rect x={X(FP16.zero)} y={HT} width={r2(X(FP16.sub) - X(FP16.zero))} height={HH} fill="var(--viz-4)" fillOpacity={0.08} />
                <rect x={X(FP16.over)} y={HT} width={r2(X(XHI) - X(FP16.over))} height={HH} fill={C_LOST} fillOpacity={0.1} />
                {[
                  { x: FP16.zero, t: en ? '2⁻²⁵: to zero' : '2⁻²⁵: a cero', a: 'end' as const },
                  { x: FP16.sub, t: '2⁻¹⁴', a: 'start' as const },
                  { x: FP16.over, t: '65504', a: 'end' as const },
                ].map((m) => (
                  <g key={m.t}>
                    <line x1={X(m.x)} x2={X(m.x)} y1={HT} y2={HT + HH} stroke={m.x === FP16.sub ? 'var(--viz-4)' : 'var(--ink-2)'} strokeWidth={1.5} strokeDasharray="4 3" />
                    <text x={X(m.x) + (m.a === 'end' ? -4 : 4)} y={HT + 12} textAnchor={m.a} fontSize={10.5} fontWeight={600} fill="var(--ink-2)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                      {m.t}
                    </text>
                  </g>
                ))}
                {W > 420 && (
                  <text x={r2((X(FP16.zero) + X(FP16.sub)) / 2)} y={HT + 28} textAnchor="middle" fontSize={10} fill="var(--ink-3)">
                    {en ? 'subnormals' : 'subnormales'}
                  </text>
                )}
              </g>
            )}
            {bins.map((b) => (
              <rect key={b.x0} x={X(b.x0) + 0.5} y={Y(b.p)} width={r2(Math.max(0.5, X(b.x1) - X(b.x0) - 1))} height={r2(HT + HH - Y(b.p))} fill={zoneColor(b.x0, b.x1)} fillOpacity={0.85} />
            ))}
            <line x1={PL} x2={PL + iw} y1={HT + HH} y2={HT + HH} stroke="var(--viz-axis)" />
            {[-40, -30, -20, -10, 0, 10, 20].map((t) => (
              <g key={t}>
                <line x1={X(t)} x2={X(t)} y1={HT + HH} y2={HT + HH + 4} stroke="var(--viz-axis)" />
                <text x={X(t)} y={HT + HH + 16} textAnchor={t === 20 ? 'end' : 'middle'} fontSize={10.5} fill="var(--viz-text)" fontFamily="var(--font-mono)">
                  {t === 0 ? '0' : t > 0 ? `${t}` : `−${-t}`}
                </text>
              </g>
            ))}
            <text x={PL + iw} y={HT + HH + 32} textAnchor="end" fontSize={10.5} fill="var(--ink-2)">
              {en ? 'log₂ of absolute value' : 'log₂ del valor absoluto'}
            </text>
          </svg>
          <Legend
            items={
              mode === 'fp16'
                ? [
                    { label: en ? 'normal in float16' : 'normal en float16', color: C16, kind: 'area' },
                    { label: en ? 'subnormal (loses bits)' : 'subnormal (pierde bits)', color: 'var(--viz-4)', kind: 'area' },
                    { label: en ? 'lost: zero or inf' : 'se pierde: cero o inf', color: C_LOST, kind: 'area' },
                  ]
                : [{ label: mode === 'bf16' ? (en ? 'representable in bfloat16' : 'representable en bfloat16') : (en ? 'representable in float32' : 'representable en float32'), color: mode === 'bf16' ? CBF : C32, kind: 'area' }]
            }
          />
        </div>
      </div>
    </Widget>
  );
}
