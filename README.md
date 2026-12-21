# GroundLens

[Try the live checker](https://harshilrajyaguru.github.io/groundlens/) · [Explore 32 cases](https://harshilrajyaguru.github.io/groundlens/#lab) · [Compare results](https://harshilrajyaguru.github.io/groundlens/#evaluation)

**Can this reply go to a customer?** [Open the checker](https://harshilrajyaguru.github.io/groundlens/) to see a draft that promises 60 days for refunds and a $10 voucher. The policy allows 30 days and says nothing about vouchers.

- Choose **Corrected reply** to rerun the same checker on a second, prewritten draft. Expand any row for the reason.
- Choose **Edit this example** to experiment, or **Check my own text** to paste a reference and a reply. Select **Check reply** to see the evidence for each claim.
- **How it works** shows the three steps with illustrations.

## Try it

Run the demo from the repository root with Node.js 22. The default checker needs no packages, network or keys.

```sh
node cli.mjs
```

The sample returns one supported cancellation policy, a conflicting 60-day deadline and an unsupported gift card promise. For your own files, use UTF-8 and optionally add a third file of required policy sentences.

```sh
node cli.mjs examples/policy.txt examples/answers/in_between.txt
```

To run the website locally, use `python -m http.server 4173 --bind 127.0.0.1 --directory dist` and open [localhost](http://127.0.0.1:4173). The files in `dist/` are the editable source. There is no build step.

**Try a one-word change.** Under **Check my own text**, load **Returns & refunds**. Expand “Shipping fees are refundable.” The source says “Shipping fees are not refundable.” Add “not” in the answer, select **Check reply** and compare. In Check settings you can select required facts by pasting exact policy sentences. A contradiction cannot satisfy a requirement.

## Decision process

1. [Split and normalize](dist/check.mjs) sentences, line breaks and some independent clauses. Preserve word order, amounts, negation and qualifiers. Map common variants such as “can” and “may”.
2. Retrieve one sentence using weighted word overlap. Topic words get three times the weight of units and modal verbs. The original [Python baseline](grounded_checker/checker.py) also considers adjacent sentences. That can accidentally borrow an unrelated number or negation.
3. Compare ordered tokens and apply targeted rules. Coverage measures the fraction of unique normalized claim terms in the passage. A high value alone never establishes support.
4. Optionally pass the retrieved sentence and claim to [MobileBERT](https://huggingface.co/Xenova/mobilebert-uncased-mnli). A small English WordPiece tokenizer and ONNX Runtime perform inference locally. Strong disagreements between support and contradiction, or model support for an unsupported claim, can trigger review at a heuristic 0.8 softmax threshold. Explicit rule conflicts take precedence. The score is uncalibrated.

| Verdict | Example against “Trials last 14 days.” |
| --- | --- |
| Supported | Trials last 14 days. |
| Contradicted | Trials last 14 weeks. |
| Partially supported | Trials last 14 days and include training. |
| Unsupported | Every trial includes free hardware. |
| Review | Trials last 14. |

The browser downloads the optional model and runtime from Hugging Face and jsDelivr on demand. No policy or answer is sent to an inference API. Pairs over 512 tokens are skipped. The default checker still works if downloads fail.

When a correct refund deadline was followed by “and are approved automatically”, an early rule rejected the entire sentence. The checker now recognizes an intact policy prefix before looking for a stronger promise. The original five examples run through both implementations to catch regressions.

## Checks and findings

```sh
node --test tests/check.test.mjs
python -m unittest
```

The first suite checks the shared CLI and browser logic. The second checks the original Python 3.10+ baseline. Both run in GitHub Actions. [Cases](dist/cases.mjs) and [saved predictions](dist/results.json) let you inspect every mismatch.

| Method | Exact label matches |
| --- | ---: |
| Python word coverage | 18 / 32 |
| Ordered rules | 30 / 32 |
| MobileBERT with lexical retrieval | 23 / 32 |
| Rules with model review | 30 / 32 |

These are development examples across three invented policies. They were used while designing the rules. The neural classifier has only three outputs and cannot return partial or review. Missing evidence falls back to unsupported. The Evaluation tab also reports binary support precision, recall and F1. Treating all other labels as negative makes it easier to compare false approvals. This sample is too small to estimate production performance.

I kept rules as the default because the extra download did not improve exact matches here. During development an off-topic answer incorrectly received the first reference sentence. A regression test now requires no citation when there is no relevant overlap.

### Reproduce the optional model comparison

Use Node 22, npm, Python and curl. This rewrites the saved results using the current cases.

```sh
npm ci --ignore-scripts
mkdir models
curl -fL https://huggingface.co/Xenova/mobilebert-uncased-mnli/resolve/main/onnx/model_quantized.onnx -o models/mobilebert.onnx
curl -fL https://huggingface.co/Xenova/mobilebert-uncased-mnli/resolve/main/vocab.txt -o models/vocab.txt
node evaluate.mjs models
```

## Limits and next change

The rules miss “You need a receipt to return goods” and “Orders ship within two days” when the policy uses “48 hours”. Compound claims, pronouns, conflicting policies and ranges can mislead the checker. A changed number can represent a compatible bound. Required facts need a normalized match, so a valid paraphrase can appear missing.

My next change would be a blind comparison on fresh policies with independently labelled paraphrases, especially cases where the wrong approval would mislead a customer. I would measure false approvals before relaxing the matching rules.

Codex helped implement the baseline, the shared checker, the interface and the regression tests. The evaluation includes the failures found during iteration.
