"""Startpunkt: `python -m pixelklar` (Oberfläche) oder `python -m pixelklar --cli …`."""

import sys


def main() -> int:
    if "--cli" in sys.argv:
        from .cli import main as cli_main

        argv = [a for a in sys.argv[1:] if a != "--cli"]
        return cli_main(argv)
    from .ui.app import run

    return run(sys.argv)


if __name__ == "__main__":
    sys.exit(main())
