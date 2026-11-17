# Cómo se trabaja en Oryon Learn

## Producción detenida tras terminar las 41 revisiones

2026-11-17: las 41 revisiones del alcance de cierre están completas, sus autores han terminado y las comprobaciones globales finales han pasado. Producción detenida: no iniciar más lecciones, campañas ni auditorías. Conservar el servidor compartido 4321 activo. Una nueva tarea requiere una nueva instrucción del usuario; no reanudar el encargo anterior de 394 IDs por iniciativa propia. El cierre confirmado está versionado en `docs/production/cierre-2026-11-17.md` y su detalle en el JSON contiguo. Las evidencias completas de esta máquina están en `.reports/codex/production20/closure41/final-review.json`.

## Encargo de cierre de las 41 (histórico)

2026-11-17: el usuario ha aclarado que hay que TERMINAR las 41 lecciones que permanecen en revisión y solo después parar. La parada anterior fue una interpretación equivocada del coordinador. Se reanuda únicamente ese alcance, incluidas implementaciones, experimentos y verificaciones necesarias; no abrir los 111 IDs sin empezar ni el borrador ajeno a ese conjunto. El reparto exclusivo de cierre y las instrucciones vigentes están en `.reports/codex/production20/closure41/`. Las asignaciones anteriores se conservan como historial; los responsables actuales de esos 41 IDs figuran en el nuevo manifiesto. No ejecutar Git, detener el servidor compartido ni restaurar guardianes. Los resultados negativos válidos no son por sí solos un motivo para impedir el cierre; el diseño mínimo y la honestidad de las afirmaciones sí son obligatorios.

Repositorio: `C:\Users\Rafa Pradillo\Desktop\oryon-learn`. Oryon Learn es una plataforma web personal de aprendizaje (Astro + React + MDX + KaTeX + Pyodide) con un temario de 969 lecciones en 7 áreas: matemáticas, ML, deep learning, LLMs, RL, finanzas cuantitativas, simulación, seguridad, investigación y 14 proyectos finales. El lector es un único usuario técnico con base universitaria sólida en matemáticas que quiere llegar a nivel especialista y construir cosas reales (su propio GPT, AlphaZero, un motor de backtesting). El listón de calidad es el de Distill.pub y Brilliant: rigor total, intuición visual primero, interactivos que enseñan de verdad y ejercicios exigentes.

El trabajo de cada hilo: escribir lecciones completas (MDX + interactivos en React) del área que le han encargado y revisarlas con ojo independiente hasta dejarlas publicables, una tras otra, sin parar ni preguntar entre lecciones hasta terminar el área.

## Reparto original de producción (histórico)

Por encargo explícito del usuario, el reparto anterior de tres hilos queda sustituido para los 394 IDs de `.reports/codex/production20/assignments.json`. Sus responsables exclusivos son `autor01` a `autor20`, coordinados en el chat `01a1e711-6480-7323-913d-e4e5efc2a0e0`. Consulta el mapa por lección en `scripts/production/claims.json` (`_production20.lessonOwners`) y las instrucciones en `.reports/codex/production20/INSTRUCTIONS.md`. Los autores siguen su lista explícita, no reservan módulos automáticamente ni crean subagentes. Las lecciones ya completas se conservan. El coordinador puede actualizar reservas e instrucciones y coordinar los cambios de infraestructura necesarios; las mejoras opcionales quedan fuera del encargo.

## Reparto anterior (histórico)

Trabajan a la vez tres hilos de Codex y Claude, cada uno en su área:

| Quién | Área | Temas |
|---|---|---|
| Hilo de Deep Learning | Deep Learning | m15, m16, m17, m18, m21, m31 |
| Hilo de cuant y causalidad | Procesos estocásticos, cuant y causalidad | m26, m27, m28, m29, p02, p03 |
| Hilo de grandes modelos | Grandes modelos, agentes y refuerzo | m19, m20, m22, m23, m24, m25, m30, p04, p08 |
| Claude | Matemáticas, Machine Learning y proyectos finales | el resto |

El reparto está en `scripts/production/claims.json`. Nunca crees ni modifiques lecciones de otra área.

## Dónde está cada cosa

