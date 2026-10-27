# Arranque de la sesión Python en Pyodide (navegador). Define el protocolo de ejecución tipo notebook:
# última expresión mostrada, display(), figuras de matplotlib en orden y tests de ejercicios.
import base64
import io
import linecache
import os
import sys
import traceback
import types

os.environ.setdefault("MPLBACKEND", "AGG")

import warnings  # noqa: E402

# avisos internos de matplotlib en Pyodide que no aportan nada al lector
warnings.filterwarnings("ignore", message=r".*parameter as float was deprecated.*")

_atlas_theme = "light"
_atlas_cell_counter = 0


def _atlas_preimport(src):
    """Importa los módulos de las líneas import/from de nivel superior de una celda, ignorando los fallos.

    Las importaciones quedan en sys.modules: cuando se ejecute la celda, su import es inmediato.
    """
    for line in src.splitlines():
        s = line.strip()
        if line[:1].isspace() or not (s.startswith("import ") or s.startswith("from ")) or s.startswith("from ."):
            continue
        try:
            exec(s, {})
        except BaseException:  # noqa: BLE001 (un import que falla aquí fallará igual, con su error, al ejecutar la celda)
            pass


def _atlas_new_namespace():
    """Espacio de nombres de la lección: un módulo __main__ registrado en sys.modules, como en Jupyter.

    Así pickle encuentra las clases y funciones definidas en las celdas (su __module__ es "__main__").
    """
    mod = types.ModuleType("__main__")
    sys.modules["__main__"] = mod
    return mod.__dict__


def _atlas_emit(kind, payload):
    __atlas_emit_js(kind, payload)  # noqa: F821 (inyectada desde JavaScript)


def _atlas_flush_figures():
    if "matplotlib.pyplot" not in sys.modules:
        return
    import matplotlib.pyplot as plt

    for num in plt.get_fignums():
        fig = plt.figure(num)
        buf = io.BytesIO()
        fig.savefig(buf, format="png", dpi=144, bbox_inches="tight")
        _atlas_emit("image/png", base64.b64encode(buf.getvalue()).decode("ascii"))
    plt.close("all")


def _atlas_prepare_matplotlib():
    if "matplotlib" in sys.modules:
        atlas_apply_style(_atlas_theme)  # noqa: F821 (definida en atlas_style.py)
        import matplotlib.pyplot as plt

        if not getattr(plt.show, "_atlas", False):
            def _show(*args, **kwargs):
                _atlas_flush_figures()

            _show._atlas = True
            plt.show = _show


def display(*objs):
    """Muestra objetos con su representación más rica (HTML, figura o texto)."""
    for obj in objs:
        try:
            import matplotlib.figure

            if isinstance(obj, matplotlib.figure.Figure):
                buf = io.BytesIO()
                obj.savefig(buf, format="png", dpi=144, bbox_inches="tight")
                _atlas_emit("image/png", base64.b64encode(buf.getvalue()).decode("ascii"))
                continue
        except ImportError:
            pass
        html = None
        if hasattr(obj, "_repr_html_"):
            try:
                html = obj._repr_html_()
            except Exception:
                html = None
        if html:
            _atlas_emit("text/html", html)
        else:
            _atlas_emit("text/plain", repr(obj))


def _atlas_format_error(exc):
    tb = traceback.extract_tb(exc.__traceback__)
    frames = [f for f in tb if f.filename.startswith("<celda")]
    lines = []
    for f in frames:
        lines.append(f'  Celda, línea {f.lineno}, en {f.name}\n    {f.line or ""}'.rstrip())
    return {
        "ename": type(exc).__name__,
        "evalue": str(exc),
        "traceback": "\n".join(lines),
    }


async def _atlas_run(src, ns, theme, filename="<celda>"):
    global _atlas_theme, _atlas_cell_counter
    from pyodide.code import eval_code_async

    _atlas_theme = theme
    # nombre único por ejecución y fuente en linecache: inspect.getsource funciona con lo definido en la celda
    _atlas_cell_counter += 1
    filename = f"{filename[:-1]}-{_atlas_cell_counter}>"
    linecache.cache[filename] = (len(src), None, src.splitlines(True), filename)
    _atlas_prepare_matplotlib()
    ns.setdefault("display", display)
    try:
        if "import matplotlib" in src or "from matplotlib" in src:
            import matplotlib  # noqa: F401

            _atlas_prepare_matplotlib()
        result = await eval_code_async(src, ns, filename=filename)
        _atlas_prepare_matplotlib()
        _atlas_flush_figures()
        if result is not None:
            display(result)
        return {"ok": True}
    except BaseException as exc:  # noqa: BLE001 (queremos informar de cualquier error del usuario)
        _atlas_flush_figures()
        return {"ok": False, "error": _atlas_format_error(exc)}


def _atlas_clear_tests(ns):
    for name in [k for k in ns if k.startswith("test_")]:
        del ns[name]


def _atlas_run_tests(ns):
    """Ejecuta las funciones test_* definidas en ns y devuelve el resultado de cada una."""
    results = []
    for name, fn in list(ns.items()):
        if name.startswith("test_") and callable(fn):
            label = (fn.__doc__ or name).strip()
            try:
                fn()
                results.append({"name": label, "ok": True, "message": ""})
            except AssertionError as exc:
                results.append({"name": label, "ok": False, "message": str(exc) or "La comprobación no se cumple."})
            except BaseException as exc:  # noqa: BLE001
                results.append({"name": label, "ok": False, "message": f"{type(exc).__name__}: {exc}"})
    return results
