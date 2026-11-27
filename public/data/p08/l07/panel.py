"""Combina el manifiesto y el historial de una ejecución para el panel GRPO."""
import argparse
import json
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('directorio', type=Path, help='Directorio de una ejecución GRPO')
args = parser.parse_args()
manifest = json.loads((args.directorio / 'manifest.json').read_text(encoding='utf-8'))
history = json.loads((args.directorio / 'history.json').read_text(encoding='utf-8'))
if not history:
    raise ValueError('La ejecución no tiene pasos registrados')
output = args.directorio / 'panel.json'
output.write_text(json.dumps({'manifest': manifest, 'history': history}, ensure_ascii=False), encoding='utf-8')
print('Archivo para el panel:', output)
