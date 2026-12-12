import { useState } from 'react';
import { Widget, Slider, Select, Readout, Callout, RichText } from '@/widgets/kit';
import { useWidth, useNarrow, num, Frame, SvgText, scaleOf, linearTicks, pathOf, panelTitle, sigmoid, logS, log1mS } from './lib';

/*
  Interactivo 4 de m11-l22: la familia beta.
  Pregunta: ¿qué formas puede dibujar la calibración beta y en qué se diferencia de Platt?
  Es la fórmula del calibrador, sin datos: logit μ(s) = a ln s − b ln(1 − s) + c. A la izquierda, en probabilidad;
  a la derecha, en log-odds, donde Platt sobre el log-odds es una recta y la beta es una curva cuya pendiente pasa
  de a (cola izquierda) a b (cola derecha). El lector mueve a, b, c o elige una forma con nombre.
*/

type Preset = 'identidad' | 'platt' | 'asim' | 'nb' | 'libre';
const PRESETS: Record<Exclude<Preset, 'libre'>, { label: string; a: number; b: number; c: number }> = {
  identidad: { label: 'Identidad', a: 1, b: 1, c: 0 },
  platt: { label: 'Platt (a = b)', a: 0.5, b: 0.5, c: 0 },
  asim: { label: 'Asimétrica (figura 1)', a: 1, b: 0.3, c: 0.7 * Math.LN2 },
  nb: { label: 'Naive Bayes del laboratorio', a: 0.424, b: 0.815, c: -0.235 },
};

const C_BETA = 'var(--viz-5)';
const C_TAIL = 'var(--viz-2)';
const C_TAIL2 = 'var(--viz-3)';
const SG = Array.from({ length: 241 }, (_, i) => 0.001 + (0.998 * i) / 240);
const ZG = Array.from({ length: 241 }, (_, i) => -8 + (16 * i) / 240);

