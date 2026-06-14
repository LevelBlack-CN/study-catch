# Reuse Registry

## Purpose

StudyCatch should reuse mature upstream capabilities where appropriate.

Rules:

1. Do not rebuild a mature capability without a clear reason.
2. Do not install an upstream dependency before license and security review.
3. Keep optional capabilities replaceable.
4. Portable Core must remain usable when an optional component is unavailable.
5. Record fallback behavior explicitly.

## Registry

| component_id | capability | upstream | license_review | security_review | integration_mode | required | planned_phase | fallback |
|---|---|---|---|---|---|---:|---|---|
| karpathy-llm-wiki | Wiki LLM architecture reference | architecture reference | n/a (reference only) | n/a | reference-only | false | Phase 6B.2E.0 spec | Wiki LLM is optional, not a first-use barrier |
| hermes-agent-llm-wiki | LLM Wiki reuse candidate | upstream candidate | pending | pending | selection-pending | false | Phase 6C+ evaluation | Manual wiki promotion remains available |
| markmap | Markdown → interactive mind map | upstream candidate | pending | pending | embedded-or-cli-candidate | false | Phase 6D | Markdown export remains available |
| noted-md | handwritten notes and scanned document extraction | upstream candidate | pending | pending | optional-cli-adapter | false | Phase 6C | Agent Adapter OCR or manual extraction |
| playwright | HTML → PDF / PNG rendering | upstream candidate | pending | pending | renderer-dependency-candidate | false | Phase 6C / 6D | HTML and Markdown exports remain available |
| pdf-text-extractor | text-based PDF extraction | selection pending | pending | pending | optional-extractor-adapter | false | Phase 6B.2E | store original PDF with extraction_status: pending |
| word-text-extractor | Word document text extraction | macOS textutil (system tool) | n/a (system tool) | pending | optional-extractor-adapter | false | Phase 6B.2E (P1) | store original Word with extraction_status: pending |
| yaml | YAML config parsing and serialization | npm package: yaml | package metadata observed; release review pending | pending | direct-runtime-dependency | true | Phase 6B.2A.1 | Runtime bootstrap is blocked without a YAML parser |

## Integration Modes

```text
embedded
optional-cli-adapter
optional-extractor-adapter
reference-only
selection-pending
```

## Required Review Before Integration

For each upstream component:

```text
verify repository
verify current maintenance status
verify license
review transitive dependencies
review execution boundary
review file access boundary
document installation path
document fallback
add synthetic fixture
```

## Installed Runtime Dependencies

### yaml

```text
status: installed
role: direct-runtime-dependency
required: true
resolved_version: 2.9.0
package_metadata_license: ISC
formal_license_review: pending
security_review: pending
transitive_dependency_count: 0
installation_mode: npm-install-save-exact-ignore-scripts
```

Notes:

1. Package metadata has been observed locally.
2. Formal release license review remains pending.
3. Security review remains pending.
4. No optional component was installed.
5. No upstream source code was copied into StudyCatch.

## Boundary

The remaining registry entries are planning documents.

Only `yaml` has been installed.
