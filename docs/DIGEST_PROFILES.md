# Digest Profiles

## 1. Shared Semantic Boundary

Every Digest must separate:

```text
Source-Derived
Agent-Suggested
Private Exploration
```

Agent-added content must be marked:

```text
source: agent-suggested
status: unverified
```

Private exploration must also be marked:

```text
visibility: private
```

## 2. Eligibility Guard

Digest may consume:

```text
text
→ review_status: not-required

voice
→ review_status: not-required

handwritten-photo
→ review_status: confirmed
or
→ review_status: corrected

image / file extracted text
→ only after required review
```

Digest must block:

```text
review_status: needs-review
review_status: rejected
```

## 3. Profiles

### daily-capture

Purpose:

```text
What did I add today?
```

Sections:

* new observations
* new hypotheses
* user questions
* pending review
* next actions

### topic-summary

Purpose:

```text
What has this Topic formed so far?
```

Sections:

* stable source-derived observations
* user hypotheses
* recurring questions
* material gaps
* open questions
* pending tags
* next actions

### review-sheet

Purpose:

```text
What should I review?
```

Sections:

* key concepts
* confusing concepts
* unresolved questions
* suggested Feynman prompts
* pending review

### action-list

Purpose:

```text
What should I do next?
```

Sections:

* priority actions
* required materials
* blocked items
* pending review

### material-index

Purpose:

```text
What materials exist and what remains unread?
```

Sections:

* added materials
* linked materials
* unread materials
* missing materials
* related captures

### cross-topic-links

Purpose:

```text
What connections may exist across Topics?
```

Sections:

* confirmed relationship tags
* pending relationship suggestions
* user-confirmed links
* suggested transfer questions

Rules:

1. Cross-topic suggestions require confirmation.
2. Private topics must not leak into shareable Digest.
3. Agent suggestions never become confirmed links automatically.

## 4. Canonical Digest Sections

The canonical internal Digest layout contains:

```text
1. Source-Derived Observations
2. Source-Derived Hypotheses
3. User Questions
4. Agent Learning Suggestions
5. Private Exploration Notes
6. Open Questions
7. Materials To Verify
8. Next Actions
9. Source References
10. Blocked Captures
11. Pending Tag Proposals
```

A profile may select a subset for display, but the underlying DigestRecord retains all relevant metadata.

## 5. Shareable Output

Shareable export defaults:

```text
exclude Private Exploration Notes
exclude private visibility items
exclude internal file paths
exclude pending private relationships
include source references only when safe
```
