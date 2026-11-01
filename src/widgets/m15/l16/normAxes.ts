export type Method = 'batch' | 'layer' | 'instance' | 'group';
export type Index = { n: number; c: number; h: number; w: number };
export const N = 2, C = 4, H = 2, W = 2;
export const EPS = 0.1;

export const indices: Index[] = Array.from({length:N*C*H*W}, (_, i) => ({
  n: Math.floor(i/(C*H*W)),
  c: Math.floor(i/(H*W)) % C,
  h: Math.floor(i/W) % H,
  w: i % W,
}));
export function value(i: Index): number { return i.n*C*H*W+i.c*H*W+i.h*W+i.w; }
export function shares(method: Method, groups: number, anchor: Index, other: Index): boolean {
  if (method === 'batch') return anchor.c === other.c;
  if (method === 'layer') return anchor.n === other.n;
  if (method === 'instance') return anchor.n === other.n && anchor.c === other.c;
  return anchor.n === other.n && Math.floor(anchor.c/(C/groups)) === Math.floor(other.c/(C/groups));
}
export function statistics(method: Method, groups: number, anchor: Index) {
  const members = indices.filter(i => shares(method, groups, anchor, i));
  const mean = members.reduce((s, i) => s + value(i), 0) / members.length;
  const variance = members.reduce((s, i) => s + (value(i) - mean)**2, 0) / members.length;
  return { members, mean, variance, normalized: (value(anchor)-mean) / Math.sqrt(variance+EPS) };
}
