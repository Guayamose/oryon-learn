import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Player, Legend, useStepper, useWidth, r2, rng } from '@/widgets/kit';
import { type Pair, lexLess } from './lib';
import type { Locale } from '@/lib/i18n';

/*
  Terminación por orden lexicográfico.
  Pregunta: ¿por qué termina un bucle en el que y puede crecer tanto como se quiera?
  El bucle es: mientras (x, y) ≠ (0, 0): si y > 0, y −= 1; si no, x −= 1 e y ← cualquier natural.
  El plano N × N se dibuja con x en vertical (filas) e y en horizontal: el orden lexicográfico se lee fila a fila,
  de abajo arriba y de izquierda a derecha. La región sombreada son los pares menores que el actual; el siguiente
  estado cae siempre dentro, aunque salte muy a la derecha. Debajo, x + y sube en cada reinicio: una medida numérica
  ingenua no demuestra la terminación, el par sí.
*/

type Policy = 'manual' | 'random' | 'grow';

const C_PT = 'var(--viz-1)';
const C_DOWN = 'var(--viz-3)';
const C_JUMP = 'var(--viz-2)';
const C_UP = 'var(--viz-8)';

const X0 = 3;
const Y0 = 2;
/** estado inicial que ya enseña algo: una fila recorrida y un primer reinicio a y = 12 */
const INIT: Pair[] = [[3, 2], [3, 1], [3, 0], [2, 12], [2, 11]];

function simulate(x0: number, y0: number, policy: Policy, seed: number, ymax: number): Pair[] {
  const g = rng(seed);
  const out: Pair[] = [[x0, y0]];
  let [x, y] = [x0, y0];
  while ((x > 0 || y > 0) && out.length < 4000) {
    if (y > 0) y -= 1;
    else {
      x -= 1;
      y = policy === 'grow' ? out.length : g.int(0, ymax);
    }
    out.push([x, y]);
  }
  return out;
}

