"""Text normalization helpers for LLM outputs and outbound emails."""

from __future__ import annotations

import re

_UNICODE_HYPHENS = str.maketrans(
    {
        "\u00ad": "-",  # SOFT HYPHEN
        "\u2010": "-",  # HYPHEN
        "\u2011": "-",  # NON-BREAKING HYPHEN
        "\u2012": "-",  # FIGURE DASH
        "\u2013": "-",  # EN DASH
        "\u2014": "-",  # EM DASH
        "\u2015": "-",  # HORIZONTAL BAR
        "\u2212": "-",  # MINUS SIGN
        "\ufe58": "-",  # SMALL EM DASH
        "\ufe63": "-",  # SMALL HYPHEN-MINUS
        "\uff0d": "-",  # FULLWIDTH HYPHEN-MINUS
        "\u00a0": " ",  # NO-BREAK SPACE
        "\u2007": " ",  # FIGURE SPACE
        "\u2009": " ",  # THIN SPACE
        "\u202f": " ",  # NARROW NO-BREAK SPACE
    }
)


def normalize_text(text: str) -> str:
    """Normalize non-ASCII hyphens/dashes and non-breaking spaces to plain ASCII."""
    cleaned = text.translate(_UNICODE_HYPHENS)
    return re.sub(r"(\d)\s+%", r"\1%", cleaned)
