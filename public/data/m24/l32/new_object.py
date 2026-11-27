"""Nueva geometría en L para prueba OOD; solo un tipo de objeto por proceso.

Se mueve el pie de la T a la derecha en objeto y metas. La rejilla y la
cobertura se actualizan a la misma geometría; las órdenes nombran la L, por lo
que esta condición cambia forma y lenguaje simultáneamente.
"""
import numpy as np
import p13_pusht as base
from language_tasks import INSTRUCTIONS

_applied=False

def install_l_object():
 global _applied
 if _applied:raise RuntimeError('Instala la geometría una sola vez por proceso')
 old='pos="0 0.075 0"';new='pos="0.045 0.075 0"'
 if base.PUSHT_XML.count(old)!=3:raise ValueError('Se esperaban dos metas y un objeto')
 base.PUSHT_XML=base.PUSHT_XML.replace(old,new)
 base.CAJAS[1,0]+=.045;base.VERTICES[4:,0]+=.045;base.CONTORNO[3:7,0]+=.045
 base.REJILLA=base._rejilla()
 INSTRUCTIONS['azul']='Empuja la pieza en forma de L hasta la meta azul'
 INSTRUCTIONS['naranja']='Empuja la pieza en forma de L hasta la meta naranja'
 _applied=True
