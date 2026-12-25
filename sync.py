"""Rebuild the GitHub Pages static PWA bundle inside docs/ from Academic Files.

Usage:
    python sync.py
"""
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
DOCS_DIR = HERE / "docs"
BUILDER = Path(r"C:\Users\Zedric\OneDrive\Personal\Important Documents\Academic Files\AcademicRecord\build.py")


def main() -> int:
    if not BUILDER.exists():
        print(f"ERROR: Could not find builder at {BUILDER}", file=sys.stderr)
        return 1
    cmd = [sys.executable, str(BUILDER), "--publish-dir", str(DOCS_DIR)]
    print("Running:", " ".join(cmd))
    res = subprocess.run(cmd)
    if res.returncode == 0:
        print("\nSync complete. Review changes with `git status` and commit/push when ready.")
    return res.returncode


if __name__ == "__main__":
    raise SystemExit(main())
