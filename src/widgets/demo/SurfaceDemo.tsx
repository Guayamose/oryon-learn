import { useState } from 'react';
import { Widget, Slider, Readout, fmt, useThemeTokens } from '@/widgets/kit';
import { Scene3D, Surface, Arrow3D, Points3D } from '@/widgets/kit/Scene3D';

/** Superficie z = f(x, y) con el gradiente en un punto: el gradiente apunta hacia donde más sube f. */
export default function SurfaceDemo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [px, setPx] = useState(1);
  const [py, setPy] = useState(-0.5);
  const t = useThemeTokens();
  const f = (x: number, y: number) => 0.18 * (x * x - y * y) + 0.5 * Math.sin(x) * Math.cos(y);
  const gx = 0.36 * px + 0.5 * Math.cos(px) * Math.cos(py);
  const gy = -0.36 * py - 0.5 * Math.sin(px) * Math.sin(py);
  const z = f(px, py);
  return (
    <Widget
      locale={locale}
      hint={en ? "Drag to rotate the scene and use the wheel to zoom." : "Gira la escena arrastrando; usa la rueda para acercarte."}
      controls={
        <>
          <Slider label="$x$" value={px} min={-2.5} max={2.5} step={0.05} onChange={setPx} />
          <Slider label="$y$" value={py} min={-2.5} max={2.5} step={0.05} onChange={setPy} />
        </>
      }
      readouts={
        <>
          <Readout label="$f(x, y)$" value={fmt(z, 3)} />
          <Readout label="$\norm{\grad f}$" value={fmt(Math.hypot(gx, gy), 3)} emphasis />
        </>
      }
    >
      <Scene3D height={380} extent={3} camera={[7.5, -9, 6.5]}>
        <Surface f={f} x={[-3, 3]} y={[-3, 3]} resolution={70} />
        <Points3D points={[[px, py, z]]} color={t.viz[1]} size={0.09} />
        <Arrow3D from={[px, py, z]} to={[px + gx, py + gy, z]} color={t.viz[1]} label="\grad f" />
      </Scene3D>
    </Widget>
  );
}
