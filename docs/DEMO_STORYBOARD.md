# Demo Storyboard (Phase 6E-lite)

This document captures **storyboards only**. It describes how StudyCatch
could be demoed on different surfaces (XHS, video, WorkBuddy) for content
marketing and external communication.

This document does NOT specify, design, or implement any platform
integration. All Adapters remain spec-only in v0.1.

The storyboards are intentionally generic — they describe flows, not
content. Real demo content should be generated fresh per channel and must
follow the v0.1 privacy boundary (no real user data, no real workspace
paths, no private prototype references).

## 1. Audience positioning

Three audiences for v0.1 demos:

```text
A. Developers / AI-coding users
   → "Headless local learning loop you can drive from your agent."
   → surface: GitHub README + Quickstart + SKILL.md

B. Self-learners / productivity-curious users
   → "Capture once, review forever, on your own machine."
   → surface: XHS image-note series + short video demo

C. WorkBuddy / mobile-first users (future)
   → "Your phone is the capture surface; your laptop is the review surface."
   → surface: WorkBuddy scenario demo (storyboard only in v0.1)
```

Each audience gets a different demo flow. Pick one for any given demo
asset — do not mix audiences in a single asset.

## 2. Storyboard A — Developer / GitHub README demo

Audience: developers evaluating the OSS skill.

Format: README Quickstart section + a single short screen-recording
(60–90s) embedded or linked.

Flow:

```text
[0:00] Fresh terminal. Show `node --version` (≥ 20).
[0:05] `git clone <repo>` (placeholder URL — fill in after public release).
[0:10] `cd study-catch && npm install`.
[0:15] `npm run demo:e2e` — start the synthetic demo.
[0:20] Camera follows the 20 status codes scrolling by.
[0:30] Pause on the generated workspace path. Open the produced
       `topic-nature-observation-101-markmap.md` in an editor.
[0:45] Open the produced `digest-*.md` and the `feynman-*.md` exports.
[0:60] Cut to the `SKILL.md` manifest — highlight the privacy boundary
       and the "what this skill does NOT do" section.
[0:75] End frame: "Local-first. Markdown-first. Headless-first."
```

Demo constraints:

- Use `/tmp/studycatch-demo-*` only.
- No real workspace, no real captures.
- The recording must be reproducible from `npm run demo:e2e -- --cleanup`.

## 3. Storyboard B — XHS image-note series

Audience: self-learners browsing XHS / Xiaohongshu.

Format: 6–9 image slides, each ~750×1000 px, vertical. No video in v0.1.

The series is **one** of:

```text
B1. "我做了一个能记住所有学习碎片的小工具"  (tool introduction)
B2. "费曼复习法 + Markdown = 不再遗忘"      (Feynman loop focus)
B3. "本地优先 / 隐私优先 / Markdown 优先"     (privacy-first angle)
```

Each series shares the same slide structure:

```text
Slide 1  Cover — title + one-line promise + tiny tool logo (placeholder).
Slide 2  The pain — "学习碎片到处都是，但永远记不住".
Slide 3  The shift — "把碎片捕获到本地 Markdown 工作区".
Slide 4  Capture flow — show `capture add` command + result JSON.
Slide 5  Digest flow — show `digest create` + the produced Markdown.
Slide 6  Feynman flow — show `feynman start` + `feynman complete`.
Slide 7  Export flow — show `export markmap` + the produced .md.
Slide 8  Privacy boundary — "数据留在你自己的电脑上".
Slide 9  Closing — link to GitHub repo + "skill 可下载，可试用".
```

Demo constraints:

- All command outputs in slides must come from `npm run demo:e2e` runs.
- No real workspace, no real captures, no real user data.
- Slide templates must use synthetic content from `demo/synthetic-materials/`.
- The XHS platform itself is NEVER called by the OSS — the slides are
  produced offline and uploaded manually.

## 4. Storyboard C — Short video demo

