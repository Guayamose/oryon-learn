import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Segmented, ControlGroup, Readout, Callout, Button, Player, useStepper, RichText, Tex } from '@/widgets/kit';
import { intSeq, useElementWidth, r2 } from './lib';

/*
  Interactivo 3 de m02-l22: el broadcasting se convierte en suma.
  Un sesgo se suma por broadcasting a un tensor (B, T, D). En el forward cada elemento del sesgo se copia en muchas
  posiciones; en el backward la animación recorre las copias y acumula sus gradientes sobre el sesgo, que es la adjunta
  de copiar: sumar sobre los ejes estirados.
*/

type Mode = 'D' | 'T1' | 'B11';

const MODES: Record<Mode, { label: string; shape: (B: number, T: number, D: number) => number[]; code: string; axes: string }> = {
  D: { label: '(D,)', shape: (_B, _T, D) => [D], code: 'G.sum(axis=(0, 1))', axes: 'los ejes $B$ y $T$, que el broadcasting añadió' },
  T1: { label: '(T, 1)', shape: (_B, T) => [T, 1], code: 'G.sum(axis=0).sum(axis=-1, keepdims=True)', axes: 'el eje $B$ (añadido) y el eje $D$ (estirado desde 1, se conserva con keepdims)' },
  B11: { label: '(B, 1, 1)', shape: (B) => [B, 1, 1], code: 'G.sum(axis=(1, 2), keepdims=True)', axes: 'los ejes $T$ y $D$ (estirados desde 1, se conservan con keepdims)' },
};

const BIAS_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

/** Qué elemento del sesgo recibe la celda (b, t, d) y a qué copia pertenece. */
function roles(mode: Mode, B: number, T: number, D: number) {
  return (b: number, t: number, d: number) => {
    if (mode === 'D') return { k: d, copy: b * T + t, nb: D, ncopies: B * T };
    if (mode === 'T1') return { k: t, copy: b * D + d, nb: T, ncopies: B * D };
    return { k: b, copy: t * D + d, nb: B, ncopies: T * D };
  };
}

interface CellView {
  fill: string;
  stroke: string;
  strokeWidth: number;
  text: string;
  /** si está definido, la celda muestra b con este subíndice */
  sub?: number;
  textColor: string;
  opacity: number;
}

/** B paneles de T×D celdas, uno por valor del primer eje. */
function Tensor3({ B, T, D, cell, view, title, english }: { B: number; T: number; D: number; cell: number; view: (b: number, t: number, d: number) => CellView; title: ReactNode; english: boolean }) {
  const gap = 14;
  const top = 16;
  const W = B * D * cell + (B - 1) * gap + 2;
  const H = top + T * cell + 2;
  const fs = cell >= 40 ? 14 : cell >= 30 ? 12.5 : cell >= 24 ? 11 : 9.5;
  const nodes: ReactNode[] = [];
  for (let b = 0; b < B; b++) {
    const x0 = 1 + b * (D * cell + gap);
    nodes.push(
      <text key={`h${b}`} x={r2(x0 + (D * cell) / 2)} y={11} textAnchor="middle" fontSize={10} fill="var(--ink-3)" fontFamily="var(--font-mono)">
        {`${english ? 'example' : 'ejemplo'} ${b + 1}`}
      </text>,
    );
    for (let t = 0; t < T; t++)
      for (let d = 0; d < D; d++) {
        const v = view(b, t, d);
        const x = r2(x0 + d * cell);
        const y = r2(top + t * cell);
        nodes.push(
          <g key={`${b}-${t}-${d}`} opacity={v.opacity} style={{ transition: 'opacity var(--dur-2) var(--ease-out)' }}>
            <rect x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={3} fill={v.fill} stroke={v.stroke} strokeWidth={v.strokeWidth} />
            {v.sub !== undefined ? (
              <text x={r2(x + cell / 2 - fs * 0.15)} y={r2(y + cell / 2 + fs * 0.3)} textAnchor="middle" fontSize={fs + 1} fontStyle="italic" fontWeight={700} fill={v.textColor}>
                b
                <tspan fontSize={fs * 0.72} fontStyle="normal" fontWeight={500} dy={fs * 0.3}>
                  {v.sub}
                </tspan>
              </text>
            ) : (
              <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + fs * 0.36)} textAnchor="middle" fontSize={fs} fontFamily="var(--font-mono)" fill={v.textColor}>
                {v.text}
              </text>
            )}
          </g>,
        );
      }
  }
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 2 }}>{title}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ maxWidth: '100%', height: 'auto', display: 'block' }} role="img" aria-label={english ? 'Tensor of shape (B, T, D)' : 'Tensor de forma (B, T, D)'}>
        {nodes}
      </svg>
    </div>
  );
}

