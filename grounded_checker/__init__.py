"""Small, deterministic answer-to-reference checker."""

from .checker import ClaimResult, check_answer, split_claims

__all__ = ["ClaimResult", "check_answer", "split_claims"]