Audience: same as B, but for video surfaces (Bilibili, YouTube, etc.).

Format: 90–120 seconds. Vertical or horizontal accepted.

Flow:

```text
[0:00] Hook frame — "你的学习碎片去哪了？"
[0:05] Pain montage — 5 quick cuts of fragmented notes (paper, phone,
       laptop, screenshot, voice memo). All synthetic content.
[0:15] Reveal — "StudyCatch" tool name + tagline.
[0:20] Demo flow — screen recording of `npm run demo:e2e`. Speed up the
       status-code section; slow down on the export outputs.
[0:45] Show the generated `topic-*-markmap.md` rendered as a tree
       (use any markmap viewer — OUTSIDE the OSS, by the demo author).
[0:55] Show the generated `digest-*.md` — point out sections.
[1:10] Show the Feynman interaction — point out draft → answered →
       feedback → completed lifecycle.
[1:25] Privacy boundary — "everything stays on your laptop".
[1:35] Closing — repo link (placeholder until release), skill name,
       "catch anywhere, learn continuously".
```

Demo constraints:

- All footage must be reproducible from `npm run demo:e2e`.
- No screen recordings of real workspaces.
- The markmap rendering shown is produced by an EXTERNAL viewer, not by
  StudyCatch — StudyCatch only emits the Markdown.

## 5. Storyboard D — WorkBuddy scenario (future, storyboard only)

Audience: mobile-first power users.

Format: narrative scenario, no UI implementation in v0.1.

Scenario:

```text
Havis is on a walk. He sees an interesting leaf shadow pattern.
He dictates into his phone: "leaf shadow has sharper edges under
direct sun than under diffuse cloud cover".

The phone captures the audio and transcribes it locally. The transcript
becomes a Capture draft with `input_type=voice_transcript`.

The Capture draft sits in a mobile outbox. When Havis returns to his
laptop and runs `studycatch capture import --input <json>` with the
mobile outbox file, the Capture enters pending-review.

Havis runs `studycatch capture pending-review`, reviews the transcript,
fixes one misheard word, runs `studycatch capture correct <id>
--corrected-text "..."`.

The Capture is now confirmed and joins the active Topic. The next
scheduled review picks it up.
```

What this scenario requires that v0.1 does NOT implement:

```text
- WorkBuddy mobile app (not implemented)
- voice transcription (not implemented)
- mobile outbox sync (not implemented)
- WorkBuddy Adapter (spec only)
```

This scenario is included here only as a north-star for future phases.
For v0.1 demos, use Storyboard A, B, or C.

## 6. Demo asset production checklist (for the content team)

Before publishing any demo asset:

- [ ] Run `npm run demo:e2e -- --cleanup` end-to-end. All 20 steps must
      pass.
- [ ] Run `npm run scan:privacy` on the asset source files. Zero tier-1
      failures.
- [ ] No real workspace paths in any slide / frame / script.
- [ ] No real user content in any slide / frame / script.
- [ ] If the asset shows command output, the output must come from a
      fresh `/tmp/studycatch-demo-*` run.
- [ ] If the asset mentions the repo URL, use the placeholder
      `<repo-url>` until the public URL is finalized in Phase 6F.
- [ ] If the asset mentions license terms, defer to "license pending".
- [ ] No platform API integration is implied or shown — all uploads are
      manual in v0.1.

## 7. Out of scope for v0.1

The following are NOT part of Phase 6E-lite. Each requires its own
phase-level authorization before any implementation begins:

- XHS platform API integration
- WeChat / 微信小程序 integration
- WorkBuddy Adapter implementation
- Automated publishing
- Account binding
- Cloud sync
- Mobile native apps
- LLM-driven Capture suggestion
- LLM-driven Digest generation
- Voice transcription
- Image OCR
- PDF text extraction
- Real-time collaboration
- Multi-user workspaces

Recording these here so future maintainers do not assume v0.1 includes
any of them.