export default function BroadcastBackward({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const axesEn: Record<Mode, string> = { D: 'axes $B$ and $T$, added by broadcasting', T1: 'axis $B$ (added) and axis $D$ (stretched from 1, retained with keepdims)', B11: 'axes $T$ and $D$ (stretched from 1, retained with keepdims)' };
  const [mode, setMode] = useState<Mode>('D');
  const [B, setB] = useState(2);
  const [T, setT] = useState(3);
  const [D, setD] = useState(4);
  const [seed, setSeed] = useState(7);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(520);

  const role = roles(mode, B, T, D);
  const { nb, ncopies } = role(0, 0, 0);
  const G = useMemo(() => intSeq(seed * 7919 + B * 100 + T * 10 + D, B * T * D, -3, 3), [seed, B, T, D]);
  const g = (b: number, t: number, d: number) => G[(b * T + t) * D + d];

  const stepper = useStepper(ncopies + 1, { interval: 900, startAtEnd: true });
  const s = Math.min(stepper.step, ncopies);
  const phaseForward = s === 0;
  const done = s === ncopies;

  // acumulado de ∇b tras las copias 0..s−1
  const acc = Array(nb).fill(0) as number[];
  for (let b = 0; b < B; b++)
    for (let t = 0; t < T; t++)
      for (let d = 0; d < D; d++) {
        const r = role(b, t, d);
        if (r.copy < s) acc[r.k] += g(b, t, d);
      }

  const cell = Math.max(20, Math.min(46, Math.floor((width - 8 - (B - 1) * 14) / (B * D))));
  const tint = (k: number, pct: number) => `color-mix(in srgb, ${BIAS_COLORS[k % 4]} ${pct}%, var(--surface))`;

  const view = (b: number, t: number, d: number): CellView => {
    const r = role(b, t, d);
    if (phaseForward)
      return { fill: tint(r.k, 26), stroke: BIAS_COLORS[r.k % 4], strokeWidth: 1, text: '', sub: r.k + 1, textColor: 'var(--ink)', opacity: 1 };
    const current = !done && r.copy === s - 1;
    const consumed = !done && r.copy < s - 1;
    const v = g(b, t, d);
    return {
      fill: tint(r.k, current ? 45 : 18),
      stroke: current ? 'var(--ink)' : BIAS_COLORS[r.k % 4],
      strokeWidth: current ? 2.2 : 0.9,
      text: v < 0 ? `−${-v}` : String(v),
      textColor: 'var(--ink)',
      opacity: consumed ? 0.38 : 1,
    };
  };

  const biasShape = MODES[mode].shape(B, T, D);
  const shapeTxt = biasShape.length === 1 ? `(${biasShape[0]},)` : `(${biasShape.join(', ')})`;
  const restart = () => {
    stepper.setPlaying(false);
    stepper.setStep(0);
  };

  const biasRow = (values: (k: number) => ReactNode, label: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 2 }}>
        <RichText text={label} />
      </div>
      <div style={{ display: 'flex', flexDirection: mode === 'T1' ? 'column' : 'row', gap: 4, alignItems: 'flex-start' }}>
        {Array.from({ length: nb }, (_, k) => (
          <div key={k} style={{ width: 44, height: 30, borderRadius: 4, border: `1.5px solid ${BIAS_COLORS[k % 4]}`, background: tint(k, 22), display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-mono)', fontSize: 12.5, fontWeight: 650, color: 'var(--ink)' }}>
            {values(k)}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <Widget
      layout="bottom"
      hint={english ? 'Press play: forward first distributes bias copies; then each copy returns its part of the gradient.' : 'Pulsa reproducir: primero el forward reparte copias del sesgo; después cada copia devuelve su trozo de gradiente.'}
      onReset={() => {
        setMode('D');
        setB(2);
        setT(3);
        setD(4);
        setSeed(7);
        restart();
      }}
      controls={
        <>
          <ControlGroup title={english ? 'Bias shape' : 'Forma del sesgo'}>
            <Segmented value={mode} onChange={(m) => { setMode(m); restart(); }} options={(Object.keys(MODES) as Mode[]).map((m) => ({ value: m, label: MODES[m].label }))} />
            <Button onClick={() => { setSeed(seed + 1); restart(); }}>{english ? 'Another gradient' : 'Otro gradiente'}</Button>
          </ControlGroup>
          <ControlGroup title={english ? String.raw`Shape of $\mat{X}$: $(B, T, D)$` : String.raw`Forma de $\mat{X}$: $(B, T, D)$`}>
            <Slider label="$B$" value={B} min={1} max={3} step={1} onChange={(v) => { setB(v); restart(); }} />
            <Slider label="$T$" value={T} min={1} max={4} step={1} onChange={(v) => { setT(v); restart(); }} />
            <Slider label="$D$" value={D} min={1} max={4} step={1} onChange={(v) => { setD(v); restart(); }} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Copies of each bias entry' : 'Copias de cada elemento del sesgo'} value={String(ncopies)} />
          <Readout label={english ? String.raw`Shape of $\vb{b}$ and $\grad_{\vb{b}} L$` : String.raw`Forma de $\vb{b}$ y de $\grad_{\vb{b}} L$`} value={shapeTxt} emphasis />
          <Readout label={english ? 'In NumPy' : 'En NumPy'} value={`grad_b = ${MODES[mode].code}`} />
          {done ? (
            <Callout tone="good">
              <RichText text={english ? `Done: summed over ${axesEn[mode]}. Without that sum, the “gradient” would have the shape $(${B}, ${T}, ${D})$ of $\\mat{X}$.` : `Hecho: se ha sumado sobre ${MODES[mode].axes}. Sin esa suma, el «gradiente» tendría la forma $(${B}, ${T}, ${D})$ de $\\mat{X}$.`} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={english ? 'Copying in forward becomes summing in backward: the adjoint of copying is summation.' : 'Copiar en el forward es sumar en el backward: la adjunta de la copia es la suma.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ padding: '0 0.25rem', minWidth: 0 }}>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', minHeight: '2.6em', marginBottom: '0.5rem' }}>
          {phaseForward ? (
            <RichText text={english ? `**Forward.** $\\mat{Y} = \\mat{X} + \\vb{b}$ with $\\vb{b}$ of shape ${shapeTxt}: each cell of $\\mat{Y}$ receives its same-colored bias entry. Each entry is used ${ncopies} ${ncopies === 1 ? 'time' : 'times'}.` : `**Forward.** $\\mat{Y} = \\mat{X} + \\vb{b}$ con $\\vb{b}$ de forma ${shapeTxt}: cada celda de $\\mat{Y}$ recibe el elemento del sesgo de su color. Cada elemento se usa ${ncopies} ${ncopies === 1 ? 'vez' : 'veces'}.`} />
          ) : (
            <RichText text={english ? (done ? `**Backward complete.** Each bias entry received the sum of ${ncopies} gradients from same-colored cells. Press play to see each copy.` : `**Backward, copy ${s} of ${ncopies}.** Highlighted cells form one complete bias copy; their $\\grad_{\\mat{Y}} L$ gradients are summed into each same-colored entry.`) : (done ? `**Backward completo.** Cada elemento del sesgo ha recibido la suma de los ${ncopies} gradientes de las celdas de su color. Pulsa reproducir para verlo copia a copia.` : `**Backward, copia ${s} de ${ncopies}.** Las celdas remarcadas son una copia completa del sesgo; sus gradientes $\\grad_{\\mat{Y}} L$ se suman, cada uno en el elemento de su color.`)} />
          )}
        </div>
        <Tensor3 B={B} T={T} D={D} cell={cell} view={view} english={english} title={phaseForward ? <RichText text={english ? String.raw`$\mat{Y} = \mat{X} + \vb{b}$: which bias entry each cell receives` : String.raw`$\mat{Y} = \mat{X} + \vb{b}$: qué elemento del sesgo recibe cada celda`} /> : <RichText text={english ? (done ? '$\\grad_{\\mat{Y}} L$: color identifies each gradient’s bias entry' : '$\\grad_{\\mat{Y}} L$ (already summed copies fade)') : (done ? '$\\grad_{\\mat{Y}} L$: el color indica a qué elemento del sesgo vuelve cada gradiente' : '$\\grad_{\\mat{Y}} L$ (las copias ya sumadas se atenúan)')} />} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem 2rem', marginTop: '0.75rem', alignItems: 'flex-start' }}>
          {biasRow((k) => <Tex>{`b_{${k + 1}}`}</Tex>, `$\\vb{b}$, ${english ? 'shape' : 'forma'} ${shapeTxt}`)}
          {biasRow((k) => (phaseForward ? '·' : acc[k] < 0 ? `−${-acc[k]}` : String(acc[k])), `$\\grad_{\\vb{b}} L$ ${english ? `accumulated${done ? '' : ' (in progress)'}` : `acumulado${done ? '' : ' (en curso)'}`}`)}
          <div style={{ minWidth: 0, alignSelf: 'center', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
            <Tex>{mode === 'D' ? String.raw`(\grad_{\vb{b}} L)_d = \textstyle\sum_{\beta,t} G_{\beta td}` : mode === 'T1' ? String.raw`(\grad_{\vb{b}} L)_t = \textstyle\sum_{\beta,d} G_{\beta td}` : String.raw`(\grad_{\vb{b}} L)_\beta = \textstyle\sum_{t,d} G_{\beta td}`}</Tex>
          </div>
        </div>
        <div style={{ marginTop: '0.75rem' }}>
          <Player stepper={stepper} label={(k) => (k === 0 ? 'forward' : `${english ? 'copy' : 'copia'} ${Math.min(k, ncopies)}/${ncopies}`)} />
        </div>
      </div>
    </Widget>
  );
}
