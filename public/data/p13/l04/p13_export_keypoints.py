"""Exporta fotogramas y puntos del primer checkpoint visual para la figura de p13-l04.

Ejecutar: python p13_export_keypoints.py CHECKPOINT DIRECTORIO_SALIDA
La semilla 20000 está en la prueba final; no modifica ni reentrena el modelo.
"""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from p13_vision import Visuomotora, tarea_con_dos_camaras, imagenes, softmax_espacial

checkpoint, destination = map(Path, sys.argv[1:3])
destination.mkdir(parents=True, exist_ok=True)
# El exportador es CPU: una representación no debe ocupar la GPU de entrenamiento.
device = torch.device('cpu')
saved = torch.load(checkpoint, map_location='cpu', weights_only=False)
net = Visuomotora(pretrained=False).to(device)
net.load_state_dict(saved['state_dict'])
net.eval()
pm, ps, am, ast = saved['stats']
task = tarea_con_dos_camaras()
task.reiniciar(20000)
frames = []
with torch.no_grad():
    for t in range(300):
        obs = task.observar(False)
        images = imagenes(task)
        image = np.transpose(images, (0, 3, 1, 2)).copy()
        pixels = torch.as_tensor(image[None], dtype=torch.uint8, device=device)
        proprio = torch.as_tensor(((obs['observation.state']-pm)/ps)[None], dtype=torch.float32, device=device)
        if t % 10 == 0:
            x = pixels.reshape(2, 3, 96, 96).float()/255.
            features = net.encoder((x-net.mean)/net.std)
            points = softmax_espacial(features).cpu().numpy()
            urls = []
            for camera, frame in enumerate(images):
                name = f'frame-{t:03d}-{camera}.png'
                Image.fromarray(frame).save(destination/name)
                urls.append('/data/p13/l04/keypoints/'+name)
            frames.append({'step': t, 'images': urls, 'points': points.tolist()})
        action = net(pixels, proprio).cpu().numpy()[0]*ast+am
        _, _, success, done = task.actuar(action)
        if done:
            break
if task.env.renderer is not None:
    task.env.renderer.close()
# Elegimos canales que más se desplazan en cámara superior; no son etiquetas semánticas.
all_points = np.asarray([f['points'] for f in frames])
variance = all_points[:, 0, :, :].var(axis=0).sum(axis=1)
channels = np.argsort(variance)[-3:][::-1].tolist()
for frame in frames:
    frame['points'] = [[frame['points'][camera][c] for c in channels] for camera in range(2)]
result = {'seed': 20000, 'checkpoint_seed': saved['seed'], 'crop': saved['augment'],
          'channels': channels, 'success': bool(success), 'frames': frames}
(destination/'episode.json').write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
print('fotogramas', len(frames), 'canales', channels, 'éxito', bool(success))
