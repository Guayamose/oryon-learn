import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Select, Button, Readout, Callout, RichText, Player, useStepper } from '@/widgets/kit';
import { PROPS, runHypothesis, fval, r2, useElementWidth, type PropId, type HStep } from './lib';

/*
  Interactivo 2 de m00-l08: cómo encuentra Hypothesis el contraejemplo mínimo.
  Pregunta: ¿por qué el informe de un test de propiedades dice x = [710.] y no el array raro que falló primero?
  Fase 1: se generan arrays (pequeños y sencillos al principio, después con valores extremos) hasta que uno falla.
  Fase 2: reducción: se intenta borrar elementos, poner valores a 0, cambiar el signo, quitar decimales y bajar la
  magnitud por bisección (primero en el exponente, después en los enteros). Un intento se acepta si el test sigue
  fallando. Debajo, la recta real en doble escala logarítmica con las zonas donde falla la propiedad para un array de
  un elemento: la reducción baja hasta su borde.
*/

const C_OK = 'var(--viz-3)';
const C_FAIL = 'var(--viz-8)';
const C_CUR = 'var(--viz-1)';
const mono = 'var(--font-mono)';

/** recta real en doble escala logarítmica: 0 en el centro, ±1.8·10³⁰⁸ en los extremos */
const LMIN = -325;
const LMAX = 308.3;
const toP = (v: number) => (v === 0 ? 0 : Math.sign(v) * Math.max(0, (Math.log10(Math.abs(v)) - LMIN) / (LMAX - LMIN)));
const fromP = (p: number) => (p === 0 ? 0 : Math.sign(p) * 10 ** (LMIN + Math.abs(p) * (LMAX - LMIN)));

function Chip({ x, y, w, h, text, fill, stroke, sw = 1, dim = false }: { x: number; y: number; w: number; h: number; text: string; fill?: string; stroke?: string; sw?: number; dim?: boolean }) {
  const fs = text.length > 8 ? 10 : text.length > 5 ? 11 : 12;
  return (
    <g>
      <rect x={r2(x)} y={r2(y)} width={r2(w)} height={r2(h)} rx={5} fill={fill ? `color-mix(in srgb, ${fill} 20%, var(--viz-surface))` : 'var(--surface-2)'} stroke={stroke ?? 'var(--line-strong)'} strokeWidth={sw} />
      <text x={r2(x + w / 2)} y={r2(y + h / 2 + fs * 0.36)} textAnchor="middle" fontFamily={mono} fontSize={fs} fontWeight={600} fill={dim ? 'var(--ink-3)' : 'var(--ink)'}>
        {text}
      </text>
    </g>
  );
}

