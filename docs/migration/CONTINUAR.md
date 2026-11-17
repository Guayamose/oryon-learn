# Continuación en el sobremesa

## Estado posterior al cierre y entrega a GitHub

El 17 de noviembre de 2026 se terminaron las 41 revisiones del alcance de cierre. En el lote original de 394 lecciones hay 282 completas, cero en revisión, un borrador y 111 pendientes; las 41 están incluidas en las 282. La producción está detenida. Las pruebas finales, tipos, Astro check, compilación, índice de búsqueda y comprobación en navegador pasaron. El informe vigente y su detalle por lección están en `docs/production/cierre-2026-11-17.md` y el JSON contiguo. Las secciones siguientes conservan instantáneas anteriores y no sustituyen este estado. El usuario autorizó después subir el proyecto a GitHub; esa entrega no reanuda la producción ni publica un sitio web.

Instantánea preparada para el traslado solicitado por Rafa. Referencia: auditoría del 16 de noviembre de 2026. La carpeta del clon es la raíz de trabajo; las rutas absolutas del portátil que aparecen en notas antiguas son referencias históricas.

## Actualización del 17 de noviembre de 2026

Por encargo posterior del usuario se retiraron los límites de RAM, tiempo y concurrencia del guardián y de los ejecutores de celdas. Los comandos `npm run build` y `npm run check` usan un techo de memoria de V8 muy superior a la RAM de este equipo, ya que Node no ofrece memoria de montón ilimitada. La primera comprobación global encontró 310 errores; después se corrigieron y `npm run check` terminó con 0 errores, 0 avisos y 343 sugerencias en 2834 archivos. Se probaron 22 páginas afectadas en navegador y varios controles modificados. Tras las correcciones, `npm run build` terminó correctamente y Pagefind indexó 1024 páginas; hubo avisos de resaltado de lenguajes y de idioma en la consola de Pyodide.

El usuario encargó después preparar el entorno, corregir los avisos de hooks y atender los puntos de calidad 1, 2, 4 y 5. También pidió preparar el reparto para retomar la producción en varias sesiones. Las secciones de la instantánea original que siguen se conservan como historia: sus instrucciones para la primera sesión y sus pendientes no describen necesariamente el estado actual. No se ha encargado publicar la web ni se ha iniciado contenido nuevo como parte de estas revisiones.

El recuento actual de `node scripts/production/next-batch.mjs --status` sigue siendo 575 completas, dos en revisión y 392 pendientes de 969; m12-l22 y m12-l23 permanecen en revisión. Para retomar autoría, revisa `AGENTS.md`, `scripts/production/claims.json` y los hilos activos: las reservas del script son el reparto existente, no autorizan solapar trabajo. Los informes editoriales originales en `evidence/` son históricos y no se han sobrescrito.

- **m15-l22 — completa:** se revisaron derivaciones, cobertura, ejercicios y figuras; los controles de lección, Pyodide y ejecución local corta con `mup` instalado pasaron sin errores ni avisos. La vista NTK es un modelo lineal teórico verificable, no una medición de Fashion-MNIST. Se conservan los resultados experimentales anterior y actual: difieren en algunas tasas altas y no se ha establecido la causa. Las pruebas breves no sustituyen el entrenamiento completo.
- **m19-l11 — completa:** se revisaron métricas, interpretación, ejercicios y cuatro figuras; la comprobación de lección pasó sin errores ni avisos y se inspeccionaron las figuras en escritorio, móvil y ambos temas. Se reprodujo la simulación FID y se comprobó que la repetición OOD conserva la conclusión indicada. El clasificador del laboratorio rápido obtuvo 7,8 % de acierto: esa ejecución verifica el flujo, no la validez científica del resultado.
- **m26-l30 — completa:** se revisaron el diagnóstico de DeepAR, la cobertura y los límites de la comparación, el ranking, el mapa de parches y los ejercicios. La ejecución corta actual da MASE 1,661 para DeepAR tipo, 0,595 para ETS y 0,963 para el ingenuo estacional con 24 meses; los errores y sesgos por horizonte se contrastaron con las predicciones. No se ha establecido la causa de la diferencia con el resultado histórico de 4,80 ni se ha demostrado una ventaja global con poca historia en esta muestra. Los números de Zeng y PatchTST se contrastaron con sus artículos; los experimentos propios son limitados y no reproducen sus presupuestos. La comprobación local corta terminó con cero errores y avisos; el mapa corregido se verificó matemáticamente para todas sus combinaciones de controles.
- **Quiz:** el componente presenta las opciones en un orden determinista y conserva los índices originales para respuestas y explicaciones. Una detección heurística mantiene el orden en casos con referencias posicionales o respuestas agregadas: en el inventario se analizaron 1707 Quiz, 153 quedaron protegidos y ninguno de esos tenía una única respuesta correcta originalmente en la primera posición. En la muestra histórica de 261 las posiciones visibles quedan 69/76/69/47. No se ha revisado a mano el significado de cada pregunta; la heurística no garantiza cubrir cualquier formulación futura.
- **Borradores de código:** `CodeExercise` usa claves independientes por lección y ejercicio, con la ruta de página como alternativa fuera de una lección. Las claves antiguas se conservan y se muestran para recuperación manual porque no identifican la lección; no se asignan automáticamente. La recuperación comprueba que no exista ya un borrador nuevo. Si falla el almacenamiento, se advierte que el texto no se ha guardado. Los conflictos entre pestañas conservan copias; se usan Web Locks cuando están disponibles y copias preventivas en su ausencia. Esas copias no tienen limpieza automática y ocupan almacenamiento.
- **Avisos `Invalid hook call`:** se reprodujo la causa en `SearchPalette` y `LabConnector`: al devolver `null` inicialmente, el detector SSR de Astro no reconocía el componente como React y MDX acababa invocándolo sin el contexto de hooks. Ahora devuelven un fragmento React vacío en ese estado. Las dos pruebas SSR pasaron y, en la comprobación posterior, no aparecieron nuevos avisos de hooks; también funcionaron la página del laboratorio y una celda local. Esto verifica los casos reproducidos y no garantiza la ausencia de otros avisos en todos los recorridos posibles.

