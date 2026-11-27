"""LeRobot v3 de l01 con imágenes PNG comprimidas hasta el muestreo."""
import io
from pathlib import Path
import numpy as np
import pyarrow.compute as pc
import pyarrow.parquet as pq
from PIL import Image
from p13_pusht import leer_lerobot


def load_episodes(path, image_key):
    root = Path(path)
    info, _, episodes, _ = leer_lerobot(root, imagenes=False)
    metadata = pq.read_table(root / 'meta/episodes/chunk-000/file-000.parquet').to_pylist()
    tables = {}
    for ep, record in zip(episodes, metadata):
        key = (record['data/chunk_index'], record['data/file_index'])
        if key not in tables:
            file = info['data_path'].format(chunk_index=key[0], file_index=key[1])
            tables[key] = pq.read_table(root / file, columns=['episode_index', image_key])
        rows = tables[key].filter(pc.equal(tables[key]['episode_index'], record['episode_index']))
        ep[image_key] = [v['bytes'] for v in rows[image_key].to_pylist()]
        if len(ep[image_key]) != len(ep['action']):
            raise ValueError('La imagen y la acción no están alineadas')
    return info, episodes


def image_at(episode, image_key, t):
    with Image.open(io.BytesIO(episode[image_key][t])) as image:
        return np.asarray(image.convert('RGB')).copy()
