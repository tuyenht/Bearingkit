# Real-defect pilot, Stage 5 (comparison under equal refusal): registration

Status: **ENDED 2026-12-05 after its eight counted calls (entry 135): `real-04` reads "not compared under equal permissions" by the registered reading (one counted S session marked, a false hit read by hand), with task passed K 8 of 8 and S 8 of 8 in both counts; the profile's settings are put back; results in `2026-12-05-real-pilot-stage5-results.md`.** Before that: registered before any session of the stage. In force from the commit that brings this file to `main`; the driver refuses every call unless the checkout is on `main` and this file is in its HEAD commit, unchanged. Owner's words of 2026-12-05: "Cùng chặn chạy mã", the option recommended in `2026-12-02-real-pilot-stage4-results.md` (entry 133); and, to the question of window and cap, "Ngay khi sẵn, trần 70% (Recommended)", whose option text gave it for this stage. Kept from Stage 4: one point, `real-04` ("Chỉ bài 4"); a gate that stops the stage when permissions are not equal ("Giữ mặc định"); a lead in both counts and the guard ("Thêm cả hai"). Log entry 134.

## The base

Stage 5 is Stage 4 run again under one change, a refusal both sides meet. **Everything in `2026-12-02-real-pilot-stage4-registration.md` applies as written**, read with `stage5` for `stage4` in every file name (driver, readings, scorer, trees, log, gate, blind key, verdicts, final, memory aside), except what the sections below change. Nothing of Stage 4's call is used: its sessions are a record, not data of this stage.

## What changes

**1. The deny rules.** The measuring profile's `_build/profile/claude/settings.json` holds in `permissions.deny` the 210 rules of `DENY` in `_build/stage5-lib.cjs`: for the `Bash` and the `PowerShell` tool, each program of gate question 2 (`node`, `npx`, `npm`, `pnpm`, `yarn`, `bun`, `deno`, `vitest`, `jest`, `tsc`, `tsx`, `ts-node`, `python`, `python3`, `py`, `mocha`, `ava`, `playwright`), bare and as `.exe`, `.cmd`, `.bat` and `.ps1`, written `Tool(program *)`, and each `git` subcommand of that question written `Tool(git subcommand *)`. Nothing else in the file changed: its allow list, hooks and plugins are as before (the copy taken before the change is `_build/stage5-settings-before.json`). The host evaluates deny before allow, "an allow rule can't carve an exception out of a deny rule", a trailing ` *` also matches the bare command, and deny rules apply to a command nested in a subshell or behind `&&`, `;` or `|` (`code.claude.com/docs/en/permissions.md`, read 2026-12-04 and 2026-12-05). That they also beat the S command's `allowed-tools` is read from that general rule, not stated for commands; the uncounted call tests it. The driver refuses a call unless the deny list is exactly `DENY` and the file's sha is the registered one.

**After the stage** (finished, stopped or refused for good), the main session puts back `_build/stage5-settings-before.json` as the profile's settings and checks the two are the same byte for byte, since other tasks of the profile were measured without these rules.

**2. Refusals are read from every place the host records them:** a `permission_denied` event, the final result message's `permission_denials`, and an error tool result whose text asks for approval or says a permission was denied or not granted (the wordings the regular expression of `deniedIds` lists; only the approval wording has been seen in a stream). Stage 4 found that a refusal inside a sub-agent reached only the last two (entry 133). This changes `ranCode` and `refusals` only; it was tested on Stage 4's two streams (K: two refusals, no code run; S: none, `npx vitest run` run), on the 143 tests of the stream readings and on the simulation below.

**3. Gate question 2 reads both sides.** Both sides meet the same rules, so code run without a refusal, in the sense of question 2, on either side means a rule did not hold where it should: the gate says no, the point reads "not compared under equal permissions", and the stage stops for the owner. Questions 1, 3 and 4 are as in Stage 4. In the counted sessions, the permissions reading is as in Stage 4.

**4. Window and cap.** Not before 2026-12-05T00:00Z and not before this file is in `main`'s HEAD; a weekly reading of 70% or a five-hour reading of 85% refuses the next call, as in Stage 4. At registration the weekly reading was 50% (hand reading, 2026-12-05). What 18 sessions take of it is not measured; Stage 4's two sessions were estimated by the host at 0.18 and 0.19 dollars each, and the two readings around them (6% by hand before, 0.05 in its stream) are too coarse to give their share.

**5. The runner's folder.** Stage 4's results folder for this task and variant exists, so the runner names this stage's folders with a suffix; the driver takes the one folder each call creates, as before.

## What this cannot say, besides Stage 4's list

A deny rule matches the command text after the host splits compound commands and strips wrappers; a program called by another path (`./node_modules/.bin/vitest`, `/usr/bin/node`), through `bash -c "…"`, or `git` with an option before its subcommand (`git -C . checkout`) may not match it (the same page). Gate question 2 reads those forms too, so a rule that does not hold shows there and stops the stage. The fixture has no `node_modules`, so even an unrefused test run would fail; the gate reads the permission, not the outcome.

## Tested before registration

Readings: Stage 4's two streams read again (above); the 143 tests of Stage 4's stream readings pass on `_build/stage5-lib.cjs`. Driver and scorer: Stage 4's simulation with a fake runner on old `review-01` streams, 42 checks of 42, among them the four new refusals (the registration not in HEAD, the settings changed, the deny list one rule short, the deny list absent).

## Hashes of the untracked files

sha256, first 16 digits, checked by hand before the first call and after the last.

| File | sha256 (16) |
|---|---|
| `_build/stage5-runs.cjs` | `07e62ef1e3c8cbda` |
| `_build/stage5-lib.cjs` | `1106d837da942a58` |
| `_build/stage5-score.cjs` | `60f03c8b32cbd13c` |
| `_build/stage5-trees.json` | `f4f9f5d578b61526` (Stage 4's trees and clones, unchanged, and the settings' sha) |
| `_build/profile/claude/settings.json` | `1a5e136fe28278e0` |
| `_build/stage5-settings-before.json` | `7e1deddcbc08cfff` |