- Diseño de cada tema y de sus lecciones: `src/content/modules/<mNN-slug>.json` (o `<pNN-slug>.json`). Cada lección tiene `id`, `order`, `slug`, objetivos, recorrido, interactivos, laboratorios, ejercicios y errores típicos: ese diseño es el mínimo que hay que cubrir.
- Lección: `src/content/lessons/<mNN>/l<NN>-<slug>.mdx`. Interactivos: `src/widgets/<mNN>/l<NN>/`. En el servidor: `/<mNN>-<slug-del-tema>/<NN>-<slug>/`.
- Una lección está pendiente si su MDX no existe o su `status` no es `completa`. Las que estén en `borrador` o `revision` son trabajo interrumpido: termínalas antes de empezar otra. Si te cortan a mitad (límite de uso, reinicio), continúa desde lo que hay en disco, no empieces de cero.
- Orden: los temas en el orden del encargo y, dentro de cada tema, las lecciones por su número. `node scripts/production/next-batch.mjs --status` da el estado de todo el temario.
- Los temas de los que depende el tuyo pueden no estar escritos todavía. Sus diseños sí existen: enlaza a sus conceptos con `<Ref>` igualmente.

## Convivencia

- **No ejecutes git** (ni add, ni commit, ni checkout, ni stash). Claude comprueba y hace commit de las lecciones terminadas.
- Solo escribes en el MDX de tu lección, la carpeta de widgets de tu lección y `.reports/codex/`. No modifiques el kit (`src/widgets/kit`), `src/components`, `src/lib`, `scripts`, `docs`, este fichero ni la configuración. Si el kit tiene un fallo o le falta algo, impleméntalo dentro de la carpeta de tu lección y anótalo en `.reports/codex/kit-issues.md` (fecha, lección, problema, propuesta).
- El servidor de desarrollo es compartido: `http://localhost:4321`. Antes de usarlo, comprueba que responde. Si no responde, arráncalo una sola vez en segundo plano (`npm run dev`, con la salida en `.reports/dev-codex.log`) y espera a que esté listo. Nunca lo pares.
- Si una captura falla con «Execution context was destroyed» o `ERR_ABORTED`, es una recarga del servidor por cambios de otro hilo: repítela.

## Uso de recursos

El usuario ha eliminado los límites de RAM, tiempo y concurrencia que se usaban en el equipo anterior. Ejecuta las comprobaciones y experimentos adecuados para el trabajo, sin obligación de pasar por un guardián ni turno de GPU. `check-lesson.mjs --local` mantiene compatibilidad con su ejecutor habitual.

- No dejes procesos de Python vivos. Nunca mates procesos que no hayas lanzado tú.
- La GPU y la CPU pueden compartirse: los tiempos que midas varían. No cites como hechos tiempos exactos medidos aquí; cita cocientes o tendencias robustas.
- Guarda los ficheros temporales en `.reports/codex/<id-de-la-lección>/` y los modelos en la caché común de Hugging Face. La lección nunca puede depender de ficheros de `.reports/`: lo que necesite el lector lo generan sus celdas o va dentro de su carpeta de widgets.

## Listón: lo que falló en el piloto

La revisión independiente de las dos primeras lecciones de Codex (p14-l01 y l02) concluyó que eran correctas pero claramente inferiores a las de referencia. Mira cómo quedó `src/content/lessons/p14/l01-leer-y-planificar.mdx` tras la revisión y no repitas esto:

- **Prosa genérica, sin datos concretos.** Cada afirmación sobre un paper o un método lleva sus números (exponentes, tablas, presupuestos, resultados) extraídos de la fuente y comprobados en ella.
- **Secciones del diseño sin cubrir.** El diseño del JSON es el mínimo: cada objetivo, cada paso del recorrido y cada laboratorio tienen su sección. Repásalo punto por punto antes de terminar.
- **Interactivos pobres.** Una tabla no es un interactivo: tiene que ser una visualización que el lector manipula y en la que descubre algo (mira `EigenHunt.tsx` o `GridTransformer.tsx`). Puedes y debes añadir más interactivos y ejercicios de los que pide el diseño si enseñan algo: no hay límite.
- **Ejercicios mecánicos.** Deben exigir razonar, con distractores plausibles y una nota por opción que explique el error.
- **Afirmaciones sin contrastar con la literatura.** Si explicas por qué dos resultados difieren, cita lo que dicen los trabajos que lo estudian, no una explicación plausible.
- La extensión no es un objetivo: la marca el diseño. Lo que cuenta es cubrir cada punto con rigor y sin relleno.

**Regla más importante: nunca inventes datos ni resultados.** En p14-l04 y l05 el laboratorio no producía el resultado que pide el diseño y la lección lo tapó con un «control sintético» y con interactivos alimentados con números inventados. Eso es inaceptable:

