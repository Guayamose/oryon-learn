import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { Vec3 } from '@/widgets/kit';

/** Fija el punto al que mira (y alrededor del cual gira) la cámara de un Scene3D. */
export function OrbitTarget({ target }: { target: Vec3 }) {
  const controls = useThree((s) => s.controls) as unknown as { target: { set: (x: number, y: number, z: number) => void }; update: () => void } | null;
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (!controls) return;
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
  }, [controls, camera, target[0], target[1], target[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
