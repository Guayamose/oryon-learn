import type { Vec3 } from '@/widgets/kit';

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const rz = (v: Vec3, a: number): Vec3 => [Math.cos(a)*v[0]-Math.sin(a)*v[1], Math.sin(a)*v[0]+Math.cos(a)*v[1], v[2]];
export const ry = (v: Vec3, a: number): Vec3 => [Math.cos(a)*v[0]+Math.sin(a)*v[2], v[1], -Math.sin(a)*v[0]+Math.cos(a)*v[2]];
export const rx = (v: Vec3, a: number): Vec3 => [v[0], Math.cos(a)*v[1]-Math.sin(a)*v[2], Math.sin(a)*v[1]+Math.cos(a)*v[2]];
export const rotate = (v: Vec3, yaw: number, pitch: number, roll: number): Vec3 => rz(ry(rx(v, roll), pitch), yaw);
export const circle = (u: Vec3, v: Vec3, radius: number): Vec3[] => Array.from({length: 97}, (_, i) => add(scale(u, radius*Math.cos(i*Math.PI/48)), scale(v, radius*Math.sin(i*Math.PI/48))));
