# Site quality check · bearingkit.dev, English and Vietnamese · 2026-12-24

Status: **merged into `main`.** No section or control was removed or merged and the main message is unchanged; what did move or change is listed under "3. Forms and 4. Forgiving". Three small additions were agreed with the coordinating session: section links on phones, a Vietnamese preview image, and a test for the site.

Checked: `site/index.html`, `site/vi/index.html`, `site/style.css`, `site/og.png`, `site/sitemap.xml`, `site/robots.txt`, against the owner's design standard (revised 2026-10-07). "Before" is commit `4f3951b`; "after" is branch `claude/site-quality-8fd6b6` (`3d8e8e4`, merged into `main` by `9e58cba`).

## Result in short

| Measurement | Before | After |
|---|---|---|
| Links in menu, link rows and footer lower or narrower than 44 px | brand, menu, language switch, link row, footer (footer links 10–19 px high) | none |
| Smallest text | 13 px | 14 px |
| Distinct text sizes, whole page | 16 | 9 |
| Longest real line, desktop | 110 characters (EN), 108 (VI) | 76 (EN), 74 (VI) |
| Page follows a doubled browser font size | no (sizes fixed in px) | yes, no sideways scrolling at 320, 375, 1280 |
| Skip link | none | first Tab stop, both pages |
| Hero example readable by a screen reader | no (`role="img"`) | yes (`role="group"`) |
| Section links on a phone | hidden | visible, one row from 360 px (two rows in Vietnamese at 320 px) |
| Menu labels on two lines just above the phone width (641 px) | 2 (EN), 4 (VI) | none |
| Bottom of the main button on a 360 × 640 phone | 609 (EN), **684** (VI, below the fold) | 604 (EN), 608 (VI) |
| Main content visible (LCP) | 2,028 ms (EN), 2,488 ms (VI) | 1,356 ms (EN), 1,764 ms (VI) |
| Layout shift (CLS, limit 0.1) | **0.119** (EN), 0.030 (VI) | 0.0001 (EN), 0.043 (VI) |
| CLS with every font file 0.4 s late, worst of six widths | **0.16** (EN), 0.06 (VI) | 0.02 (EN), 0.05 (VI) |
| Transfer size | 167.5 KB (EN), 270.4 KB (VI) | 170.3 KB (EN), 273.8 KB (VI) |
| Number of tests stated | 974 | 993, dated 13 December 2026 as in `docs/measurements.md` on `main` (CI also reports 993 on `4f3951b`, run 51511537182) |

The cost of the clearer wording and shorter lines is length: at 1440 px wide the English page is 6,642 px tall, up from 5,081, and the Vietnamese page 6,533, up from 5,079.

## Each criterion of the standard

Status is one of: passed, fixed (failed, then fixed), open (failed, not fixed), not verified, not applicable.

### 1. Beautiful, modern, intuitive

| Criterion | Status | Evidence |
|---|---|---|
| One design system from tokens | fixed | Text sizes, hit area and reading width are now tokens. Two inline styles and hard-coded brand colors moved to the stylesheet. Unused rules from earlier layouts remain (proposal 5) |
| Clear hierarchy, one primary button | passed | One filled button per page, "View on GitHub"; see proposal 2 on whether it is the right one |
| Consistent, navigation in one place | passed | Same header, order and wording pattern on both pages |
| Things look like what they are | passed | Links underlined, buttons bordered or filled, plain text not styled as a link |
| At most two typefaces, 5–6 sizes | fixed | Two typefaces. 16 distinct sizes became 9: five for text and figures, two for headings, and two that are inline code scaled to its sentence |
| Reading lines about 75 characters | fixed | Counted character by character on real lines: 110 before, 76 after |
| Left-aligned, no long capitals or italics | passed | One short label in capitals |
| Color restrained, meaning not by color alone | passed | The red "must ask first" line in the example says so in words |
| Images sharp and in proportion | passed | Inline SVG mark; both preview images are 1200 × 630, as declared. The Vietnamese one is new and set in Segoe UI, because the site's own font is not on this machine and nothing was downloaded |
| Control states | fixed | Buttons gained a pressed state; hover and focus existed. No disabled controls |
| No lonely last word or clipped text | passed | Headings and paragraphs use balanced wrapping where the browser has it; no clipped element at any width |
| Motion subtle, respects reduced motion | passed | Nothing animates; smooth scrolling switches off under reduced motion |
| Empty, loading, error, success, offline states | not applicable | Static text pages with no data and no actions |

### 2. Easy to understand

