"""Command-line interface for ``python -m grounded_checker``."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

from .checker import check_answer


def _add_text_option(parser: argparse.ArgumentParser, name: str) -> None:
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument(f"--{name}", help=f"{name.title()} text")
    group.add_argument(f"--{name}-file", type=Path, help=f"Read {name} text from a file")


def _read_value(text: str | None, path: Path | None, label: str) -> str:
    if path is not None:
        try:
            return path.read_text(encoding="utf-8")
        except OSError as error:
            raise SystemExit(f"Cannot read {label} file {path}: {error}") from error
    assert text is not None
    return text


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check answer claims against a reference text.")
    _add_text_option(parser, "reference")
    _add_text_option(parser, "answer")
    parser.add_argument("--format", choices=("text", "json"), default="text", help="Output format (default: text)")
    args = parser.parse_args(argv)

    reference = _read_value(args.reference, args.reference_file, "reference")
    answer = _read_value(args.answer, args.answer_file, "answer")
    results = check_answer(reference, answer)
    if args.format == "json":
        print(json.dumps([result.to_dict() for result in results], indent=2))
        return 0

    if not results:
        print("No claims found.")
        return 0
    for index, result in enumerate(results, start=1):
        print(f"{index}. {result.verdict} ({result.coverage:.0%} content-term coverage): {result.claim}")
        if result.evidence:
            print(f"   Evidence: {result.evidence}")
        print(f"   {result.reason}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
