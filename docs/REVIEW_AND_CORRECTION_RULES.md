# Review and Correction Rules

## 1. Review Policy

### Text

```text
review_status: not-required
```

### Voice Transcript

```text
review_status: not-required
```

The transcript is treated as the editable learning record.

### Handwritten Photo

```text
review_status: needs-review
```

It must be confirmed or corrected before entering Digest.

### Image or File Extraction

```text
review_status: needs-review
```

when extraction confidence is uncertain.

## 2. Minimal Review Interactions

```text
confirm latest handwritten note
correct latest handwritten note:
  <corrected text>
reject latest handwritten note
list pending review
```

## 3. Deterministic Latest Resolution

"latest" means:

1. current Topic
2. newest Capture by timestamp
3. matching requested input type
4. matching required review status

If multiple candidates remain ambiguous:

```text
STOP
ASK_FOR_CLARIFICATION
```

Never silently choose an uncertain record.

## 4. Correction Safety

Correction must:

1. preserve original attachment
2. preserve original extracted text
3. append corrected text
4. record correction timestamp
5. record correction type
6. update review status
7. never overwrite source evidence

## 5. Digest Eligibility After Correction

```text
confirmed   → eligible
corrected   → eligible
needs-review → blocked
rejected    → blocked
```
