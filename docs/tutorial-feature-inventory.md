# Author feature inventory and coverage audit

The shared scope/depth policy is [tutorial-curriculum.md](tutorial-curriculum.md). This guide owns the author-side record format and audit procedure, not another copy of that policy. Neither this file nor its JSON data is consumed by tutorial rendering.

## Maintained records

`docs/tutorial-feature-inventory.json` contains:

- `features`: stable concept IDs, bounded teaching scope, primary sources/version scope, introduction status, inclusion decision, lesson/field evidence, outcomes/prerequisites and verification limits.
- `syntaxSources`: official syntax-category discovery and its inspection scope.
- `coreApiOwners`: official API owners and retrieved declared-method indexes. An indexed method is **not** automatically a reviewed or unintroduced method; its argument/block/return/mutation/absence/failure variants still need semantic decomposition and lesson mapping.
- `provenance`: the imported static review snapshot, current source snapshot and what was compared. Historical proposals are retained as provenance, not active exclusions.

The original feature rows are a seed, not an exhaustive list. New IDs and child records are expected when a coarse row hides distinct concepts or variants. For example, `extend` and `module_function`, or Array patterns, pins and rightward assignment, must not silently become one completed item.

## States and evidence

Introduction states are `introduced`, `partial`, `unintroduced` and `unconfirmed`. They apply only to the record's stated scope, not the whole syntax category or API owner. An API family's open-ended variation audit remains separate from an already introduced bounded behavior.

Inclusion is a separate decision. Start identified concepts as `include`; use `pending-design` or `pending-runtime` for unresolved teaching prerequisites or execution. An actual exclusion requires an explicit non-frequency, non-volume reason. Preserve old reviewer suggestions in a historical field rather than accepting them as user decisions.

Lesson evidence names actual fields. A record can cite `paragraphs`, `code`, or `experiments:<id>:task/code/answer`; source fingerprints allow a check to detect changes after review. A name found by search does not establish an introduction. Meaningful status updates require reading the corresponding explanations and comparisons. Prior static evidence can be retained only when its bounded source fields still match; unchanged code alone does not certify broader meaning.

Keep prose review, code correspondence, exact runtime execution, browser checks, API variation audit and version availability separate. A successful run confirms the linked samples, not all variants of that concept. Unknown availability is not unsupported availability. An incomplete official-index inspection is not an absent language feature.

## Audit workflow

1. Read the latest executable catalog, resolver and lesson data, not just the prior snapshot. Record commit/source hashes and compare any historical evidence after parallel edits.
2. Start from version-specific official syntax classifications, API method lists and execution/library mechanisms. Expand owner coverage when discovery exposes an omitted owner. Do not use the current tutorial headings as the feature universe.
3. Decompose each API into relevant forms: omitted/explicit arguments, block/no-block, eager/lazy defaults, return shape, mutation and no-change result, missing/nil/false/empty input, error behavior and meaningful shorthand. Add records for distinct behavior rather than assuming the first example covers its siblings.
4. Locate teaching evidence and check whether a learner can explain and predict each difference. Prefer an existing lesson's comparison where it already teaches the behavior; split an overloaded outcome instead of deleting scope or requesting a duplicate.
5. Choose placement from goals and prerequisites, including every Experiment. Preserve stable lesson URLs and check resolved order on each version.
6. Verify selected references, code and actual bundled-runtime behavior. Verify gem/library loading separately from the existence of installation infrastructure; use existing variants/availability without dropping a feature from every course.
7. Update bounded statuses and verification notes. List unintroduced/unconfirmed items and the next design/runtime work; do not infer a fixed number of remaining features from an incomplete seed or index.

Run `node scripts/check-tutorial-inventory.mjs` to check structure, source correspondence, stale fingerprints and status boundaries. Run `node --test scripts/__test__/tutorial-inventory.mjs` for positive/negative integrity fixtures, including stale version-only evidence, unsupported-version handling and premature completeness claims. These checks concern record integrity, not whether an explanation is pedagogically complete or an API index is exhaustive. A content change should cause relevant evidence to be reread and its record deliberately refreshed, not blindly rehashed into confirmation.

## Validation of the skills

Use valid and defective isolated materials: an uncommon independent feature, an overloaded lesson, a missing shorthand/base difference, a missing destructive or failure variant, an already taught comparison, a version-only or gem-runtime constraint, and an incomplete audit. Evaluate the actual placement/status decision, not a wording regex. Record missed differences, false positives, checks not performed and whether evaluation was independent.

The current imported review and author updates are bounded evidence. Independent evaluation of new inventory decisions and a full semantic decomposition of every core method remain open; the JSON must retain those gaps even when all existing sample programs execute successfully.
