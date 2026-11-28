import { useState } from 'react';
import { Widget, Segmented, MatrixInput, Readout } from '@/widgets/kit';

/** Muestra dos bases del mismo núcleo dimensional para el arrastre de una esfera. */
export default function PiBuilder({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [basis, setBasis] = useState<'standard'|'alternate'>('standard');
  const [problem, setProblem] = useState<'sphere'|'pendulum'>('sphere');
  const D = problem === 'sphere' ? [[1, 1, 0, 0, 1], [1, -3, 1, 1, -1], [-2, 0, -1, 0, -1]] : [[0,1,1], [1,0,-2]];
  const B = problem === 'sphere' ? (basis === 'standard' ? [[1,0],[-1,1],[-2,1],[-2,1],[0,-1]] : [[1,0],[0,1],[-1,1],[-1,1],[-1,-1]]) : (basis === 'standard' ? [[-2], [1], [-1]] : [[2], [-1], [1]]);
  return <Widget layout="bottom" hint={en?'Change problem and basis: each exponent column annihilates the dimensional matrix.':'Cambia de problema y de base: cada columna de exponentes anula la matriz dimensional.'} onReset={() => { setBasis('standard'); setProblem('sphere'); }}
    controls={<><Segmented label={en?'Problem':'Problema'} value={problem} onChange={setProblem} options={[{value:'sphere',label:en?'Sphere':'Esfera'}, {value:'pendulum',label:en?'Pendulum':'Péndulo'}]} /><Segmented label={en?'Null-space basis':'Base del núcleo'} value={basis} onChange={setBasis} options={[{value:'standard',label:en?'Standard':'Habitual'}, {value:'alternate',label:en?'Alternative':'Alternativa'}]} /></>}
    readouts={<><Readout label={en?'Rank':'Rango'} value={problem === 'sphere' ? '3' : '2'} /><Readout label={en?'Number of groups':'Número de grupos'} value={problem === 'sphere' ? '5 − 3 = 2' : '3 − 2 = 1'} /></>}>
    <p>{problem === 'sphere' ? (en?'Columns: force F, density ρ, velocity U, diameter d and viscosity μ. Rows: mass, length, time.':'Columnas: fuerza F, densidad ρ, velocidad U, diámetro d y viscosidad μ. Filas: masa, longitud, tiempo.') : (en?'Columns: period T, length L and gravity g. Rows: length, time.':'Columnas: periodo T, longitud L y gravedad g. Filas: longitud, tiempo.')}</p>
    <MatrixInput value={D} name={en?'dimensional matrix':'matriz dimensional'} />
    <p>{en?'Null-space basis: each column contains exponents of a group.':'Base del núcleo: cada columna contiene los exponentes de un grupo.'}</p>
    <MatrixInput value={B} name={en?'group exponents':'exponentes de los grupos'} />
    <p>{problem === 'sphere' ? (basis === 'standard' ? 'Π₁ = F/(ρU²d²); Π₂ = ρUd/μ' : 'Π₁′ = [F/(ρU²d²)] [ρUd/μ]; Π₂′ = ρUd/μ') : (basis === 'standard' ? 'Π = L/(gT²)' : 'Π′ = gT²/L = 1/Π')}</p>
  </Widget>;
}