Comprobaciones anteriores del 17 de noviembre: 18 pruebas unitarias pasaron; la suite de navegador terminó con 58 pruebas aprobadas y dos omitidas en móvil, cuyos equivalentes de escritorio pasaron. La comprobación de tipos de los archivos modificados pasó, pero `astro check` global agotó la memoria de V8. El primer intento de compilación fue detenido por el antiguo `gpu_run.py` al superar el límite de 5 GB de RAM (pico registrado de 5,6 GB). Las repeticiones posteriores y sus resultados se detallan al principio de esta actualización.

Las comprobaciones y capturas temporales de esta sesión están bajo `.reports/codex/`; esa carpeta no se incluyó en la instantánea del traslado y no debe asumirse disponible en otro ordenador. Para el estado de pruebas globales, compilación y producción consulta los registros más recientes, pues pueden haber cambiado después de esta actualización. Por petición posterior del usuario se han eliminado los límites del antiguo guardián y la obligación de usarlo; los resultados anteriores son históricos.

## Intención del usuario en la instantánea original

El proyecto se ha trasladado a un repositorio privado para trabajar en el sobremesa, con 64 GB de RAM. La instrucción vigente para la primera sesión es leer el proyecto, explicar brevemente su situación y esperar a que el usuario decida qué encargar. No se debe iniciar producción, correcciones, instalaciones ni comprobaciones pesadas por leer este documento. El usuario conoce los contenidos pendientes y prefiere respuestas claras y breves.

Esta entrega no declara que todo esté terminado ni validado. El traslado no cambia estados de lecciones, diseños, reparto ni límites de recursos. No hay una petición de desplegar la web.

## Estado de la instantánea original

- 46 módulos y proyectos, 969 lecciones diseñadas, 5162 conceptos.
- 575 lecciones con `status: completa`.
- `m12-l22` y `m12-l23` con `status: revision`.
- 392 lecciones sin MDX. Recalcula el estado con `node scripts/production/next-batch.mjs --status`.
- `m13` tiene escritas l15 a l20; faltan l01 a l14. `m14` solo tiene l01. `m18` no tiene MDX. Estos huecos afectan a muchos prerrequisitos del material avanzado ya escrito.

Lee `AGENTS.md`, `docs/AUTHOR_BRIEF.md`, `docs/NOTATION.md`, `docs/ROADMAP.md` y `scripts/production/claims.json`. El registro reciente de ROADMAP tiene decisiones útiles; sus tablas iniciales están desactualizadas. Respeta el reparto y comprueba qué hilos están activos antes de tocar sus áreas.

## Preparar el entorno sin copiar el del portátil

Esta sección es una referencia para un encargo posterior de preparación. No se ejecuta durante el diagnóstico inicial.

Antes de instalar, inspecciona lo que ya esté configurado en el sobremesa y reutiliza lo compatible. No sobrescribas otros proyectos ni entornos.

En el portátil funcionaban Node 24.14.0, npm 11.9.0 y Python 3.13.1 para Windows. PyTorch era 2.11.0+cu128 y torchvision 0.26.0+cu128. Son versiones observadas, no una declaración de compatibilidad con cualquier GPU. `python-environment-windows.txt` conserva las versiones de las distribuciones instaladas en `.venv`; es una referencia del entorno de origen, no un lock multiplataforma.

Desde la raíz del clon:

```powershell
npm ci
npm run setup:pyodide
npx playwright install chromium
```

Para laboratorios, prepara `.venv` con Python compatible, instala PyTorch apropiado para la GPU y las dependencias de `labs/requirements.txt`. Ese fichero contiene paquetes específicos de Windows, como `triton-windows`; adapta la instalación si el sobremesa usa otro sistema. La lista general no incluye necesariamente cada dependencia adicional de los laboratorios de todas las lecciones. Sigue también sus celdas e instrucciones. Por ejemplo, ROADMAP registra que faltaba TransformerLens en el entorno del portátil y se saltaba una comparación de p11-l01.