| Criterion | Status | Evidence |
|---|---|---|
| Title in the reader's words; main action visible at 360 × 640 | fixed | VI button bottom 684 → 608 px, with the new row of links above it |
| Main task within 3 taps | passed | "Install" is one tap from the first screen |
| Plain language | fixed in part, **open** in part | Now explained where they first matter: skill, protocol, ACT and COUNCIL, pre-release, context, routing, recall, precision, token, migration. The site is about a tool for developers, so words such as commit, test and plugin stay. The measurement section is still dense for a newcomer (proposal 4) |
| Start is clear | fixed | The install section now says what must be on the machine, to replace the sample folder name (pasted as it was, the last step would have switched the kit on in whatever folder the terminal was in), which commands are for Claude Code only, what to do next, and everything `activate` writes, including its list of projects in the home folder (checked by a run in a temporary home), and that it sets up both agents unless `--host` names one. The paths in the commands are quoted: unquoted, a home folder with a space broke them in Git Bash; quoted, they ran there and in PowerShell 5.1. PowerShell 7 was not tried |
| Icons carry a label | passed | No icon-only control |
| Body ≥ 16 px, secondary ≥ 14 px, line height ≥ 1.5, relative units, zoom allowed | fixed | 13–13.5 px text raised to 14; sizes in rem; zoom was never blocked |
| Hit area ≥ 44 × 44 px | fixed | See the table above. Links inside a sentence are exempt |
| Section menu on a phone | fixed | The links were hidden below 640 px. They now sit in a row under the brand. At 320, 375 and 640 × 400 px: all 26 stops visible and uncovered in both Tab directions, and each link lands with its heading 41 px or more below the header |
| Feedback within 200 ms | not verified | The page has links only and no script; not recorded in a performance panel |
| Messages, undo, frequent and rare actions | not applicable | No messages and no records |

### 3. Forms and 4. Forgiving

Not applicable: no form, sign-in, input or delete. "Keep what works" (section 4) is respected: no section, link or button was removed. What changed: a skip link was added at the top; on phones the section links, hidden before, are shown in a row under the brand, and the language link sits in the top row; and two links on the Vietnamese page (the source of the numbers, and "Số liệu đo") now go to `docs/measurements.md` instead of `docs/status.md`.

### 5. Every device and browser

| Criterion | Status | Evidence |
|---|---|---|
| No sideways scrolling at 320 · 360 · 375 · 390 · 640 · 641 · 700 · 768 · 812 × 375 · 1024 · 1280 · 1440 | passed | 0 px at every width, both languages, before and after. The install commands scroll inside their own box on a phone, reachable by keyboard |
| 200% zoom | passed | 1280 px at 200% is laid out as 640 px, which was measured |
| Browser font size doubled | fixed | Body text went from 16 to 32 px, where it did not move before; no overflow |
| Menu fits | fixed | No wrapped label at 641 and 700 px |
| Chrome 159, Edge 159, Firefox 159 engine | passed | Same checks, same result |
| Safari on macOS, iPhone, iPad | **not verified** | The WebKit engine on this machine does not work with the installed Playwright version; nothing was downloaded |
| Android Chrome and WebView, Samsung Internet, older versions | **not verified** | No device here |
| Sticky header never covers the focused element | passed | 0 of 26 stops covered. With large text or a short window at phone width the header now scrolls away |

### 6. Accessibility

| Criterion | Status | Evidence |
|---|---|---|
| Text contrast ≥ 4.5 | passed | Lowest 5.20 light, 6.76 dark |
| Control borders ≥ 3 | passed | Lowest 3.26 |
| Keyboard order, visible focus | fixed | All 26 stops have a 2 px ring. The command block had only the browser's 1 px default |
| Skip link | fixed | Added |
| Page language, one h1, heading order, landmarks, link names | passed | One each of header, main, footer; no empty link, broken anchor or duplicate id |
| Names on regions | fixed | The command block had a label without a role, which screen readers may ignore |
| `aria-current` | not applicable | One page per language; the menu points at sections |
| Screen reader run | **not verified** | Checked in the markup, not with NVDA or VoiceOver |
| WCAG text spacing | passed | No overflow at 320 and 1280 px |

### 7. Content, languages and data

| Criterion | Status | Evidence |
|---|---|---|
| Fonts render Vietnamese, clean fallback | passed | Both fonts loaded and drew "ữợẵ"; with the fonts blocked the layout holds |
| Vietnamese dates and numbers | fixed | 2026-12-09 → 09/12/2026 |
| Text 40% longer | passed | Every text lengthened by 40%: no page overflow at 375, 768, 1280 |
| Both languages say the same | fixed | See "Facts" |
| Dynamic data, internal ids | not applicable | None |

### 8. Speed

Local static server with gzip, slow 4G (150 ms, 1.6 Mbit/s), 4× CPU slowdown, 390 × 844, median of three cold loads, installed Chrome 159. The site has no build step, so the files are the ones published, but **the live GitHub Pages address was not measured after the fix.**

