"""Vistas de referencia y actual; la referencia no contiene la pieza móvil."""
import mujoco
import numpy as np
from PIL import Image,ImageDraw,ImageFont

def paired_view(task,renderer):
    ids=[mujoco.mj_name2id(task.env.model,mujoco.mjtObj.mjOBJ_GEOM,n) for n in ('barra','pie')]
    if min(ids)<0:raise ValueError('Geometrías de pieza no encontradas')
    rgba=task.env.model.geom_rgba[ids].copy()
    try:
        task.env.model.geom_rgba[ids,3]=0
        renderer.update_scene(task.env.data,camera='arriba');reference=np.flipud(renderer.render()).copy()
    finally:task.env.model.geom_rgba[ids]=rgba
    renderer.update_scene(task.env.data,camera='arriba');current=np.flipud(renderer.render()).copy()
    h,w=current.shape[:2]
    if h!=w:raise ValueError('La cámara debe ser cuadrada')
    # Lienzo cuadrado: el processor 512x512 conserva la geometría de ambos paneles.
    top=h//2;canvas=Image.new('RGB',(2*w,2*h),'white')
    canvas.paste(Image.fromarray(reference),(0,top));canvas.paste(Image.fromarray(current),(w,top))
    draw=ImageDraw.Draw(canvas);font=ImageFont.load_default(size=24)
    draw.text((4,top-32),'REFERENCE',fill='black',font=font);draw.text((w+4,top-32),'CURRENT',fill='black',font=font)
    return canvas
