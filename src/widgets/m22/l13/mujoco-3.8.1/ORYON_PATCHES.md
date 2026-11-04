# Procedencia y cambios locales

Motor monohilo de `@mujoco/mujoco` 3.8.1, publicado por Google DeepMind bajo Apache-2.0. El MJCF `hopper.xml` procede de Gymnasium v1.4.0, bajo licencia MIT. Se conservan ambos textos de licencia.

- `mujoco.js` oficial: SHA-256 `3bd00d879e95fab2f746a1f3bc05e9f97defba537aad716ed8ec7297e3c992b0`; archivo modificado: `3ce5c064ae1de26011a7b8b2ac2e8a1eb833f8be590ce347a377e533e2038f18`.
- `mujoco.wasm` sin cambios: SHA-256 `1e1f288b261794341baf2de3ca4b2a83bf33ea3d195c7c057c90150f0a275c85`.
- `mujoco.d.ts` sin cambios: SHA-256 `28917c3a709ee762792aa784d612cf293ca01c1cc817b54dfa3b730f4b09ff3d`.
- `hopper.xml` sin cambios: SHA-256 `3ce93a055ffdcd83c0c701d2400768e40d2cbb9532f3c4ae33377c27f8b39f9e`.

En `getUniqueRunDependency`, el sufijo aleatorio se reemplazó por un contador `BigInt` local creciente. El algoritmo sigue probando el nombre original y, si está ocupado, busca un sufijo libre en `runDependencyTracking`. Estos identificadores coordinan cargas de archivos y no intervienen en la física. El binario WASM y las licencias no se han modificado.