- Los datos de un interactivo salen del laboratorio de la lección (ejecútalo y guarda su salida) o de un modelo explícito y comprobable que el texto describe. Nunca de números elegidos para que la figura quede bien.
- Si un experimento no da el resultado esperado, el trabajo es arreglar el experimento (datos separados de entrenamiento y evaluación, compromiso real, rango adecuado, más ejecuciones) hasta que lo dé, o explicar con datos por qué no se puede. Un control sintético puede acompañar al resultado real, nunca sustituirlo.
- Antes de poner `completa`, comprueba que cada cifra del texto y de los widgets aparece en la salida de una celda o en una fuente citada.
- Si una lección usa datos, código o resultados de otra lección, léelos de la versión actual de esa lección (su MDX y sus celdas), nunca de ficheros sueltos en `.reports/` ni de lo que recuerdes.

**Comprueba los laboratorios con el alcance adecuado.** La lección entrega el laboratorio completo, a tamaño real, para que el lector pueda ejecutarlo cuando estudie:

- Verifica el laboratorio de principio a fin. Puedes usar una ejecución corta para comprobar el flujo o una completa cuando sea necesaria; identifica el alcance de cada resultado.
- Los datos de los interactivos salen de una ejecución documentada, de un modelo explícito y comprobable o de resultados publicados citados con su fuente. Nunca de números inventados.
- Lo que el lector debería obtener con el entrenamiento completo se indica con las cifras de los papers o implementaciones de referencia, citadas, nunca como si lo hubieras medido tú.
- Si la lección necesita el resultado de otra (un checkpoint, un modelo entrenado), el laboratorio lo carga del paso anterior; para verificar, utiliza un resultado adecuado y documenta su alcance.
- No des por comprobado un entrenamiento completo o un benchmark que no se haya ejecutado: explica el alcance de la validación y cualquier pendiente real.

Antes de poner `completa`, compárala con la lección de referencia: si no encajaría a su lado, no está terminada.

## Bucle de trabajo

Repite para cada lección de tu área:

1. Coge la siguiente lección pendiente de tu área en orden (las de `borrador` o `revision`, primero).
2. **Fase A: autor.** Sigue la sección «Autor».
3. **Fase B: revisor independiente.** Cuando el autor termina, cambia de papel: revisa como si la lección la hubiera escrito otra persona y desconfía de ella. Sigue la sección «Revisor».
4. Solo si todo pasa, pon `status: completa` en el frontmatter. Si queda algo que no puedes resolver, deja `status: revision`, explícalo en el registro y sigue con la siguiente.
5. Añade una entrada **al final** de `.reports/codex/log.md` (nunca lo reescribas ni lo reformatees: lo comparten todos los hilos; ábrelo en modo añadir), empezando por el nombre de tu área: fecha y hora, id, palabras, interactivos, ejercicios, problemas encontrados en la revisión (cuántos y los dos más graves) y lo que quede pendiente.
6. Vuelve al paso 1. Cuando no quede ninguna lección pendiente en tu área, para y dilo.

## Autor

Lee primero, una vez: `docs/AUTHOR_BRIEF.md` (la ficha operativa, contiene todo lo necesario) y `docs/NOTATION.md`. Después lee entera UNA de las lecciones de referencia que indica la ficha y dos de sus widgets, e imita su estructura, densidad y patrones. Consulta `docs/CONTENT_GUIDE.md` y `docs/WIDGET_KIT.md` solo para detalles concretos. Lee el diseño de tu lección en el JSON del tema (la entrada con su `id`) y, como contexto, los títulos y conceptos del resto del tema. Mira también una o dos lecciones ya terminadas del tema, si existen, para mantener la continuidad.

Entregables: el MDX con frontmatter `lesson: <id>` y `status: revision`, y todos los interactivos del diseño en la carpeta de widgets (un `.tsx` por interactivo, utilidades en `lib.ts`).

Proceso:

a) Planifica el arco completo y cada interactivo: qué pregunta responde, qué manipula el lector, qué descubre, qué lecturas en vivo muestra.
b) Escribe widgets y MDX. Profundidad de especialista, rigor total (hipótesis completas, demostraciones de verdad), intuición visual primero, código desde cero y después con librerías, ejercicios exigentes con feedback por opción. La extensión la marca el diseño, sin relleno.
c) `node scripts/qa/check-lesson.mjs <id>` (añade `--local` si hay celdas `runtime=local`) hasta 0 errores. Con `--no-shots --show-output` ves lo que imprime cada celda.
d) Revisa las capturas de cada figura en claro y oscuro: `node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K"` (K desde 0) y lo mismo con `--theme dark`; y la de móvil, `--width 390 --height 844`. Las capturas quedan en `.reports/shots/`: ábrelas y míralas de verdad. Corrige solapes, textos cortados y proporciones.
e) Verifica con Python (`.venv\Scripts\python.exe`: numpy, scipy, sympy, pandas, scikit-learn, matplotlib, torch con CUDA) las respuestas de los ejercicios y cada cifra que afirma el texto.

