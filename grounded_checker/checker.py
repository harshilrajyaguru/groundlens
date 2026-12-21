"""A transparent lexical baseline for checking answer claims against a reference.

This module deliberately avoids pretending that word overlap proves entailment.
It reports exact content-word coverage, a short evidence excerpt, and explicit
polarity/number conflicts that it can detect with simple rules.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
import re
from typing import Literal


Verdict = Literal["supported", "partially_supported", "unsupported", "contradicted"]

# Keep quantities, time words, modal verbs, and negation words: they often carry
# the policy detail that an answer can accidentally change.
_STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "then", "of", "to", "in",
    "on", "at", "by", "for", "from", "with", "as", "is", "are", "was", "were",
    "be", "been", "being", "it", "this", "that", "these", "those", "their",
    "its", "they", "them", "he", "she", "you", "your", "we", "our", "who",
    "which", "what", "when", "where", "how", "there", "here", "i", "me", "my",
    "our", "us", "up", "down", "out", "off", "into", "over", "under", "about",
    "also", "very", "such", "than", "because", "while",
}
_TOKEN_RE = re.compile(r"\d+(?:\.\d+)?%?|[a-z]+(?:'[a-z]+)?", re.IGNORECASE)
_SENTENCE_RE = re.compile(r"(?<=[.!?])\s+|;\s*|\n+")
_NEGATIONS = {"no", "not", "never", "without", "cannot", "can't", "won't", "isn't", "aren't", "don't", "doesn't", "didn't", "shouldn't", "wouldn't", "mustn't"}


@dataclass(frozen=True)
class ClaimResult:
    claim: str
    verdict: Verdict
    coverage: float
    evidence: str | None
    reason: str

    def to_dict(self) -> dict[str, object]:
        """Return a JSON-serializable representation."""
        return asdict(self)


def split_claims(answer: str) -> list[str]:
    """Split an answer into sentence-like claims, retaining each claim's text."""
    return [part.strip() for part in _SENTENCE_RE.split(answer.strip()) if part.strip()]


def _tokens(text: str) -> list[str]:
    return [token.lower() for token in _TOKEN_RE.findall(text)]


def _content_tokens(text: str) -> set[str]:
    return {token for token in _tokens(text) if token not in _STOPWORDS}


def _numbers(text: str) -> set[str]:
    return {token for token in _tokens(text) if token[0].isdigit()}


def _is_negative(text: str) -> bool:
    return bool(_content_tokens(text) & _NEGATIONS)


def _reference_candidates(reference: str) -> list[str]:
    sentences = [part.strip() for part in _SENTENCE_RE.split(reference.strip()) if part.strip()]
    # Adjacent pairs allow a claim to draw on a definition followed by its detail.
    pairs = [f"{left} {right}" for left, right in zip(sentences, sentences[1:])]
    return sentences + pairs


def _best_evidence(claim: str, candidates: list[str]) -> tuple[str | None, set[str], float]:
    claim_terms = _content_tokens(claim)
    if not claim_terms or not candidates:
        return None, set(), 0.0

    ranked: list[tuple[float, int, float, str, set[str]]] = []
    for candidate in candidates:
        overlap = claim_terms & _content_tokens(candidate)
        coverage = len(overlap) / len(claim_terms)
        precision = len(overlap) / max(1, len(_content_tokens(candidate)))
        ranked.append((coverage, len(overlap), precision, candidate, overlap))
    coverage, _, _, evidence, overlap = max(ranked, key=lambda item: item[:3])
    if coverage == 0:
        return None, set(), 0.0
    return evidence, overlap, coverage


def _has_number_conflict(claim: str, evidence: str, overlap: set[str]) -> bool:
    claim_numbers = _numbers(claim)
    evidence_numbers = _numbers(evidence)
    # A one-for-one mismatch is a useful, conservative signal (e.g. 60 vs 30 days).
    # More complex quantity comparisons are left for a semantic checker.
    topical_overlap = overlap - claim_numbers
    return (
        len(claim_numbers) == 1
        and len(evidence_numbers) == 1
        and claim_numbers != evidence_numbers
        and len(topical_overlap) >= 2
    )


def check_answer(reference: str, answer: str) -> list[ClaimResult]:
    """Classify each sentence-like answer claim against the reference text.

    Coverage is the fraction of unique non-stopword claim tokens found in the
    best-matching reference sentence or adjacent sentence pair. Exact full
    coverage earns ``supported``; at least two matched terms and 35% coverage
    earns ``partially_supported``. Low overlap is ``unsupported``. Clear number
    and polarity changes are ``contradicted`` when the claim otherwise matches.
    """
    candidates = _reference_candidates(reference)
    results: list[ClaimResult] = []
    for claim in split_claims(answer):
        evidence, overlap, coverage = _best_evidence(claim, candidates)
        claim_terms = _content_tokens(claim)

        if evidence and len(overlap) >= 2:
            if _has_number_conflict(claim, evidence, overlap):
                results.append(ClaimResult(claim, "contradicted", coverage, evidence,
                                           "The claim changes the single quantity in the closest matching reference passage."))
                continue
            topical_terms = overlap - _NEGATIONS
            if len(topical_terms) >= 2 and _is_negative(claim) != _is_negative(evidence):
                results.append(ClaimResult(claim, "contradicted", coverage, evidence,
                                           "The claim reverses the reference passage's positive or negative wording."))
                continue

        if claim_terms and coverage == 1.0:
            verdict: Verdict = "supported"
            reason = "Every content term in the claim appears in the closest matching reference passage."
        elif len(overlap) >= 2 and coverage >= 0.35:
            verdict = "partially_supported"
            reason = f"The passage matches {len(overlap)} of {len(claim_terms)} content terms; other claim details are not established there."
        else:
            verdict = "unsupported"
            reason = "The reference provides too little matching content to support this claim."

        results.append(ClaimResult(claim, verdict, coverage, evidence, reason))
    return results
