#!/usr/bin/env python3
"""Recuento de los 300 diseños desde docs/design/INTEGRATION_MAP.md.

El mapa manda sobre el estado; PENDIENTE_2026-12-14.md solo da la clase de lo
que falta (Solo diseño, Falta una parte, Función nueva, Decisión).

Uso:
  python3 scripts/design/map-status.py            # recuento por estado y por clase
  python3 scripts/design/map-status.py --list     # además, los números pendientes por clase
  python3 scripts/design/map-status.py --check 041 061   # estado de pantallas concretas

Las olas escriben en el mapa, en PENDIENTE y en el ledger la cifra que imprime
este script, nunca una contada a mano.
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAP = ROOT / "docs/design/INTEGRATION_MAP.md"
PEND = ROOT / "docs/design/PENDIENTE_2026-12-14.md"
ROW = re.compile(r"^\| (\d{3}) ")


def rows(path):
    out = {}
    if not path.exists():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        if ROW.match(line):
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            out[cells[0]] = cells
    return out


def pending_class(cell):
    c = cell.replace("*", "")
    for key in ("Solo diseño", "Falta una parte", "Función nueva", "Decisión"):
        if c.startswith(key):
            return key
    return "Sin clase en PENDIENTE"


def main(argv):
    m = rows(MAP)
    p = rows(PEND)
    if len(m) != 300:
        print(f"AVISO: el mapa tiene {len(m)} filas de pantalla, no 300")
    if "--check" in argv:
        for n in argv[argv.index("--check") + 1:]:
            r = m.get(n)
            print(n, (r[1] + " | " + r[-1]) if r else "no está en el mapa")
        return 0
    by_state = defaultdict(list)
    for n, r in sorted(m.items()):
        by_state[r[-1]].append(n)
    print("Estado en el mapa:")
    for s, ns in sorted(by_state.items(), key=lambda kv: -len(kv[1])):
        print(f"  {s}: {len(ns)}")
    remaining = by_state.get("Diseñado", []) + by_state.get("Base lista", [])
    by_class = defaultdict(list)
    for n in sorted(remaining):
        by_class[pending_class(p[n][2]) if n in p and len(p[n]) > 2 else "Sin clase en PENDIENTE"].append(n)
    print(f"Por integrar ({len(remaining)}), por clase de PENDIENTE:")
    for c, ns in sorted(by_class.items(), key=lambda kv: -len(kv[1])):
        print(f"  {c}: {len(ns)}")
        if "--list" in argv:
            print("    " + " ".join(ns))
    if "--list" in argv and by_state.get("Bloqueado por decisión"):
        print("  Bloqueado por decisión: " + " ".join(by_state["Bloqueado por decisión"]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
