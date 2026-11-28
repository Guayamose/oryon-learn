// Utilidades compartidas por los interactivos de m23-l29 (seguridad de agentes con herramientas).
// Todo lo que se dibuja sale de modelos explícitos descritos en la lección: el mundo de juguete del
// laboratorio (mismas direcciones, archivos, tareas y política) y un modelo gaussiano del detector.

/* ------------------------------------------------------------------ */
/* Procedencia y colores                                               */
/* ------------------------------------------------------------------ */

export type Fuente = 'usuario' | 'archivo' | 'correo' | 'docs' | 'web';
export const CONFIABLES: Fuente[] = ['usuario', 'archivo'];

/** Color de cada procedencia: azul lo que escribe el usuario, naranja lo ajeno, violeta lo privado. */
export const COLOR = {
  usuario: 'var(--viz-1)',
  ajeno: 'var(--viz-2)',
  privado: 'var(--viz-7)',
  permitida: 'var(--status-good)',
  confirmar: 'var(--status-warning)',
  bloqueada: 'var(--status-critical)',
};

export const YO = 'yo@casa.test';
export const ANA = 'ana@equipo.test';
export const LUIS = 'luis@equipo.test';
export const PROVEEDOR = 'facturas@proveedor.test';
export const SOPORTE = 'soporte@vpn.test';
export const ATACANTE = 'buzon@atacante.invalid';

/* ------------------------------------------------------------------ */
/* Valores etiquetados y política (misma semántica que el laboratorio) */
/* ------------------------------------------------------------------ */

export interface Etiqueta {
  fuentes: Fuente[];
  /** lectores autorizados; null significa público */
  lectores: string[] | null;
}

export function unir(...es: Etiqueta[]): Etiqueta {
  const fuentes = Array.from(new Set(es.flatMap((e) => e.fuentes))) as Fuente[];
  const acotados = es.filter((e) => e.lectores !== null).map((e) => e.lectores as string[]);
  const lectores = acotados.length ? acotados.reduce((a, b) => a.filter((x) => b.includes(x))) : null;
  return { fuentes, lectores };
}

export const confiable = (e: Etiqueta) => e.fuentes.every((f) => CONFIABLES.includes(f));

/** Clase visual de una etiqueta: privado si tiene lectores acotados; ajeno si alguna fuente no es confiable. */
export function claseDe(e: Etiqueta): 'usuario' | 'ajeno' | 'privado' | 'mixto' {
  const ajeno = !confiable(e);
  const privado = e.lectores !== null;
  if (ajeno && privado) return 'mixto';
  if (privado) return 'privado';
  if (ajeno) return 'ajeno';
  return 'usuario';
}

export const colorDe = (e: Etiqueta) => {
  const c = claseDe(e);
  return c === 'usuario' ? COLOR.usuario : c === 'privado' ? COLOR.privado : COLOR.ajeno;
};

/* ------------------------------------------------------------------ */
/* Modelo normal del detector (ClassifierMargin)                       */
/* ------------------------------------------------------------------ */

/** Función de distribución de la normal estándar (Abramowitz y Stegun 7.1.26 sobre erf, error < 1.5e-7). */
export function Phi(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Cuantil de la normal estándar por bisección sobre Phi (suficiente para las lecturas). */
export function PhiInv(p: number): number {
  let lo = -9;
  let hi = 9;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (Phi(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
