# Adaptación LoRA de SmolVLA

Los tensores de este recurso contienen adaptadores y cabezas ajustadas en una tarea simulada de Push-T con dos metas. Son una modificación del modelo [SmolVLA base de LeRobot](https://huggingface.co/lerobot/smolvla_base), publicado por el equipo de Hugging Face bajo la licencia Apache 2.0. La revisión de partida es `5e8d12a6e2975b0e5e5fce7c8caf47c371d257b6`; el modelo base se descarga por separado y no se incluye en este recurso.

La adaptación de Oryon Learn añade LoRA a proyecciones del experto y ajusta cabezas de estado y acción durante 2000 actualizaciones con demostraciones simuladas. El archivo JSON contiguo identifica el hash del checkpoint original, los archivos de referencia mediante hashes y las estadísticas de normalización; no incluye rutas locales. Véase [la licencia y avisos de LeRobot 0.3.3](./SMOLVLA_LICENSE.txt).
