"""Compone mapas ya medidos en mosaicos de cuatro columnas, sin alterar los valores."""
import math
from pathlib import Path
from PIL import Image

folder = Path('src/widgets/m19/l22/compression-images')
for f in (4, 8, 16):
    for c in (4, 8, 16):
        for sample in range(3):
            atlas = Image.new('L', (128, 32 * math.ceil(c / 4)))
            for channel in range(c):
                with Image.open(folder / f'f{f}-c{c}-s{sample}-z{channel}.png') as tile:
                    atlas.paste(tile.resize((32, 32), Image.Resampling.NEAREST),
                                ((channel % 4) * 32, (channel // 4) * 32))
            atlas.save(folder / f'f{f}-c{c}-s{sample}-atlas.png')
for sample in range(3):
    path = folder / f'sdvae-s{sample}-z0.png'
    if path.exists():
        atlas = Image.new('L', (128, 32))
        for channel in range(4):
            with Image.open(folder / f'sdvae-s{sample}-z{channel}.png') as tile:
                atlas.paste(tile.resize((32, 32), Image.Resampling.NEAREST), (channel * 32, 0))
        atlas.save(folder / f'sdvae-s{sample}-atlas.png')