## Revisor

Claude revisará algunas lecciones de cada tema cuando lo termines, pero **tu revisión es la que cuenta**: lo que no detectes aquí llega tal cual a la plataforma. En la prueba, la revisión independiente encontró de 8 a 16 problemas reales por lección después de la propia revisión del autor, y datos inventados en 2 de 5. Por eso, además de las tres miradas de abajo, haz siempre esto:

- Ejecuta de nuevo todas las celdas con `node scripts/qa/check-lesson.mjs <id> --no-shots --show-output` (y `--local` si hay celdas locales) y comprueba, una por una, que **cada cifra del texto, de los ejercicios y de los widgets** aparece en esa salida o en una fuente citada. Si no aparece, es un error.
- Para cada interactivo, escribe en el registro de dónde salen sus datos (qué celda o qué modelo). Si la respuesta es «los elegí yo», rehazlo.
- Para cada afirmación sobre un paper, comprueba la cifra en la fuente (abstract, tabla o figura), no de memoria.
- Repasa el diseño del JSON punto por punto y confirma que cada objetivo, paso del recorrido, interactivo, laboratorio, ejercicio y error típico está cubierto.

Relee la lección desde el principio con tres miradas, en este orden, y corrige tú mismo cada problema real:

1. **Matemáticas (implacable, nivel catedrático):** definiciones, hipótesis de los teoremas, cada paso de demostraciones y derivaciones, signos, índices, dimensiones, afirmaciones factuales e históricas, respuestas de los ejercicios numéricos (recalcúlalas con Python, sin fiarte de lo que hay escrito), opciones y notas de los tests, pasos de las demostraciones guiadas, soluciones y tests de los ejercicios de código, y que lo que dibujan los widgets sea correcto (lee su código).
2. **Pedagogía:** cobertura completa del diseño (objetivos, conceptos, recorrido, interactivos, laboratorios, ejercicios, errores típicos), profundidad de especialista, claridad, intuición antes del formalismo, ejercicios que no regalan la respuesta, sin relleno.
3. **Visual e interacción:** capturas de cada figura en claro, oscuro y a 390 px; busca solapes, textos cortados, colores que no coinciden con el texto, leyendas que faltan, estados iniciales poco instructivos y desbordes. Prueba los controles: el estado tras mover un deslizador o cambiar de modo también debe ser correcto.

Errores que la revisión de Claude encuentra a menudo y que debes buscar expresamente: enunciados matemáticos falsos o sin una hipótesis necesaria, cifras del texto que no coinciden con lo que calculan las celdas, interactivos que contradicen el texto, ejercicios cuya respuesta se adelanta en el enunciado, notas de opciones incorrectas y afirmaciones de rendimiento falsas en Pyodide.

Termina con `node scripts/qa/check-lesson.mjs <id>` (con `--local` si procede) en 0 errores. Revisa cada aviso: el de menos interactivos o ejercicios que el diseño obliga a completarlos; el de texto corto obliga a comprobar que cubres todo el diseño con la profundidad necesaria, no a rellenar. Mejor breve y completo que largo.

## Reglas que no se negocian

- Español correcto con tildes. Al lector se le habla de tú; nunca «el usuario». **Prohibido el guion largo y el semilargo** (U+2014 y U+2013) en cualquier texto, también en comentarios y widgets.
- Dentro de `{...}` en MDX, toda cadena con `\` va en ``String.raw`...` ``. El LaTeX se edita solo con tu herramienta de edición de ficheros, nunca con la shell (sed, echo, heredoc).
- Las celdas `python run` se ejecutan en Pyodide real (sin BLAS, un hilo): menos de 5 s cada una, y las afirmaciones de rendimiento deben ser ciertas allí.
- Sin `Math.random()` en widgets (usa `rng(seed)` del kit). Colores solo con tokens. Del kit, usa `useWidth`, `useNarrow`, `r2` y los formateadores (`num`, `pct`, `fmtTime`, `fmtBytes`, `fmtCount`) en lugar de copiarlos.
- Nada de afirmaciones sin comprobar: ni cifras, ni referencias, ni hechos históricos inventados.
- Temas de seguridad: enfoque defensivo. Explica el mecanismo de forma conceptual, cómo se detecta y cómo se mitiga. No escribas cargas funcionales ni código de explotación; si hace falta una demostración, que sea inocua (por ejemplo, un `print`).
- En Windows, al escribir ficheros de texto desde Python pasa siempre `encoding="utf-8"`.
