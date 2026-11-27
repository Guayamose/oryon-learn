# Laboratorio SAE

Esta carpeta contiene el código del experimento descrito en p11-l06: GPT-2 small publicado y WikiText-103, no el checkpoint de p06. Las revisiones y los hashes de los archivos se comprueban en los programas.

Coloca todos los archivos de esta carpeta en un mismo directorio. El entorno necesita Python, PyTorch, NumPy, PyArrow, requests, transformers, huggingface_hub y safetensors. Desde ese directorio ejecuta:

```sh
python wikitext.py
python extract.py
python train.py
python prepare.py
python interpret-server.py explain
python interpret-server.py real
python interpret-server.py shuffled
python interpret-server.py assemble
```

El primer programa descarga y verifica los parquets. El segundo tokeniza 20.000.000 tokens de entrenamiento y 99.968 de validación y extrae el residual de la capa 6. Los residuales de entrenamiento ocupan 30.720.000.000 bytes. El tercero entrena ocho configuraciones secuencialmente y evalúa la pérdida del GPT al sustituir el residual. prepare.py selecciona 100 latentes y guarda ejemplos y pares retenidos sin cargar el intérprete. Las cuatro últimas órdenes usan un servidor local llama.cpp con Qwen2.5-7B-Instruct-GGUF Q4_K_M, revisión bb5d59e06d9551d752d08b292a50eb208b07ab1f, para generar explicaciones y comparar 800 decisiones reales con otras 800 usando explicaciones desplazadas.

Las rutas predeterminadas son `p11-sae-data` y `p11-sae`, relativas al directorio de trabajo. Las variables `P11_SAE_DATA` y `P11_SAE_ROOT` permiten cambiarlas. Los checkpoints identificados por hash permiten reanudar una interrupción sin alterar el orden ni el número de tokens. `P11_SAE_QUICK=1` es una prueba de funcionamiento pequeña: no reproduce los resultados de la campaña completa.

La preparación rápida contiene tres latentes; el protocolo de servidor exige los cien de la ejecución completa y no acepta esa preparación reducida.

El entrenamiento usa una variante educativa de TopK y AuxK con reinicio de latentes; no es una reproducción exacta del entrenamiento de Gao y colaboradores. La documentación de la lección explica sus diferencias y los límites del evaluador automático.

El servidor se consulta en http://127.0.0.1:11441 o en la dirección indicada por P11_LLM_BASE. Debe servir el modelo indicado y ofrecer /apply-template, /completion y /v1/models. Verifica los dos archivos GGUF antes de iniciarlo: sus SHA-256 son dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db y 539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a. El identificador que devuelve el servidor se comprueba, pero no demuestra por sí solo el hash de sus pesos. Cada fase admite --start y --end para dividir el trabajo en rangos de latentes; los archivos atómicos permiten reanudarlo. Primero deben existir las 100 explicaciones antes de puntuar.

La ejecución de referencia usó llama.cpp b9354. Con los dos fragmentos GGUF en la misma carpeta, un ejemplo de arranque es `llama-server -m qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf --host 127.0.0.1 --port 11441 --ctx-size 8192 --n-gpu-layers 99`. Ajusta las capas en GPU al hardware disponible; la documentación oficial del servidor está en https://github.com/ggml-org/llama.cpp/tree/master/tools/server.

El protocolo de referencia v2 permite hasta 128 tokens por explicación y registra la razón de parada. Cada decisión se restringe por gramática a A o B, sin muestreo estocástico. Se consultan las 50 logprobabilidades más altas; si falta una opción, una consulta forzada recupera la logprobabilidad original de ese token. Se guardan y contrastan ambas, así como las consultas de respaldo. La comparación permutada desplaza las descripciones una posición cíclica y conserva las mismas parejas.

interpret.py también contiene un protocolo alternativo para Qwen2.5-0.5B-Instruct; no produce la misma condición que el servidor 7B y no se debe mezclar con ella.
