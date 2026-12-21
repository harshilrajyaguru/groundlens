from pathlib import Path
import json
import subprocess
import sys
import unittest

from grounded_checker import check_answer, split_claims


ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "examples"
POLICY = (EXAMPLES / "policy.txt").read_text(encoding="utf-8")


class CheckerExamplesTest(unittest.TestCase):
    def classify(self, filename: str) -> list[str]:
        answer = (EXAMPLES / "answers" / filename).read_text(encoding="utf-8")
        return [item.verdict for item in check_answer(POLICY, answer)]

    def test_supported_example(self) -> None:
        self.assertEqual(self.classify("supported.txt"), ["supported", "supported"])

    def test_unsupported_and_in_between_examples(self) -> None:
        self.assertEqual(self.classify("unsupported.txt"), ["unsupported"])
        self.assertEqual(self.classify("in_between.txt"), ["partially_supported"])

    def test_detects_changed_number(self) -> None:
        self.assertEqual(self.classify("contradicted.txt"), ["contradicted"])

    def test_detects_reversed_polarity(self) -> None:
        result = check_answer(POLICY, "Customers may not cancel their subscription at any time.")[0]
        self.assertEqual(result.verdict, "contradicted")

    def test_off_topic_has_no_matching_evidence(self) -> None:
        result = check_answer(POLICY, (EXAMPLES / "answers" / "off_topic.txt").read_text(encoding="utf-8"))[0]
        self.assertEqual(result.verdict, "unsupported")
        self.assertIsNone(result.evidence)

    def test_cli_json_output(self) -> None:
        completed = subprocess.run(
            [sys.executable, "-m", "grounded_checker", "--reference-file", str(EXAMPLES / "policy.txt"),
             "--answer-file", str(EXAMPLES / "answers" / "in_between.txt"), "--format", "json"],
            cwd=ROOT, capture_output=True, text=True, check=True,
        )
        payload = json.loads(completed.stdout)
        self.assertEqual(payload[0]["verdict"], "partially_supported")
        self.assertIn("evidence", payload[0])

    def test_claim_splitter_keeps_sentence_claims(self) -> None:
        self.assertEqual(split_claims("First claim. Second claim!"), ["First claim.", "Second claim!"])


if __name__ == "__main__":
    unittest.main()