export default function HypothesisShrink({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const what = (text: string) => en ? text.replace('borrar ', 'delete ').replace('cambiar el signo', 'change sign').replace('quitar decimales', 'remove decimals') : text;
  const [pid, setPid] = useState<PropId>('softmax');
  const [seed, setSeed] = useState(1);
  const prop = PROPS[pid];
  const res = useMemo(() => runHypothesis(prop, seed), [prop, seed]);
  // paso 0: inicio; pasos 1..N: cada ejemplo o intento; paso N + 1: el informe final
  const total = res.steps.length + 2;
  const stepper = useStepper(total, { interval: 520, startAtEnd: true });
  const s = Math.min(stepper.step, total - 1);
  const [ref, W] = useElementWidth<HTMLDivElement>(640);
  const narrow = W < 480;

  const done = s === total - 1;
  const shown = res.steps.slice(0, Math.min(s, res.steps.length));
  const cur: HStep | undefined = done ? undefined : shown[shown.length - 1];
  const gens = shown.filter((t) => t.phase === 'gen');
  const shr = shown.filter((t) => t.phase === 'shrink');
  const best = shr.length ? (shr[shr.length - 1] as Extract<HStep, { phase: 'shrink' }>).best : res.firstFail && gens.length === res.examples ? res.firstFail : null;

  // ---------------- dibujo ----------------
  const nodes: ReactNode[] = [];
  let y = 0;
  const pad = 2;
  const title = (t: string, sub?: string) => {
    nodes.push(
      <text key={`t${y}`} x={pad} y={y + 13} fontSize={12} fontWeight={650} fill="var(--ink-2)">
        {t}
        {sub && (
          <tspan fill="var(--ink-3)" fontWeight={400} fontSize={11}>
            {`  ${sub}`}
          </tspan>
        )}
      </text>,
    );
    y += 22;
  };

  // 1. ejemplos generados
  title(tr("Ejemplos generados"), `${gens.length} ${en ? "of" : "de"} ${res.examples}`);
  const dot = narrow ? 11 : 13;
  const perRow = Math.max(8, Math.floor((W - 2 * pad) / (dot + 4)));
  res.steps
    .filter((t) => t.phase === 'gen')
    .forEach((t, i) => {
      const cx = pad + dot / 2 + (i % perRow) * (dot + 4);
      const cy = y + dot / 2 + Math.floor(i / perRow) * (dot + 4);
      const visible = i < gens.length;
      const isCur = cur === t;
      nodes.push(<circle key={`g${i}`} cx={r2(cx)} cy={r2(cy)} r={r2(dot / 2 - 1)} fill={visible ? (t.ok ? C_OK : C_FAIL) : 'var(--surface-2)'} stroke={isCur ? 'var(--ink)' : visible ? 'none' : 'var(--line)'} strokeWidth={isCur ? 2 : 1} opacity={visible ? 0.9 : 1} />);
    });
  y += Math.ceil(res.examples / perRow) * (dot + 4) + 10;

  // 2. el ejemplo actual
  const arr = done && res.minimal ? res.minimal : cur ? cur.x : [];
  const label = done && res.minimal
    ? (narrow ? tr("Ninguna simplificación sigue fallando.") : tr("Ninguna simplificación sigue fallando: este es el contraejemplo que se informa."))
    : !cur
      ? tr("Pulsa reproducir para ver la búsqueda desde el principio.")
      : cur.phase === 'gen'
        ? `${en ? "Example" : "Ejemplo"} ${cur.index + 1}: ${cur.ok ? tr("pasa") : tr("falla, empieza la reducción")}`
        : `${en ? "Attempt" : "Intento"} «${what(cur.what)}»: ${cur.accepted ? tr("sigue fallando, se acepta") : tr("ya no falla, se descarta")}`;
  title(done && res.minimal ? tr("Contraejemplo mínimo") : cur?.phase === 'shrink' ? tr("Reducción") : tr("Ejemplo actual"));
  nodes.push(
    <text key="lab" x={pad} y={y + 4} fontSize={11.5} fill={cur && (cur.phase === 'shrink' ? cur.accepted : !cur.ok) ? C_FAIL : 'var(--ink-2)'} fontWeight={550}>
      {label}
    </text>,
  );
  y += 14;
  const cw = Math.max(48, Math.min(82, Math.floor((W - 36) / 5) - 6));
  const ch = 28;
  nodes.push(
    <text key="xeq" x={pad} y={y + ch / 2 + 5} fontFamily={mono} fontSize={13} fill="var(--ink-3)">
      x =
    </text>,
  );
  arr.forEach((v, i) => {
    nodes.push(<Chip key={`c${i}`} x={pad + 30 + i * (cw + 6)} y={y} w={cw} h={ch} text={fval(v)} fill={(done && res.minimal) || (cur && !cur.ok) ? C_FAIL : C_OK} sw={done ? 2 : 1} stroke={done ? C_FAIL : undefined} />);
  });
  const rd = done && res.minimal ? prop.check(res.minimal) : cur;
  if (rd) {
    nodes.push(
      <text key="rd" x={pad + 30} y={y + ch + 16} fontFamily={mono} fontSize={11.5} fill="var(--ink-2)">
        {`${rd.reading}  →  ${rd.ok ? tr("la propiedad se cumple") : tr("la propiedad falla")}`}
      </text>,
    );
  }
  y += ch + 30;

  // 3. mapa de la propiedad sobre la recta real (arrays de un elemento)
  title(tr("Dónde falla para un array de un elemento"), narrow ? '' : tr("recta real en doble escala logarítmica"));
  const axL = pad + 6;
  const axR = W - pad - 6;
  const mid = (axL + axR) / 2;
  const half = (axR - axL) / 2;
  const X = (p: number) => mid + p * half;
  const axY = y + 18;
  // zonas de fallo
  const N = 400;
  let runStart: number | null = null;
  const zones: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const p = -1 + (2 * i) / N;
    const f = prop.fails1(fromP(p)) || (Math.abs(p) < 1e-9 && prop.fails1(0));
    if (f && runStart === null) runStart = p;
    if ((!f || i === N) && runStart !== null) {
      zones.push([runStart, f ? p : p - 2 / N]);
      runStart = null;
    }
  }
  zones.forEach(([a, b], i) => nodes.push(<rect key={`z${i}`} x={r2(X(a) - 1)} y={r2(axY - 10)} width={r2(Math.max(3, X(b) - X(a) + 2))} height={20} fill={C_FAIL} opacity={0.18} />));
  nodes.push(<line key="ax" x1={r2(axL)} x2={r2(axR)} y1={axY} y2={axY} stroke="var(--viz-axis)" strokeWidth={1.25} />);
  const ticks: [number, string][] = narrow
    ? [[-1, '−10³⁰⁸'], [toP(-1), '−1'], [0, '0'], [toP(1), '1'], [1, '10³⁰⁸']]
    : [[-1, '−10³⁰⁸'], [toP(-1e150), '−10¹⁵⁰'], [toP(-1), '−1'], [toP(-1e-150), '−10⁻¹⁵⁰'], [0, '0'], [toP(1e-150), '10⁻¹⁵⁰'], [toP(1), '1'], [toP(1e150), '10¹⁵⁰'], [1, '10³⁰⁸']];
  ticks.forEach(([p, t], i) => {
    nodes.push(<line key={`tk${i}`} x1={r2(X(p))} x2={r2(X(p))} y1={axY - 4} y2={axY + 4} stroke="var(--viz-axis)" />);
    nodes.push(
      <text key={`tl${i}`} x={r2(X(p))} y={axY + 18} textAnchor={p === -1 ? 'start' : p === 1 ? 'end' : 'middle'} fontSize={10.5} fill="var(--viz-text)">
        {t}
      </text>,
    );
  });
  // valores probados en arrays de un elemento
  shown.forEach((t, i) => {
    if (t.x.length !== 1) return;
    const isCur = t === cur;
    const fail = !t.ok;
    nodes.push(<line key={`m${i}`} x1={r2(X(toP(t.x[0])))} x2={r2(X(toP(t.x[0])))} y1={axY - (isCur ? 13 : 8)} y2={axY + (isCur ? 13 : 8)} stroke={isCur ? C_CUR : fail ? C_FAIL : C_OK} strokeWidth={isCur ? 3 : 1.5} opacity={isCur ? 1 : 0.7} />);
  });
  if (best && best.length === 1) {
    const bx = X(toP(best[0]));
    nodes.push(
      <text key="best" x={r2(Math.min(axR - 4, Math.max(axL + 4, bx)))} y={axY - 16} textAnchor={bx > axR - 60 ? 'end' : bx < axL + 60 ? 'start' : 'middle'} fontSize={11} fontWeight={700} fill={C_FAIL} stroke="var(--viz-surface)" strokeWidth={3} paintOrder="stroke">
        {`${en ? "best" : "mejor"}: ${fval(best[0])}`}
      </text>,
    );
  }
  y = axY + 30;

  // 4. registro de la reducción
  const log = shr.slice(-5) as Extract<HStep, { phase: 'shrink' }>[];
  if (log.length) {
    title(tr("Últimos intentos"), `${shr.filter((t) => (t as Extract<HStep, { phase: 'shrink' }>).accepted).length} ${en ? "accepted of" : "aceptados de"} ${shr.length}`);
    log.forEach((t, i) => {
      nodes.push(
        <text key={`lg${i}`} x={pad} y={y + 4 + i * 17} fontFamily={mono} fontSize={11} fill={t === cur ? 'var(--ink)' : 'var(--ink-3)'} fontWeight={t === cur ? 650 : 400}>
          <tspan fill={t.accepted ? C_FAIL : C_OK} fontWeight={700}>{t.accepted ? '✓' : '✗'}</tspan>
          <tspan x={pad + 16}>{what(t.what)}</tspan>
          {!narrow && <tspan x={pad + 290}>{`x = [${t.x.map(fval).join(', ')}]`}</tspan>}
          {!narrow && <tspan x={W - pad} textAnchor="end" fill={t.accepted ? C_FAIL : C_OK}>{t.accepted ? tr("sigue fallando") : tr("ya pasa")}</tspan>}
        </text>,
      );
    });
    y += log.length * 17 + 4;
  }

  const stepLabel = (st: number) => {
    if (st === 0) return tr("inicio");
    if (st > res.steps.length) return tr("informe");
    const t = res.steps[st - 1];
    return t.phase === 'gen' ? `${en ? "generation" : "generación"} ${t.index + 1}` : `${en ? "shrink" : "reducción"} ${st - res.examples}`;
  };

  const shrinkTotal = res.steps.length - res.examples;
  const accepted = res.steps.filter((t) => t.phase === 'shrink' && t.accepted).length;

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Pulsa reproducir para ver la búsqueda entera, o recorre los pasos uno a uno. Cambia la semilla: el primer fallo cambia, el mínimo no.")}
      onReset={() => {
        setPid('softmax');
        setSeed(1);
        stepper.setPlaying(false);
        stepper.setStep(Number.MAX_SAFE_INTEGER);
      }}
      controls={
        <>
          <Select
            label={tr("Función con un bug")}
            value={pid}
            onChange={(v) => {
              setPid(v);
              stepper.setPlaying(false);
              stepper.setStep(Number.MAX_SAFE_INTEGER);
            }}
            options={(Object.keys(PROPS) as PropId[]).map((k) => ({ value: k, label: tr(PROPS[k].label) }))}
          />
          <Button
            onClick={() => {
              setSeed((x) => (x % 9) + 1);
              stepper.setPlaying(false);
              stepper.setStep(Number.MAX_SAFE_INTEGER);
            }}
          >
            {""}{tr("Otra semilla (")}{""}{seed})
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ejemplos hasta el primer fallo")} value={String(res.examples)} />
          <Readout label={tr("Primer fallo")} value={res.firstFail ? `[${(narrow && res.firstFail.length > 3 ? [...res.firstFail.slice(0, 3).map(fval), '…'] : res.firstFail.map(fval)).join(', ')}]` : tr("ninguno")} color={C_FAIL} />
          <Readout label={tr("Intentos de reducción")} value={`${accepted} ${en ? "accepted of" : "aceptados de"} ${shrinkTotal}`} />
          <Readout label={tr("Contraejemplo mínimo")} value={done && res.minimal ? `[${res.minimal.map(fval).join(', ')}]` : '…'} emphasis color={C_FAIL} />
          {done && res.minimal && (
            <Callout tone="warn">
              <RichText text={`${en ? 'What pytest would show:' : 'Lo que verías en pytest:'} \`Falsifying example: x=array([${res.minimal.map(fval).join(', ')}])\`. ${pid === 'softmax' ? (en ? '$e^{710}$ does not fit in float64 (the maximum is $e^{709.78}$): $\\infty/\\infty$ = NaN.' : '$e^{710}$ no cabe en float64 (el máximo es $e^{709.78}$): $\\infty/\\infty$ = NaN.') : (en ? 'For the zero vector, $\\norm{\\vb{x}} = 0$ and $0/0$ = NaN.' : 'Con el vector nulo, $\\norm{\\vb{x}} = 0$ y $0/0$ = NaN.')}`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ font: '500 0.78rem var(--font-mono)', color: 'var(--ink-2)', background: 'var(--surface-2)', borderRadius: 6, padding: '0.4rem 0.6rem', marginBottom: '0.5rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{prop.code}</div>
        <svg width={W} height={r2(y)} role="img" aria-label={tr("Generación de ejemplos y reducción del contraejemplo")} style={{ display: 'block', overflow: 'visible' }}>
          {nodes}
        </svg>
        <div style={{ marginTop: '0.4rem' }}>
          <Player locale={locale} stepper={stepper} label={stepLabel} />
        </div>
      </div>
    </Widget>
  );
}
