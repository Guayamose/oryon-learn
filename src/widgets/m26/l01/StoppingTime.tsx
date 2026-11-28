import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Callout, Curve, Legend, Plot, PointMark, Readout, Segmented, Slider, Widget, type Vec2 } from '@/widgets/kit';

type Rule = 'nivel' | 'subidas' | 'ultimo';

// Dos continuaciones posibles de un paseo con incrementos de tamaño uno.
// Comparten exactamente la información hasta n = 7; después una supera el máximo y la otra no.
const A = [0, 1, 0, 1, 2, 3, 4, 5, 4, 3, 4, 3];
const B = [0, 1, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3];
const HORIZON = A.length - 1;

function stop(path: number[], rule: Rule): number {
  if (rule === 'nivel') {
    const n = path.findIndex((value) => value >= 5);
    return n < 0 ? Infinity : n;
  }
  if (rule === 'subidas') {
    for (let n = 2; n < path.length; n++) {
      if (path[n] > path[n - 1] && path[n - 1] > path[n - 2]) return n;
    }
    return Infinity;
  }
  const maximum = Math.max(...path);
  return path.lastIndexOf(maximum);
}

const points = (path: number[], from: number, to: number): Vec2[] =>
  path.slice(from, to + 1).map((value, i) => [from + i, value]);

/** Dos futuros compatibles muestran qué decisiones pueden tomarse con la información disponible. */
export default function StoppingTime({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [rule, setRule] = useState<Rule>('ultimo');
  const [time, setTime] = useState(7);
  const a = stop(A, rule) <= time;
  const b = stop(B, rule) <= time;
  const sameHistory = A.slice(0, time + 1).every((value, n) => value === B[n]);
  const answer = (event: boolean) => event ? tr("Sí") : 'No';

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Cambia la regla y mueve el instante observado. En n = 7 compara las dos continuaciones posibles.")}
      onReset={() => { setRule('ultimo'); setTime(7); }}
      controls={
        <>
          <Segmented
            label={tr("Regla")}
            value={rule}
            onChange={setRule}
            options={[
              { value: 'nivel', label: tr("Primer paso por 5") },
              { value: 'subidas', label: tr("Dos subidas seguidas") },
              { value: 'ultimo', label: tr("Último máximo") },
            ]}
          />
          <Slider label={tr("Información disponible hasta n")} value={time} min={0} max={HORIZON} step={1} onChange={setTime} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("¿La regla se ha cumplido en A?")} value={answer(a)} />
          <Readout label={tr("¿La regla se ha cumplido en B?")} value={answer(b)} />
          <Callout tone={sameHistory && a !== b ? 'warn' : 'info'}>
            {sameHistory && a !== b
              ? tr("Mismo pasado, respuestas distintas: no se puede decidir con la información disponible. La regla del último máximo mira al futuro.")
              : sameHistory
                ? tr("Las historias observadas coinciden. Las dos respuestas también coinciden en este instante; un único ejemplo así no demuestra que una regla sea tiempo de parada.")
                : tr("Los pasados ya son distintos, así que respuestas diferentes no prueban que se haya usado información futura.")}
          </Callout>
        </>
      }
    >
      <Plot x={[-0.3, HORIZON + 0.3]} y={[-0.6, 6.8]} equal={false} height={260} xLabel="n" yLabel="Sₙ" xStep={1} yStep={1} ariaLabel={tr("Dos paseos y sus posibles continuaciones después del instante observado")}>
        <Curve points={points(A, time, HORIZON)} color="var(--viz-1)" width={2} dashed />
        <Curve points={points(B, time, HORIZON)} color="var(--viz-8)" width={2} dashed />
        {time > 0 && <Curve points={points(A, 0, time)} color="var(--viz-1)" width={3} />}
        {time > 7 && <Curve points={points(B, 7, time)} color="var(--viz-8)" width={3} />}
        <PointMark at={[time, A[time]]} color="var(--viz-1)" r={4} />
        {!sameHistory && <PointMark at={[time, B[time]]} color="var(--viz-8)" r={4} />}
      </Plot>
      <Legend items={[
        { label: tr("Historia A"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("Historia B"), color: 'var(--viz-8)', kind: 'line' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0 0' }}>
        {"\n        "}{tr("La parte continua es lo observado y la discontinua muestra continuaciones posibles, no información disponible. El último máximo se define aquí en el horizonte fijo n =")}{" "}{HORIZON}{""}{tr("; en caso de empate se toma el último instante.")}{"\n      "}</p>
    </Widget>
  );
}