| Criterion | Status | Evidence |
|---|---|---|
| LCP ≤ 2.5 s | passed | VI was 12 ms from the limit; see the table above |
| CLS ≤ 0.1 | fixed | EN 0.119. Cause: the page redrew when the web font replaced the fallback. The fallback is now scaled to the same width. The first scaling (109%) made the Vietnamese page worse at 375 px when fonts came late (0.172); the review caught it, and 110% gives 0.001 there. The Vietnamese figure in the table above rose from 0.030 to 0.043, still under half the limit |
| Fonts do not block text | fixed | The font stylesheet loads at the end of the page, and an unused italic is gone |
| Interaction ≤ 200 ms, field INP | not verified | No real-user data |
| Slow or lost connection message | not applicable | No data to load after the page |

### 9. Trust and privacy

| Criterion | Status | Evidence |
|---|---|---|
| Minimum personal data | passed, with a note | No form, cookie, script or analytics. The fonts came from Google, so a visitor's address reached Google; since the change of 2026-12-25 they are served by the site itself (proposal 1) |
| No dark patterns | passed | None |
| No unproven claim | passed | The page still says that a better result than the sources, or fewer tokens, has not been proven |

### 10. Proof

Both pages, light and dark, were re-measured after the last change. Console clean. Screenshots at 375, 768 and 1440 px were taken and looked at.

## Facts corrected

- The number of tests was 974; CI reports 993.
- The Antigravity result (58/60) now says that it counts two requests run again after a fault in the test setup, and that the first count was 56. It also says that two wrong openings is one more than the limit set beforehand, so the check was not met, and that whether the release goes ahead anyway is still open (`docs/autopilot/decisions.md` entry 155).
- The cost against using no skill now covers the four tasks run on Claude Sonnet models alone, 1.9 to 2.65 times (the 1.9 is the building task, whose run without skills had fewer permissions, and the page says so; the review task, where an Opus model reviewed, stays apart at about 7); it left out the planning task, at 2.65 (`docs/specs/2026-10-03-bk-plan-design.md` line 579).
- The Antigravity IDE is described as loading the skills in September without the full acceptance test, with today's install not checked there.
- The Vietnamese page had a different sentence from the English one about the Opus review.
- The English example for `bk-ship`, "Ship the invoice export.", is the one request that went to the wrong skill on 9 December (entry 146). It is replaced by "Run the checks and push.", which passed. The miss still counts in the 95 of 96, and `docs/measurements.md` says that the example was replaced after it.

## Independent review

Two rounds, each by a fresh Opus reviewer that wrote none of the change. No third round was run: round 2 blocked nothing, and its fixes were re-measured, not reviewed again.

| Round | Reviewed | Findings | Outcome |
|---|---|---|---|
| 1 | the site diff at `9014c17` | 13: 2 must-fix, 6 should-fix, 5 nits | 10 fixed. The "still open" wording was only made unambiguous, and the 2.65 figure was left out; both were settled later (see below). The files outside the site went to the coordinating session |
| 2 | `9014c17..c82e0ae`, with the phone links, the preview image and the test | 8: 0 must-fix, 6 should-fix, 2 nits | 6 fixed. The test count needed no change once dated as on `main`. The preview image keeps Segoe UI (proposal 1) |

After round 2: links no longer leave a gap under a header that has scrolled away, the Vietnamese page links to `docs/measurements.md` where the numbers are, and the test compares numbers block by block.

After that, two reviewers of the coordinating session (Sonnet for the facts, Opus as an opponent) read `28ddd44`. Their points led to the wording on the Antigravity result and the cost, the project list in the home folder, the quoted commands, the stronger test and the corrections in this report. An earlier version of this report said that two swapped figures were caught and that every link was where it was. Neither was true: figures swapped inside one block passed, because each block's numbers were sorted first. These last changes were not reviewed here; the coordinating session reads them.

## The site test

`tests/site.test.cjs` holds nine tests; the ninth, added 2026-12-25, checks that the pages load nothing from another host and that the fonts and their licences are in place. Between the two pages it compares:

- the sections and blocks, in order;
- the figures written in digits, block by block and in the order written, in either notation;
- every link target, in order; only the language link and the README link may differ;
- the install commands without their comments, inline code, and the skill names in the example.

It also checks that every `#` link has its target, and that each prompt shown is in `evals/activation/phase-1.jsonl` beside the skill it is expected to open, the same request in both languages; that the install commands are exactly those in both READMEs; and that each page has the right `lang`, one closing `</footer>` and no element inside an HTML comment. One test checks the number reading itself.

