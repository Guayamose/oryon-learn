// Trabajador del constructor de bases de patrones (m10-l03): construye las PDB y resuelve las instancias con IDA*
// fuera del hilo principal, para que la página no se congele mientras tanto.
import { buildPdb, idaPuzzle, type Pdb, type HeuristicKind } from './lib';

interface RunMsg {
  groups: number[][];
  additive: boolean;
  instances: number[][];
  kinds: HeuristicKind[];
}

self.onmessage = (e: MessageEvent<RunMsg>) => {
  const { groups, additive, instances, kinds } = e.data;
  const pdbs: Pdb[] = [];
  groups.forEach((g, i) => {
    const p = buildPdb(g, additive);
    pdbs.push(p);
    (self as unknown as Worker).postMessage({ type: 'built', index: i, ms: p.ms, mean: p.mean, max: p.max, states: p.states });
  });
  for (const kind of kinds) {
    const res = instances.map((b) => idaPuzzle(b, pdbs, kind, 2e7));
    (self as unknown as Worker).postMessage({ type: 'solved', kind, res });
  }
  (self as unknown as Worker).postMessage({ type: 'done' });
};
