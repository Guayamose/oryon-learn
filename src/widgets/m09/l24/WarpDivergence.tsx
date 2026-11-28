import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, Player, useStepper, useWidth, r2, pct, rng } from '@/widgets/kit';
import { divergenceCost } from './lib';

/*
  Interactivo 4 de m09-l24: divergencia en un warp.
  Pregunta: ¿qué cuesta un if-else cuando los hilos de un warp no están de acuerdo?
  Un bloque de 8 warps (256 hilos, índice i) ejecuta: una instrucción común, if (cond) { a instrucciones } else { b instrucciones },
  y otra instrucción común. El warp emite cada rama que tome algún carril, una tras otra, con los demás carriles
  enmascarados (modelo SIMT del texto). El lector elige la condición, el warp que se dibuja y la longitud de las ramas.
  Estado inicial: if (i < 80), que parte en dos el warp 2 (16 carriles por rama); los demás warps no divergen.
*/

type Cond = 'lt' | 'odd' | 'data' | 'warp';
const NW = 8;

export default function WarpDivergence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [cond, setCond] = useState<Cond>('lt');
  const [K, setK] = useState(80);
  const [p, setP] = useState(0.5);
  const [warp, setWarp] = useState(2);
  const [a, setA] = useState(6);
  const [b, setB] = useState(3);
  const [ref, w] = useWidth<HTMLDivElement>(600, 280);

  // carriles que toman la rama if, para los 256 hilos del bloque
  const takes = useMemo(() => {
    const r = rng(7);
    const u = Array.from({ length: NW * 32 }, () => r.uniform());
    return Array.from({ length: NW * 32 }, (_, i) => {
      if (cond === 'lt') return i < K;
      if (cond === 'odd') return i % 2 === 1;
      if (cond === 'data') return u[i] < p;
      return Math.floor(i / 32) % 2 === 0;
    });
  }, [cond, K, p]);

  const perWarp = Array.from({ length: NW }, (_, k) => divergenceCost(takes.slice(32 * k, 32 * k + 32), a, b, 2));
  const cur = perWarp[warp];
  const lanes = takes.slice(32 * warp, 32 * warp + 32);
  const divergent = perWarp.filter((c) => c.nA > 0 && c.nB > 0).length;
  const totalIssued = perWarp.reduce((s, c) => s + c.issued, 0);
  const blockEff = perWarp.reduce((s, c) => s + c.useful, 0) / (32 * totalIssued);

  // filas que emite el warp dibujado
  type Row = { kind: 'common' | 'A' | 'B'; label: string };
  const rowsDef: Row[] = [{ kind: 'common', label: 'x = datos[i]' }];
  if (cur.nA > 0) for (let k = 0; k < a; k++) rowsDef.push({ kind: 'A', label: k === 0 ? (english ? 'if branch' : 'rama if') : '' });
  if (cur.nB > 0) for (let k = 0; k < b; k++) rowsDef.push({ kind: 'B', label: k === 0 ? (english ? 'else branch' : 'rama else') : '' });
  rowsDef.push({ kind: 'common', label: 'datos[i] = y' });

  const stepper = useStepper(rowsDef.length, { interval: 420, startAtEnd: true });
  const shown = Math.min(stepper.step + 1, rowsDef.length);

  const labelW = 74;
  const cellW = r2((w - labelW - 4) / 32);
  const rowH = 17;
  const top = 20;
  const svgH = top + rowsDef.length * rowH + 8;

  const reset = () => {
    setCond('lt');
    setK(80);
    setP(0.5);
    setWarp(2);
    setA(6);
    setB(3);
    stepper.setPlaying(false);
  };

  const condText = cond === 'lt' ? `if (i < ${K})` : cond === 'odd' ? 'if (i % 2 == 1)' : cond === 'data' ? `if (datos[i] < ${p.toFixed(2)})` : 'if ((i / 32) % 2 == 0)';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Change the condition and see how many warps diverge. With “i % 2” all pay for both branches; with “(i / 32) % 2” none do, even though half the threads take each branch.' : 'Cambia la condición y mira cuántos warps divergen. Con «i % 2» todos pagan las dos ramas; con «(i / 32) % 2» ninguno, aunque la mitad de los hilos tome cada rama.'}
      controls={
        <>
          <Segmented
            label={english ? 'Condition' : 'Condición'}
            value={cond}
            options={[
              { value: 'lt', label: 'i < K' },
              { value: 'odd', label: english ? 'odd i' : 'i impar' },
              { value: 'data', label: english ? 'data-dependent' : 'depende del dato' },
              { value: 'warp', label: english ? 'by warp' : 'por warp' },
            ]}
            onChange={setCond}
          />
          {cond === 'lt' && <Slider label="K" value={K} min={0} max={256} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => `${Math.round(v)}`} />}
          {cond === 'data' && <Slider label={english ? 'Probability of if branch' : 'Probabilidad de la rama if'} value={p} min={0} max={1} step={0.01} onChange={setP} format={(v) => v.toFixed(2)} />}
          <Slider label={english ? 'Warp shown' : 'Warp dibujado'} value={warp} min={0} max={NW - 1} step={1} onChange={(v) => setWarp(Math.round(v))} format={(v) => `${Math.round(v)} (${english ? 'threads' : 'hilos'} ${32 * Math.round(v)} ${english ? 'to' : 'a'} ${32 * Math.round(v) + 31})`} />
          <Slider label={english ? 'If-branch instructions (a)' : 'Instrucciones de la rama if (a)'} value={a} min={1} max={10} step={1} onChange={(v) => setA(Math.round(v))} format={(v) => `${Math.round(v)}`} color="var(--viz-2)" />
          <Slider label={english ? 'Else-branch instructions (b)' : 'Instrucciones de la rama else (b)'} value={b} min={1} max={10} step={1} onChange={(v) => setB(Math.round(v))} format={(v) => `${Math.round(v)}`} color="var(--viz-3)" />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'If · else lanes (shown warp)' : 'Carriles if · else (warp dibujado)'} value={`${cur.nA} · ${cur.nB}`} />
          <Readout label={`${english ? 'Instructions issued (2 common' : 'Instrucciones emitidas (2 comunes'}${cur.nA > 0 ? ` + ${a} if` : ''}${cur.nB > 0 ? ` + ${b} else` : ''})`} value={`${cur.issued}`} />
          <Readout label={english ? 'Warp SIMT efficiency' : 'Eficiencia SIMT del warp'} value={pct(cur.efficiency, 0)} emphasis />
          <Readout label={english ? `Divergent warps (of ${NW})` : `Warps que divergen (de ${NW})`} value={`${divergent}`} color={divergent ? 'var(--viz-8)' : 'var(--viz-3)'} />
          <Readout label={english ? 'Block SIMT efficiency' : 'Eficiencia SIMT del bloque'} value={pct(blockEff, 0)} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={r2(svgH)} viewBox={`0 0 ${w} ${r2(svgH)}`} role="img" aria-label={english ? 'Instructions issued by a warp and active or masked lanes in each' : 'Instrucciones emitidas por un warp y carriles activos o enmascarados en cada una'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {[0, 8, 16, 24, 31].map((l) => (
            <text key={`l${l}`} x={r2(labelW + (l + 0.5) * cellW)} y={12} textAnchor="middle" fontSize={10} fill="var(--viz-text)">{l}</text>
          ))}
          {rowsDef.slice(0, shown).map((row, ri) => (
            <g key={`r${ri}`}>
              <text x={labelW - 6} y={r2(top + ri * rowH + rowH * 0.7)} textAnchor="end" fontSize={10.5} fill={row.kind === 'A' ? 'var(--viz-2)' : row.kind === 'B' ? 'var(--viz-3)' : 'var(--viz-text)'}>{row.label}</text>
              {lanes.map((tA, l) => {
                const active = row.kind === 'common' || (row.kind === 'A' ? tA : !tA);
                const color = row.kind === 'common' ? 'var(--viz-1)' : row.kind === 'A' ? 'var(--viz-2)' : 'var(--viz-3)';
                return active ? (
                  <rect key={l} x={r2(labelW + l * cellW + 0.5)} y={r2(top + ri * rowH + 1.5)} width={r2(Math.max(cellW - 1, 0.5))} height={rowH - 3} rx={1.5} fill={color} />
                ) : (
                  <rect key={l} x={r2(labelW + l * cellW + 0.5)} y={r2(top + ri * rowH + 1.5)} width={r2(Math.max(cellW - 1, 0.5))} height={rowH - 3} rx={1.5} fill="var(--ink-3)" opacity={0.16} />
                );
              })}
            </g>
          ))}
        </svg>
      </div>
      <Player locale={locale} stepper={stepper} label={(s) => `${english ? 'instruction' : 'instrucción'} ${Math.min(s + 1, rowsDef.length)} / ${rowsDef.length}`} />
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'common' : 'común', color: 'var(--viz-1)', kind: 'area' },
            { label: english ? 'if branch' : 'rama if', color: 'var(--viz-2)', kind: 'area' },
            { label: english ? 'else branch' : 'rama else', color: 'var(--viz-3)', kind: 'area' },
            { label: english ? 'masked lane' : 'carril enmascarado', color: 'var(--ink-3)', kind: 'area' },
          ]}
        />
      </div>
      <Callout tone={cur.nA > 0 && cur.nB > 0 ? 'warn' : 'good'}>
        {english
          ? cur.nA > 0 && cur.nB > 0
            ? `${condText}: warp ${warp} splits (${cur.nA} and ${cur.nB} lanes) and issues both branches, ${a} + ${b} instructions, with some lanes idle in each.`
            : `${condText}: every lane in warp ${warp} takes the same branch and skips the other entirely. Divergence is a property of each warp, not the block.`
          : cur.nA > 0 && cur.nB > 0
          ? `${condText}: el warp ${warp} se parte (${cur.nA} y ${cur.nB} carriles) y emite las dos ramas, ${a} + ${b} instrucciones, con parte de los carriles parados en cada una.`
          : `${condText}: todos los carriles del warp ${warp} van por la misma rama y el warp se salta la otra entera. La divergencia es un asunto de cada warp, no del bloque.`}
      </Callout>
    </Widget>
  );
}
