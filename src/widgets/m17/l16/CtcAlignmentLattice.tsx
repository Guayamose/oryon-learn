import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, r2 } from '@/widgets/kit';
import styles from './CtcAlignmentLattice.module.css';

const SYMBOLS = ['·', 'a', 'b'];
const P = [.4, .35, .25];
function collapse(path: number[]): string {
  return path.filter((v, i) => v !== 0 && (i === 0 || path[i - 1] !== v)).map(v => SYMBOLS[v]).join('');
}
function add(values: number[]): number {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return -Infinity;
  const max = Math.max(...finite);
  return max + Math.log(finite.reduce((sum, x) => sum + Math.exp(x - max), 0));
}

export default function CtcAlignmentLattice({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [target, setTarget] = useState('aa'), [steps, setSteps] = useState(4), [shown, setShown] = useState(4);
  const model = useMemo(() => {
    const ext = [0];
    for (const c of target) ext.push(SYMBOLS.indexOf(c), 0);
    const alpha: number[][] = [];
    for (let t = 0; t < steps; t++) {
      alpha.push(ext.map((symbol, s) => {
        if (t === 0) return s < 2 ? Math.log(P[symbol]) : -Infinity;
        const prev = [alpha[t - 1][s]];
        if (s > 0) prev.push(alpha[t - 1][s - 1]);
        if (s > 1 && symbol !== 0 && symbol !== ext[s - 2]) prev.push(alpha[t - 1][s - 2]);
        return add(prev) + Math.log(P[symbol]);
      }));
    }
    const end = alpha[steps - 1], logProb = add(ext.length === 1 ? [end[0]] : [end[ext.length - 1], end[ext.length - 2]]);
    let count = 0, sum = 0;
    const walk = (path: number[], prob: number) => {
      if (path.length === steps) { if (collapse(path) === target) { count++; sum += prob; } return; }
      for (let symbol = 0; symbol < SYMBOLS.length; symbol++) walk([...path, symbol], prob * P[symbol]);
    };
    walk([], 1);
    return { ext, alpha, logProb, count, sum };
  }, [target, steps]);
  const visible = Math.min(shown, steps);
  return <Widget layout="bottom" ariaLabel={en?"CTC alignments and forward algorithm":"Alineamientos CTC y forward"} onReset={() => { setTarget('aa'); setSteps(4); setShown(4); }}
    hint={en?"Edit the target with a and b, change T and inspect valid paths.":"Edita el objetivo con a y b, cambia T y comprueba las rutas válidas."}
    controls={<>
      <label style={{ display: 'grid', gap: 4, color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>{en ? "Target (up to four a or b letters)" : "Objetivo (hasta cuatro letras a o b)"}
        <input aria-label={en?"CTC target using letters a and b":"Objetivo CTC con letras a y b"} value={target} maxLength={4} onChange={event => setTarget(event.target.value.toLowerCase().replace(/[^ab]/g, '').slice(0, 4))} className={styles.input} />
      </label>
      <Slider label={en?"Steps T":"Pasos T"} min={1} max={7} step={1} value={steps} onChange={setSteps} />
      <Slider label={en?"Visible columns":"Columnas visibles"} min={1} max={7} step={1} value={shown} onChange={setShown} />
    </>}
    readouts={<><Readout label={en?"Paths collapsing to target":"Caminos que colapsan al objetivo"} value={num(model.count, 0)} /><Readout label={en?"Forward probability":"Probabilidad por forward"} value={num(Number.isFinite(model.logProb) ? Math.exp(model.logProb) : 0, 6)} /><Readout label={en?"Sum by enumeration":"Suma por enumeración"} value={num(model.sum, 6)} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? <>Explicit distribution, identical at every step: blank 0.40; a 0.35; b 0.25. Cells contain α in log space: the logarithm of the prefix mass ending at each position of the extended sequence. “·” is blank; negative infinity indicates an unreachable state.</> : <>Distribución explícita e idéntica en cada paso: blanco 0,40; a 0,35; b 0,25. Las celdas contienen α en espacio logarítmico: el logaritmo de la masa de prefijos que termina en cada posición de la secuencia extendida. «·» es blanco; ∞ negativo indica estado inalcanzable.</>}</p>
    <div style={{overflowX:'auto'}}><svg viewBox={`0 0 ${67 + visible * 46} ${44 + model.ext.length * 30}`} role="img" aria-label={en?"CTC forward lattice":"Rejilla forward de CTC"} style={{display:'block',width:'100%',minWidth:67 + visible * 46,maxWidth:Math.min(650,1.5 * (67 + visible * 46)),height:'auto'}}>
      {Array.from({ length: visible }, (_, t) => <text key={t} x={r2(90 + t * 46)} y="18" fill="var(--ink-2)" fontSize="11" textAnchor="middle">{t + 1}</text>)}
      {model.ext.map((symbol, s) => <g key={s}><text x="17" y={40 + 30 * s} fill="var(--ink)" fontSize="12">{SYMBOLS[symbol]}</text>
        {Array.from({ length: visible }, (_, t) => <g key={t}><rect x={67 + t * 46} y={24 + 30 * s} width="44" height="26" fill={Number.isFinite(model.alpha[t][s]) ? 'var(--viz-1)' : 'var(--surface-2)'} stroke="var(--line)" /><text x={89 + t * 46} y={41 + 30 * s} textAnchor="middle" fontSize="10" fill={Number.isFinite(model.alpha[t][s]) ? 'var(--surface)' : 'var(--ink-2)'}>{Number.isFinite(model.alpha[t][s]) ? num(model.alpha[t][s], 1) : '−∞'}</text></g>)}
      </g>)}
    </svg></div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? <>Staying and advancing one state are allowed; skipping two is allowed only for a nonblank symbol different from the symbol two states back. CTC first merges consecutive repetitions and then removes blanks: a·a yields aa, but aa yields a. Enumeration uses exactly the same distribution, not a trained model.</> : <>Permanecer y avanzar un estado están permitidos; saltar dos solo para un símbolo no blanco distinto del símbolo dos estados atrás. CTC primero fusiona repeticiones consecutivas y después elimina blancos: a·a produce aa, pero aa produce a. La enumeración usa exactamente la misma distribución, no un modelo entrenado.</>}</p>
  </Widget>;
}