The real pages pass. Thirteen broken copies were tried and each failed the check meant for it: two figures swapped in one sentence, 58 and 56 swapped, a cost range reversed, a wrong link target, an old link target, a `#` link with no target on both pages, a wrong clone address, a command that lost its quotes, a changed code snippet, a changed skill name, the skills beside two prompts swapped on both pages, another request in one language, and a prompt that is not in the set. Seven more, for the last two checks: on both pages at once a wrong clone address, a wrong script path and a lost closing quote; and on one page a wrong `lang`, a missing `</footer>`, a section inside a comment and a comment never closed.

Limits: today every figure comes in the same order in both languages, so order can be compared. If a sentence is one day worded so that its figures change order, the test fails on correct text and the sentence has to be reordered. It does not judge meaning: a sentence that says something else in one language passes. Nor does it see numbers written as words, a mistake made the same way on both pages (except in a `#` link, a prompt or an install command), or whether a number is still true. That check added eight tests; the site states its test count with the date it was counted.

## Mismatches outside the site

The coordinating session corrected the first four on `main` in `cf036cb`. The last one was corrected in both READMEs on branch `claude/site-quality-8fd6b6` (`903e25d`) and in the help text of `scripts/activation.cjs` by `e89a23c`.

- `docs/status.md` line 25 at `4f3951b`: 982 tests, and a remark that the site still says 974.
- `docs/measurements.md`: 974 tests, and "Antigravity has not been rerun", which stopped being true on 2026-12-12. The English page links to this file as the source of its numbers.
- `README.vi.md`: fixed context of about 4,000 tokens measured on 2026-09-23, while `README.md` says about 4,100 measured on 2026-12-07.
- Both READMEs give the 58/60 result without the two rerun requests.
- `README.md` line 90 and the help text in `scripts/activation.cjs` line 361 said a host that is not set up is skipped. For `activate`, `plan()` has no such check, and the reviewer's dry run in an empty home folder planned changes for both hosts; a second dry run confirmed it.

## Proposals

Each needs the owner's decision: a download, a changed control, or text hidden by default. Only the first is built.

1. **Host the fonts on the site.** Approved and built 2026-12-25; see "Fonts on the site" below. No request to Google and fewer round trips. It needs font files downloaded, with the full Vietnamese range; the Vietnamese preview image could then use the site's font too.
2. **Keep "View on GitHub" as the filled button and add a copy button to the install block.** It would be the site's first script. Useful, not needed now.
3. **A 404 page** in both languages; visitors now get GitHub's default. Useful, not needed now.
4. **Fold the measurement details** under the four figures, open on tap. It is the longest and hardest section, but folding hides text that is visible today.
5. **Remove unused CSS** left from earlier layouts, in a separate commit.

## Fonts on the site (2026-12-25)

Ten files, 172,912 bytes: Be Vietnam Pro 400, 500, 600 and 700 and JetBrains Mono 400 to 600, Latin and Vietnamese letters, downloaded from Google Fonts as it serves them to the page, with each family's licence beside them in `site/fonts/`. `site/fonts.css` declares them and is still linked last. The arrow (U+2192) is in none of the files, as before.

| Check, local copy | Before | After |
|---|---|---|
| Requests to another host | two Google hosts | none |
| LCP, slow 4G and 4× CPU, English, median of 6 | 1.56 s (1.16 to 1.86) | 1.44 s (1.20 to 1.60) |
| LCP, same, Vietnamese, median of 6 | 1.91 s (1.16 to 2.29) | 1.96 s (1.72 to 2.26) |
| Largest layout shift with fonts 0.4 s late, 360 to 1280 px | 0.047 | 0.048 |

The runs of the two versions alternated on a busy machine, so the LCP differences are inside the noise: this change is for privacy, not speed. An earlier alternating set of 3 on the Vietnamese page gave 2.13 s before and 2.10 s after, with one run after at 2.84 s. Declaring the fonts inside `style.css` instead was tried and measured slower (English 1.93 s, Vietnamese 2.44 s), so the separate sheet stays. Both faces drew the Vietnamese letters in Chrome 159, Edge 159 and Firefox 159, with no page overflow and an empty console. Not verified: Safari (the test engine did not start), and the published address.

## Method

This section covers the check of 2026-12-24, not "Fonts on the site". One Python script drove the browsers already on the machine; nothing was downloaded. Every number of that check comes from it, except where a source is named. The scripts (`measure.py`, `run.sh`, `extra.py`, `phonekeys.py`, `cls.py`) are in the shared notes folder of these sessions, not in the repository. A browser tab crashed once in the last late-font run, at 768 px; the two widths left were run again and passed. Speed and the late-font check were last run at `154761c`, before the last two rounds of wording changes; the stylesheet has not changed since. The last round was measured in Chrome only (every width, both themes, keyboard). The first version estimated line length as an average per paragraph and passed lines of up to 98 characters; it was replaced by a count on real lines. Speed figures from the first run were thrown away, because the machine was overloaded and its antivirus adds a script to every page; that script is blocked in the figures given here.
