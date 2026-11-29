# Estilo de matplotlib de Oryon Learn: misma paleta validada y tintas que la interfaz, en claro y oscuro.
# Se ejecuta tanto en Pyodide como en el kernel local antes del código del usuario.

ATLAS_THEMES = {
    "light": {
        "cycle": ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"],
        "ink": "#0b0b0b",
        "ink2": "#52514e",
        "grid": "#e1e0d9",
        "axis": "#c3c2b7",
        "surface": "#fcfcfb",
    },
    "dark": {
        "cycle": ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"],
        "ink": "#f0efec",
        "ink2": "#c3c2b7",
        "grid": "#2c2c2a",
        "axis": "#383835",
        "surface": "#1a1a19",
    },
}


def atlas_apply_style(theme="light"):
    import matplotlib as mpl
    from cycler import cycler

    t = ATLAS_THEMES.get(theme, ATLAS_THEMES["light"])
    mpl.rcParams.update(
        {
            "figure.facecolor": t["surface"],
            "axes.facecolor": t["surface"],
            "savefig.facecolor": t["surface"],
            "figure.figsize": (7.0, 4.2),
            "figure.dpi": 110,
            "axes.edgecolor": t["axis"],
            "axes.labelcolor": t["ink2"],
            "axes.titlecolor": t["ink"],
            "axes.titleweight": "semibold",
            "axes.titlesize": 12,
            "axes.labelsize": 10.5,
            "axes.grid": True,
            "axes.axisbelow": True,
            "axes.spines.top": False,
            "axes.spines.right": False,
            "axes.prop_cycle": cycler(color=t["cycle"]),
            "grid.color": t["grid"],
            "grid.linewidth": 0.8,
            "grid.linestyle": "-",
            "xtick.color": t["ink2"],
            "ytick.color": t["ink2"],
            "xtick.labelsize": 9.5,
            "ytick.labelsize": 9.5,
            "text.color": t["ink"],
            "legend.frameon": False,
            "legend.fontsize": 9.5,
            "lines.linewidth": 2.0,
            "lines.solid_capstyle": "round",
            "lines.markersize": 6,
            "patch.edgecolor": t["surface"],
            "image.cmap": "Blues" if theme == "light" else "Blues_r",
            "font.family": "sans-serif",
            "font.sans-serif": ["Inter", "DejaVu Sans", "Arial", "sans-serif"],
            "mathtext.fontset": "cm",
        }
    )