Comprueba las versiones y CUDA antes de verificar laboratorios. Después:

```powershell
npm run dev
npm run lab
```

Reutiliza el servidor si ya responde en `http://localhost:4321`. La conexión a Jupyter se configura con el enlace que imprime `npm run lab`. El token se genera en este ordenador; no reutilices ni publiques el del portátil.

No se trasladan `node_modules`, `.venv`, `public/pyodide`, `.lab`, modelos, checkpoints ni la carpeta completa `.reports`. El código y los datos de publicación integrados en `src/widgets` sí forman parte del repositorio. Los resultados temporales se regeneran con las celdas; si necesitas un checkpoint de una lección anterior, produce primero ese artefacto con su laboratorio. Las evidencias seleccionadas del portátil están en `evidence/`.

El progreso personal y los borradores de ejercicios viven en el almacenamiento del navegador. El progreso se puede exportar e importar desde la aplicación; no forma parte de este clon.

## Comprobaciones y pendientes de la auditoría original

La auditoría está resumida en `evidence/audit-results.json`:

- Validación del temario: 0 errores y 0 avisos.
- Pruebas unitarias: 9 de 9 pasan.
- Validación estática de los 577 MDX: las 575 completas pasan; m12-l22 tiene una incidencia de cadenas con barras y m12-l23 tiene 19. Este control no ejecutó todos los laboratorios ni certifica las matemáticas.
- Navegador: 20 pruebas de escritorio y nueve de móvil pasaron. La suite de 40 se interrumpió por RAM libre inferior a 1,5 GB. No fue una suite completa con resultado satisfactorio.
- La comprobación global de tipos se interrumpió por ese mismo límite. No se hizo una nueva compilación de producción.
- Los últimos informes de m11-l20, m12-l20 y m13-l18 registran comprobaciones locales interrumpidas por recursos o espera de turno. Hay que repetirlas; no son prueba de un fallo matemático.

En el momento de aquella auditoría quedaban pendientes comprobaciones locales, el cierre de las dos lecciones en revisión, la comprobación de tipos, la compilación de producción y la suite completa de navegador. Su estado posterior figura en la actualización inicial; la política antigua del guardián ya no está vigente.

## Calidad conocida en la auditoría original

Los informes `evidence/revision-m15-l22.md`, `revision-m19-l11.md` y `revision-m26-l30.md` son del 2 de noviembre. Documentaron 37 problemas, uno grave. Algunos detalles pueden haber cambiado: contrasta cada punto con el MDX y los widgets actuales antes de corregir o darlo por cerrado. ROADMAP registra la decisión de aplazar estos arreglos y hacer revisión global al terminar el temario. No hay una decisión nueva de rehacer todas las lecciones antes de continuar.

- **m15-l22:** derivaciones, cobertura del diseño, interpretación de los experimentos y gráficos.
- **m19-l11:** cobertura de las métricas, interpretación de resultados y calidad de ejercicios.
- **m26-l30:** DeepAR obtiene MASE 4,80 con 24 meses de historia, frente a 0,595 de ETS y 0,963 del ingenuo estacional en los datos actuales de la ejecución corta. El texto declara sus límites, pero sigue faltando un diagnóstico del resultado.

Hay además un patrón transversal confirmado en 261 Quiz con respuesta única numérica examinados de m15, m17, m20, m22, m26 y m27: la correcta está en posición 0 y `Quiz.tsx` no baraja las opciones. La propuesta de corregirlo en el componente está documentada en ROADMAP y seguía pendiente de decisión. Incluye este problema en la revisión, sin convertir aciertos por posición en evidencia de dominio.

Otros hallazgos para revisar después:

- `CodeExercise.tsx` guarda con `atlas-code:${id}` sin la lección. `slogdet-lu` y `softmax-vjp` se repiten entre lecciones y comparten almacenamiento. Ver `evidence/code-id-collisions.json`.
- La página de una lección sin contenido también incorpora el botón para marcarla como dominada.
- La importación de progreso comprueba poca estructura antes de persistir los datos.
- El servidor del portátil registró 98 avisos `Invalid hook call` durante las pruebas, aunque las 29 pruebas completadas pasaron. Causa y efecto pendientes; no afirmes una causa sin reproducirla.

La auditoría editorial fue por muestras. Las cifras de longitud y el control estático no sustituyen la revisión matemática, pedagógica y visual de AGENTS.

## Primera sesión en el sobremesa (instrucción histórica)

1. Leer el proyecto y las evidencias e inspeccionar el estado actual con operaciones ligeras de solo lectura.
2. Dar al usuario un resumen breve de lo terminado, lo que está en revisión, los problemas de calidad documentados y las comprobaciones pendientes.
3. Esperar sus instrucciones. La lista de pendientes de este documento es contexto, no una orden de ejecución. No activar el bucle autónomo de producción de AGENTS durante esta sesión de diagnóstico.

Los hilos de autoría conservan la norma de AGENTS sobre Git. La autorización expresa de este traslado permitió publicar esta instantánea privada; no cambia por sí sola el reparto de responsabilidades de los hilos de lecciones.
