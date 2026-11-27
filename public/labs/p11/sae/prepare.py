"""Prepara ejemplos y pares sin cargar el intérprete."""
import os,runpy
from pathlib import Path
os.environ['P11_FEATURE_PREP_ONLY']='1'
runpy.run_path(str(Path(__file__).with_name('interpret.py')),run_name='__main__')
