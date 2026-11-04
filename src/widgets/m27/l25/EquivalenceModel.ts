export type EquivalenceEdge = [number, number];
export type EquivalenceCollider = [number, number, number];
export type EquivalenceCPDEdge = { a: number; b: number; directed: boolean };

export function analyzeEquivalence(n: number, edges: EquivalenceEdge[]) {
  if (!Number.isInteger(n) || n < 1 || n > 5) throw Error('Se admiten de uno a cinco nodos');
  const matrix = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  for (const [a, b] of edges) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= n || b >= n || a === b || matrix[a][b] || matrix[b][a]) throw Error('Arista inválida o repetida');
    matrix[a][b] = true;
  }
  const skeleton: EquivalenceEdge[] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (matrix[a][b] || matrix[b][a]) skeleton.push([a, b]);
  function acyclic(m: boolean[][]) {
    const indeg = Array.from({ length: n }, (_, v) => m.reduce((sum, row) => sum + Number(row[v]), 0));
    const stack = indeg.flatMap((d, i) => d === 0 ? [i] : []); let seen = 0;
    while (stack.length) { const a = stack.pop()!; seen++; for (let b = 0; b < n; b++) if (m[a][b] && --indeg[b] === 0) stack.push(b); }
    return seen === n;
  }
  function colliders(m: boolean[][]) {
    const out: EquivalenceCollider[] = [];
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) for (let c = a + 1; c < n; c++) if (m[a][b] && m[c][b] && !m[a][c] && !m[c][a]) out.push([a, b, c]);
    return out;
  }
  if (!acyclic(matrix)) throw Error('El grafo contiene un ciclo');
  const reference = JSON.stringify(colliders(matrix)), extensions: EquivalenceEdge[][] = [];
  for (let mask = 0; mask < (1 << skeleton.length); mask++) {
    const m = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
    const orientation: EquivalenceEdge[] = skeleton.map(([a, b], i) => mask & (1 << i) ? [b, a] : [a, b]);
    for (const [a, b] of orientation) m[a][b] = true;
    if (acyclic(m) && JSON.stringify(colliders(m)) === reference) extensions.push(orientation);
  }
  const cpdag: EquivalenceCPDEdge[] = skeleton.map(([a, b], i) => extensions.every(ext => ext[i][0] === extensions[0][i][0]) ? { a: extensions[0][i][0], b: extensions[0][i][1], directed: true } : { a, b, directed: false });
  return { n, skeleton, colliders: JSON.parse(reference) as EquivalenceCollider[], extensions, cpdag };
}
