/*
  Escena sintética de m12-l02 para la cuantización de color: cielo con degradado, sol con halo, montañas lejanas, colinas y flores.
  Es un modelo explícito (fórmulas en este fichero, ruido con semilla), no una fotografía: lo que se mide sobre ella es verdad para esta imagen.
  Tiene muchos píxeles de colores suaves y unos pocos de colores raros (60 flores de 3x3 píxeles, como mucho el 5.6 %): justo lo que hace interesante un codebook.
*/
import type { Rng } from './core';

export interface Img {
  w: number;
  h: number;
  /** RGB entrelazado, 3 bytes por píxel */
  rgb: Uint8Array;
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));

export function scene(g: Rng, w = 120, h = 80): Img {
  const rgb = new Uint8Array(w * h * 3);
  const hor = 0.58 * h;
  const flowers: { x: number; y: number; c: number[] }[] = [];
  const cols = [
    [215, 45, 55],
    [245, 215, 60],
    [240, 240, 240],
  ];
  for (let i = 0; i < 60; i++) {
    const x = 2 + Math.floor(g.uniform() * (w - 4));
    const y = Math.floor(0.74 * h + g.uniform() * (h * 0.24));
    flowers.push({ x, y, c: cols[i % 3] });
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // cielo
      const t = y / hor;
      let c = t < 0.55 ? mix([60, 120, 205], [140, 185, 235], t / 0.55) : mix([140, 185, 235], [255, 205, 150], (t - 0.55) / 0.45);
      // sol y halo
      const dist = Math.hypot(x - 0.72 * w, y - 0.4 * h);
      if (dist < 9) c = [255, 244, 190];
      else c = mix(c, [255, 215, 140], 0.55 * Math.exp(-(((dist - 9) / 14) ** 2)));
      // montañas lejanas
      const ym = 0.5 * h + 5 * Math.sin(x * 0.09) + 3 * Math.sin(x * 0.23 + 1);
      if (y > ym) c = mix([120, 108, 155], [88, 84, 128], (y - ym) / (0.3 * h));
      // colinas
      const yh = 0.66 * h + 4 * Math.sin(x * 0.06 + 2) + 2 * Math.sin(x * 0.17);
      if (y > yh) c = mix([100, 170, 72], [28, 92, 50], (y - yh) / (h - yh));
      for (const f of flowers) if (Math.abs(x - f.x) <= 1 && Math.abs(y - f.y) <= 1 && y > yh) c = f.c;
      const nz = 5;
      for (let j = 0; j < 3; j++) rgb[(y * w + x) * 3 + j] = Math.max(0, Math.min(255, Math.round(c[j] + nz * (g.uniform() * 2 - 1))));
    }
  }
  return { w, h, rgb };
}