export default function BetaFamily({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [preset, setPreset] = useState<Preset>('asim');
  const [a, setA] = useState(PRESETS.asim.a);
  const [b, setB] = useState(PRESETS.asim.b);
  const [c, setC] = useState(PRESETS.asim.c);
  const mapZ = (z: number) => a * logS(z) - b * log1mS(z) + c; // log-odds de salida
  const W = Math.max(260, w);
  const cols = narrow ? 1 : 2;
  const pw = (W - (cols - 1) * 14) / cols;
  const ph = Math.round(Math.min(narrow ? 260 : 280, pw * 0.95));
  const mg = { l: 34, r: 8, t: 10, b: 34 };
  const sx = scaleOf(0, 1, mg.l, pw - mg.r);
  const sy = scaleOf(0, 1, ph - mg.b, mg.t);
  const zx = scaleOf(-8, 8, mg.l, pw - mg.r);
  const zy = scaleOf(-8, 8, ph - mg.b, mg.t);
  const clampZ = (v: number) => Math.max(-8.5, Math.min(8.5, v));

  const set = (p: Preset) => {
    setPreset(p);
    if (p !== 'libre') {
      setA(PRESETS[p].a);
      setB(PRESETS[p].b);
      setC(PRESETS[p].c);
    }
  };
  const isIdentity = Math.abs(a - 1) < 0.01 && Math.abs(b - 1) < 0.01 && Math.abs(c) < 0.01;
  const isSym = Math.abs(a - b) < 0.01;
  const at = sigmoid(mapZ(0));
  const text = english ? (isIdentity ? 'With $a = b = 1$ and $c = 0$, the map is the identity: if the model is already calibrated, beta can leave it intact.' : isSym ? `With $a = b$ the map is Platt on log-odds, a line with slope ${num(a, 2)} in the right-hand view.` : `When $a$ and $b$ differ, the tails have different slopes: ${num(a, 2)} on the left and ${num(b, 2)} on the right. No sigmoid of log-odds draws this curve.`) : isIdentity
    ? 'Con $a = b = 1$ y $c = 0$ el mapa es la identidad: si el modelo ya está calibrado, la beta puede dejarlo intacto.'
    : isSym
      ? `Con $a = b$ el mapa es $\\sigma(a\\,z + c)$: Platt sobre el log-odds, una recta de pendiente ${num(a, 2)} en la vista de la derecha.`
      : `Con $a \\neq b$ las dos colas tienen pendientes distintas: ${num(a, 2)} a la izquierda y ${num(b, 2)} a la derecha. Ninguna sigmoide del log-odds dibuja esta curva.`;

  return (
    <Widget
      onReset={() => set('asim')}
      hint={english ? "Change $a$, $b$ and $c$. In the log-odds view, dashed lines are tail asymptotes: slope $a$ on the left and $b$ on the right." : "Cambia $a$, $b$ y $c$. En la vista de log-odds, las rectas discontinuas son las asíntotas de las colas: pendiente $a$ a la izquierda y $b$ a la derecha."}
      controls={
        <>
          <Select
            label={english ? "Shape" : "Forma"}
            value={preset}
            options={[...(Object.keys(PRESETS) as Exclude<Preset, 'libre'>[]).map((k) => ({ value: k as Preset, label: english ? ({ identidad: 'Identity', platt: 'Platt (a = b)', asim: 'Asymmetric (figure 1)', nb: 'Laboratory Naive Bayes' } as const)[k] : PRESETS[k].label })), { value: 'libre', label: english ? 'Custom' : 'Libre' }]}
            onChange={set}
          />
          <Slider label={english ? "$a$ (left tail)" : "$a$ (cola izquierda)"} value={a} min={0} max={3} step={0.01} color={C_TAIL} onChange={(v) => { setA(v); setPreset('libre'); }} />
          <Slider label={english ? "$b$ (right tail)" : "$b$ (cola derecha)"} value={b} min={0} max={3} step={0.01} color={C_TAIL2} onChange={(v) => { setB(v); setPreset('libre'); }} />
          <Slider label={english ? "$c$ (shift)" : "$c$ (desplazamiento)"} value={c} min={-3} max={3} step={0.01} onChange={(v) => { setC(v); setPreset('libre'); }} />
        </>
      }
      readouts={
        <>
          <Readout label="$\hat g(0.5)$" value={num(at, 3)} />
          <Readout label="$\hat g(0.01)$" value={num(sigmoid(mapZ(Math.log(0.01 / 0.99))), 3)} />
          <Readout label="$\hat g(0.99)$" value={num(sigmoid(mapZ(Math.log(0.99 / 0.01))), 3)} />
          <Callout tone={isIdentity ? 'good' : 'info'}>
            <RichText text={text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '0.4rem 14px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? "Probability: $\\hat g(s)$ versus $s$" : "En probabilidad: $\\hat g(s)$ frente a $s$"} />
          </div>
          <Frame width={pw} height={ph} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, 1, 4)} yTicks={linearTicks(0, 1, 4)} xLabel="s" ariaLabel={english ? "Beta map on the probability scale" : "Mapa beta en escala de probabilidad"}>
            <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 4" />
            <path d={pathOf(SG.map((s) => [sx(s), sy(sigmoid(mapZ(Math.log(s / (1 - s)))))]))} fill="none" stroke={C_BETA} strokeWidth={2.6} />
          </Frame>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? "Log-odds: $\\operatorname{logit}\\hat g$ versus $z = \\operatorname{logit} s$" : "En log-odds: $\\operatorname{logit}\\hat g$ frente a $z = \\operatorname{logit} s$"} />
          </div>
          <Frame width={pw} height={ph} m={mg} sx={zx} sy={zy} xTicks={linearTicks(-8, 8, 4)} yTicks={linearTicks(-8, 8, 4)} xLabel="z" ariaLabel={english ? "Beta map on the log-odds scale" : "Mapa beta en escala de log-odds"}>
            <line x1={zx(-8)} y1={zy(-8)} x2={zx(8)} y2={zy(8)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 4" />
            <path d={pathOf(ZG.map((z) => [zx(z), zy(clampZ(a * z + c))]))} fill="none" stroke={C_TAIL} strokeWidth={1.3} strokeDasharray="5 4" />
            <path d={pathOf(ZG.map((z) => [zx(z), zy(clampZ(b * z + c))]))} fill="none" stroke={C_TAIL2} strokeWidth={1.3} strokeDasharray="2 3" />
            <path d={pathOf(ZG.map((z) => [zx(z), zy(clampZ(mapZ(z)))]))} fill="none" stroke={C_BETA} strokeWidth={2.6} />
            <SvgText x={zx(-7.6)} y={zy(7)} size={10.5} weight={500} color="var(--ink-3)">
              {english ? 'diagonal: identity' : 'diagonal: identidad'}
            </SvgText>
          </Frame>
        </div>
      </div>
      <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', padding: 0, listStyle: 'none' }}>
        {[
          { label: english ? 'beta map $\\hat g$' : 'mapa beta $\\hat g$', color: C_BETA, dash: '' },
          { label: english ? 'left asymptote: slope $a$ (dashes)' : 'asíntota izquierda: pendiente $a$ (guiones)', color: C_TAIL, dash: '5 4' },
          { label: english ? 'right asymptote: slope $b$ (dots)' : 'asíntota derecha: pendiente $b$ (puntos)', color: C_TAIL2, dash: '2 3' },
        ].map((item) => <li key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <svg width="28" height="12" aria-hidden="true"><line x1="0" y1="6" x2="28" y2="6" stroke={item.color} strokeWidth="2" strokeDasharray={item.dash || undefined} /></svg>
          <RichText text={item.label} />
        </li>)}
      </ul>
    </Widget>
  );
}