/** Interactivo 4 de m01-l06: un bucle que termina porque el par (x, y) desciende en el orden lexicográfico. */
export default function LexTermination({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [x0, setX0] = useState(X0);
  const [y0, setY0] = useState(Y0);
  const [policy, setPolicy] = useState<Policy>('manual');
  const [seed, setSeed] = useState(3);
  const [choice, setChoice] = useState(12);
  const [manual, setManual] = useState<Pair[]>(INIT);
  const [ref, w] = useWidth<HTMLDivElement>(520, 280);

  const auto = useMemo(() => simulate(x0, y0, policy, seed, 12), [x0, y0, policy, seed]);
  const stepper = useStepper(auto.length, { interval: 260 });
  const traj = policy === 'manual' ? manual : auto.slice(0, Math.min(stepper.step, auto.length - 1) + 1);
  const t = traj.length - 1;
  const cur = traj[t];
  const done = cur[0] === 0 && cur[1] === 0;
  const atReset = !done && cur[1] === 0;

  // subidas de x + y (los reinicios que suben la suma) y comprobación de que el par baja siempre
  const sums = traj.map(([x, y]) => x + y);
  let ups = 0;
  let allDown = true;
  for (let s = 1; s < traj.length; s++) {
    if (sums[s] > sums[s - 1]) ups++;
    if (!lexLess(traj[s], traj[s - 1])) allDown = false;
  }

  /* ------------------------------ geometría ------------------------------ */
  const yView = Math.max(10, ...(policy === 'manual' ? [...manual.map((p) => p[1]), choice] : auto.map((p) => p[1])));
  const left = 34;
  const right = 14;
  const top = 12;
  const rows = x0 + 1;
  const rowH = rows <= 4 ? 44 : rows <= 5 ? 38 : 32;
  const gridH = rows * rowH;
  const H = top + gridH + 26;
  const cw = (w - left - right) / (yView + 1);
  const X = (y: number) => r2(left + cw * (y + 0.5));
  const Y = (x: number) => r2(top + gridH - rowH * (x + 0.5));
  const dotR = Math.max(2, Math.min(4.5, cw * 0.28));
  const tickEvery = yView <= 12 ? 1 : yView <= 30 ? 5 : 10;

  // gráfica de x + y frente al tiempo
  const chartH = 92;
  const cl = 34;
  const cr = 10;
  const tMax = Math.max(10, policy === 'manual' ? t : auto.length - 1);
  const sMax = Math.max(4, ...(policy === 'manual' ? sums : auto.map(([x, y]) => x + y)));
  const TX = (s: number) => r2(cl + ((w - cl - cr) * s) / tMax);
  const TY = (v: number) => r2(8 + (chartH - 26) * (1 - v / sMax));

  /* ------------------------------ acciones ------------------------------ */
  const restart = (nx = x0, ny = y0) => {
    setManual([[nx, ny]]);
    stepper.reset();
  };
  const stepManual = () => {
    if (done) return;
    const [x, y] = cur;
    setManual([...manual, y > 0 ? [x, y - 1] : [x - 1, choice]]);
  };
  const runRow = () => {
    if (done) return;
    const [x, y] = cur;
    const add: Pair[] = [];
    for (let k = y - 1; k >= 0; k--) add.push([x, k]);
    setManual([...manual, ...add]);
  };

  const statusEs = done
    ? `Terminado en ${t} pasos, con ${ups} subidas de $x + y$ por el camino. El par ha bajado en el orden lexicográfico en todos y cada uno de los pasos.`
    : atReset
      ? `$y = 0$: toca bajar $x$ a $${cur[0] - 1}$ y elegir el nuevo $y$${policy === 'manual' ? ' con el deslizador' : ''}. Por grande que sea, $(${cur[0] - 1}, y)$ está en una fila inferior: cae en la región sombreada.`
      : `Quedan ${cur[1]} pasos en esta fila y, como mucho, ${cur[0]} reinicios. Cada reinicio puede alargar el bucle tanto como quieras, pero no puede evitar que acabe.`;
  const status = !en ? statusEs : done
    ? `Finished in ${t} steps, with ${ups} increases of $x + y$ along the way. The pair decreased in lexicographic order at every single step.`
    : atReset
      ? `$y = 0$: decrease $x$ to $${cur[0] - 1}$ and choose the new $y$${policy === 'manual' ? ' with the slider' : ''}. However large it is, $(${cur[0] - 1}, y)$ lies in a lower row: it falls in the shaded region.`
      : `${cur[1]} steps remain in this row and at most ${cur[0]} resets. Each reset can extend the loop as much as you like, but cannot prevent it from ending.`;

  // región sombreada: los pares lexicográficamente menores que el actual (filas inferiores enteras y la izquierda de la fila actual)
  const shade = (
    <g>
      {cur[0] > 0 && <rect x={left} y={r2(top + gridH - rowH * cur[0])} width={r2(w - left - right)} height={r2(rowH * cur[0])} fill={C_DOWN} fillOpacity={0.12} />}
      {cur[1] > 0 && <rect x={left} y={r2(top + gridH - rowH * (cur[0] + 1))} width={r2(cw * cur[1])} height={rowH} fill={C_DOWN} fillOpacity={0.12} />}
    </g>
  );

  const segs = traj.slice(1).map((p, s) => {
    const q = traj[s];
    const jump = p[0] < q[0];
    if (!jump) return <line key={`s${s}`} x1={X(q[1])} y1={Y(q[0])} x2={X(p[1])} y2={Y(p[0])} stroke={C_PT} strokeWidth={2} strokeOpacity={0.55} />;
    // salto recto, acortado para que la punta no tape el punto de llegada
    const dx = X(p[1]) - X(q[1]);
    const dy = Y(p[0]) - Y(q[0]);
    const L = Math.hypot(dx, dy) || 1;
    const ex = X(p[1]) - (dx / L) * (dotR + 4);
    const ey = Y(p[0]) - (dy / L) * (dotR + 4);
    return (
      <path
        key={`s${s}`}
        d={`M${X(q[1])},${Y(q[0])} L${r2(ex)},${r2(ey)}`}
        fill="none"
        stroke={C_JUMP}
        strokeWidth={2}
        strokeDasharray="5 4"
        markerEnd="url(#lx-jump)"
      />
    );
  });

  return (
    <Widget
      locale={locale}
      hint={en ? (policy === 'manual' ? 'You are the adversary: choose the new $y$ as large as you like and try to prevent the loop from ending.' : 'Play the loop or change the seed.') : policy === 'manual' ? 'Eres el adversario: elige el nuevo $y$ tan grande como quieras e intenta que el bucle no acabe.' : 'Reproduce el bucle o cambia la semilla.'}
      onReset={() => {
        setX0(X0);
        setY0(Y0);
        setPolicy('manual');
        setSeed(3);
        setChoice(12);
        setManual(INIT);
        stepper.reset();
      }}
      controls={
        <>
          <Segmented
            label={en ? 'Who chooses the new $y$?' : '¿Quién elige el nuevo $y$?'}
            value={policy}
            onChange={(p) => {
              setPolicy(p);
              restart();
            }}
            options={[
              { value: 'manual', label: en ? 'You' : 'Tú' },
              { value: 'random', label: en ? 'Random' : 'Azar' },
              { value: 'grow', label: 'y ← t' },
            ]}
          />
          <Slider label={en ? 'Initial $x$' : '$x$ inicial'} value={x0} min={1} max={5} step={1} onChange={(v) => { setX0(v); restart(v, y0); }} />
          <Slider label={en ? 'Initial $y$' : '$y$ inicial'} value={y0} min={0} max={10} step={1} onChange={(v) => { setY0(v); restart(x0, v); }} />
          {policy === 'manual' ? (
            <>
              <Slider label={en ? 'New $y$ at the next reset' : 'Nuevo $y$ en el próximo reinicio'} value={choice} min={0} max={60} step={1} onChange={setChoice} color={C_JUMP} />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                <Button onClick={stepManual} disabled={done} variant="primary">
                  {atReset ? (en ? 'Reset: decrease x' : 'Reiniciar: bajar x') : (en ? 'Step: y − 1' : 'Paso: y − 1')}
                </Button>
                <Button onClick={runRow} disabled={done || atReset}>
                  {en ? 'Traverse the row' : 'Recorrer la fila'}
                </Button>
              </div>
            </>
          ) : (
            policy === 'random' && (
              <Button onClick={() => { setSeed((s) => s + 1); stepper.reset(); }}>{en ? 'Another seed' : 'Otra semilla'}</Button>
            )
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Step $t$' : 'Paso $t$'} value={`${t}`} />
          <Readout label={en ? 'State $(x, y)$' : 'Estado $(x, y)$'} value={`(${cur[0]}, ${cur[1]})`} color={C_PT} emphasis />
          <Readout label="$x + y$" value={`${cur[0] + cur[1]}`} />
          <Readout label={en ? 'Increases in $x + y$' : 'Veces que $x + y$ ha subido'} value={`${ups}`} color={ups ? C_UP : undefined} />
          <Readout label={en ? 'Does the pair decrease at every step?' : '¿El par baja en cada paso?'} value={allDown ? (en ? 'yes, always' : 'sí, siempre') : 'no'} />
          <Callout tone={done ? 'good' : 'info'}>
            <RichText text={status} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', background: 'var(--surface-sunken)', borderRadius: 'var(--r-sm)', padding: '0.4rem 0.6rem', marginBottom: '0.4rem', overflowX: 'auto', whiteSpace: 'pre' }}>
          {'while (x, y) != (0, 0):\n    if y > 0: y -= 1\n    else:     x -= 1; y = elegir()'}
        </div>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={en ? 'Trajectory of the pair (x, y) in N × N' : 'Trayectoria del par (x, y) en N × N'} style={{ display: 'block' }}>
          <defs>
            <marker id="lx-jump" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
              <path d="M0,0 L10,5 L0,10 z" fill={C_JUMP} />
            </marker>
          </defs>
          {shade}
          {Array.from({ length: rows }, (_, x) => (
            <g key={`row${x}`}>
              <line x1={left} x2={r2(w - right)} y1={r2(top + gridH - rowH * x)} y2={r2(top + gridH - rowH * x)} stroke="var(--line)" />
              <text x={left - 8} y={Y(x)} textAnchor="end" dominantBaseline="central" fontSize={12} fill="var(--ink-2)">
                {`x=${x}`}
              </text>
              {Array.from({ length: yView + 1 }, (_, y) => (
                <circle key={y} cx={X(y)} cy={Y(x)} r={Math.max(1, dotR * 0.45)} fill="var(--ink-3)" opacity={0.45} />
              ))}
            </g>
          ))}
          <line x1={left} x2={r2(w - right)} y1={top} y2={top} stroke="var(--line)" />
          {Array.from({ length: Math.floor(yView / tickEvery) + 1 }, (_, i) => i * tickEvery).map((y) => (
            <text key={`t${y}`} x={X(y)} y={r2(top + gridH + 15)} textAnchor="middle" fontSize={10.5} fill="var(--ink-3)">
              {y}
            </text>
          ))}
          <text x={left - 8} y={r2(top + gridH + 15)} textAnchor="end" fontSize={10.5} fill="var(--ink-3)" fontStyle="italic">
            y →
          </text>
          {segs}
          {traj.map((p, s) => (s < t && p[1] === 0 && p[0] > 0 ? <circle key={`z${s}`} cx={X(p[1])} cy={Y(p[0])} r={dotR} fill={C_PT} opacity={0.5} /> : null))}
          <circle cx={X(cur[1])} cy={Y(cur[0])} r={dotR + 3.5} fill={C_PT} stroke="var(--surface)" strokeWidth={2} />
          {policy === 'manual' && atReset && (
            <circle cx={X(choice)} cy={Y(cur[0] - 1)} r={dotR + 3} fill="none" stroke={C_JUMP} strokeWidth={2} strokeDasharray="3 2" />
          )}
        </svg>
        {policy !== 'manual' && (
          <div style={{ marginTop: '0.3rem' }}>
            <Player locale={locale} stepper={stepper} label={(s) => `t = ${Math.min(s, auto.length - 1)} ${en ? 'of' : 'de'} ${auto.length - 1}`} />
          </div>
        )}
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem', fontWeight: 600 }}>
          <RichText text={en ? '$x + y$ through the loop: it increases on resets' : '$x + y$ a lo largo del bucle: sube en los reinicios'} />
        </div>
        <svg width={w} height={chartH} viewBox={`0 0 ${w} ${chartH}`} role="img" aria-label={en ? 'Evolution of x + y' : 'Evolución de x + y'} style={{ display: 'block' }}>
          <line x1={cl} x2={r2(w - cr)} y1={TY(0)} y2={TY(0)} stroke="var(--line)" />
          <text x={cl - 6} y={TY(0)} textAnchor="end" dominantBaseline="central" fontSize={10} fill="var(--ink-3)">0</text>
          <text x={cl - 6} y={TY(sMax)} textAnchor="end" dominantBaseline="central" fontSize={10} fill="var(--ink-3)">{sMax}</text>
          <text x={r2(w - cr)} y={chartH - 4} textAnchor="end" fontSize={10} fill="var(--ink-3)" fontStyle="italic">t →</text>
          {sums.slice(1).map((v, s) => (
            <line key={`c${s}`} x1={TX(s)} y1={TY(sums[s])} x2={TX(s + 1)} y2={TY(v)} stroke={v > sums[s] ? C_UP : C_PT} strokeWidth={v > sums[s] ? 2.4 : 1.6} />
          ))}
          <circle cx={TX(t)} cy={TY(sums[t])} r={3.5} fill={C_PT} />
        </svg>
        <div style={{ padding: '0.35rem 0.25rem 0' }}>
          <Legend
            items={[
              { label: en ? 'pairs smaller than the current one' : 'pares menores que el actual', color: C_DOWN, kind: 'area' },
              { label: en ? 'reset: $x$ decreases, $y$ jumps' : 'reinicio: baja $x$, $y$ salta', color: C_JUMP, kind: 'dash' },
              { label: en ? '$x + y$ increases' : '$x + y$ sube', color: C_UP, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
