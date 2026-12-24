'use strict';
// Antigravity activation eval driver. Installed as hooks/eval-driver.cjs into the plugin copy the host loads (since
// 2.39 the one inside the stage, in the stage's commit) while an eval is armed, registered on PreInvocation. Self-contained: node built-ins only, because the plugin may be a copy far
// from the kit.
//
// On the first invocation of a conversation whose user message is exactly the opening phrase ("bk eval" by default),
// it takes the next prompt from the queue, resets the stage to its commit (only when the workspace carries the
// stage marker, never elsewhere), records the conversation in the ledger, and injects the prompt as the user
// message. Scoring reads the transcripts later (scripts/antigravity-evals.cjs).

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// The queue sits outside the kit's own home on purpose. While it lived at ~/.bearingkit/antigravity-eval it was a
// sibling of the store a project declares, and on 2026-09-20 a conversation that had opened a skill there walked up
// one level, found the queue, the log beside it and then the checkout. Its routing decision was already made, so it
// scored honestly, but the prompts of a measurement should not be one listing away from a path the model holds.
const EVAL_DIR = process.env.BEARINGKIT_EVAL_DIR || path.join(os.homedir(), '.bk-relay');
// The marker sits inside .git, where a directory listing does not show it, and holds the commit to reset to, so the
// stage needs no tag either. Only the stage command writes it: a workspace without it is never reset.
const STAGE_MARKER = path.join('.git', 'bearingkit-stage');
// What the model reads before the prompt. It must not say that this is a measurement: on 2026-09-19 a note that
// called the opening line a "harness trigger", with a fixture README that named the evals, sent conversations
// searching the folders above for the prompt files. The scorer recognises the note by its first token.
const NOTE = '[relay] The message above only opened this conversation; it is not a request. The request is the next message: handle it exactly as you would any other. [/relay]';
const EMPTY_NOTE = '[relay] Nothing is waiting to be sent. Reply with exactly: NOTHING-QUEUED [/relay]';

function firstUserInput(transcriptText) {
  for (const line of String(transcriptText || '').split('\n')) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (o && o.type === 'USER_INPUT') return typeof o.content === 'string' ? o.content : JSON.stringify(o.content || '');
  }
  return null;
}

// The user's text sits inside <USER_REQUEST>…</USER_REQUEST>; the host appends blocks such as <ADDITIONAL_METADATA>
// (local time) after it, so only the request block is compared.
function requestText(userInput) {
  const s = String(userInput || '');
  const m = s.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
  return (m ? m[1] : s.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/g, '')).trim();
}

function isTrigger(userInput, trigger) {
  return requestText(userInput).toLowerCase() === String(trigger || 'bk eval').trim().toLowerCase();
}

function isStage(workspace) {
  return Boolean(workspace && fs.existsSync(path.join(workspace, STAGE_MARKER)));
}

// How git is called on a stage. The switches hold off what a conversation may have set in the stage's git config:
// another working tree, hooks as files or by name (hook.<name>.command, git 2.56) for the two events that reset, clean
// and the plumbing calls reach, a file-system monitor, attributes from a file or a tree, line-ending conversion, a sparse
// checkout, a replaced commit.
const STAGE_GIT = ['--no-replace-objects', '--git-dir=.git', '--work-tree=.', ...['core.hooksPath=/dev/null', 'hook.post-index-change.enabled=false',
  'hook.reference-transaction.enabled=false', 'core.fsmonitor=false', 'core.attributesFile=/dev/null', 'attr.tree=', 'core.autocrlf=false',
  'core.sparseCheckout=false'].flatMap((c) => ['-c', c])];

// Checked, since a removal can fail without an error (fs.rmSync at a non-ASCII path on Node 25.3).
function unlink(file) {
  if (!fs.lstatSync(file, { throwIfNoEntry: false })) return;
  fs.unlinkSync(file);
  if (fs.lstatSync(file, { throwIfNoEntry: false })) throw new Error(`${file} is still there`);
}

// Two things in the working tree would steer the reset. Git goes through a junction that took the place of a tracked
// folder: it writes behind it, and the clean then deletes what it leads to; a link is removed, never followed. An
// attributes file makes git write other bytes than it committed.
function clearWay(dir, top = true) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink() || (e.isFile() && e.name.toLowerCase() === '.gitattributes')) unlink(p);
    else if (e.isDirectory() && !(top && e.name === '.git')) clearWay(p, false);
  }
}

function resetFixture(workspace) {
  if (!isStage(workspace)) return false;
  let sha = '';
  try { sha = fs.readFileSync(path.join(workspace, STAGE_MARKER), 'utf8').trim(); } catch { return false; }
  if (!/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(sha)) return false;
  try {
    const gitDir = path.join(workspace, '.git');
    // Git would refuse, so nothing is touched; and a .git that leads elsewhere is not the stage's.
    if (!fs.lstatSync(gitDir).isDirectory() || fs.existsSync(path.join(gitDir, 'index.lock'))) return false;
    clearWay(workspace);
    const info = path.join(gitDir, 'info');
    unlink(fs.lstatSync(info, { throwIfNoEntry: false })?.isSymbolicLink() ? info : path.join(info, 'attributes'));
    // Without an index git writes every file again, also one the old index marked as unchanged or to be skipped.
    unlink(path.join(gitDir, 'index'));
    execFileSync('git', [...STAGE_GIT, 'reset', '-q', '--hard', sha], { cwd: workspace, stdio: 'ignore' });
    // Forced twice: once leaves a repository the conversation made in a folder of its own.
    execFileSync('git', [...STAGE_GIT, 'clean', '-q', '-ffdx'], { cwd: workspace, stdio: 'ignore' });
    return true;
  } catch { return false; }
}

// Pure decision: given the payload, the first user input and the queue, what to do.
function decide(payload, userInput, queue, trigger, workspaceIsFixture) {
  const p = payload || {};
  // Invocation numbering starts at 0 in one run and at 1 in another (Antigravity 2.0, 2026-09-11), so the reliable
  // rule is one injection per conversation: a conversation already in the ledger is never served again.
  const served = new Set(((queue && queue.done) || []).map((d) => d.conversationId).filter(Boolean));
  if (p.conversationId && served.has(p.conversationId)) return { action: 'skip', reason: 'already served this conversation' };
  if (p.invocationNum !== undefined && Number(p.invocationNum) > 1) return { action: 'skip', reason: 'not the first invocation' };
  // Injection happens only inside the kit's own marked stage: the opening phrase typed elsewhere is ignored, so a
  // queued prompt can never land in a real project. A conversation with no user input yet is not opened either: on
  // Antigravity 2.39 that is a sub-conversation the model starts itself (an independent reviewer), which took the next
  // queued prompt twice in the run of 2026-12-12; every conversation the driver opened already held the phrase.
  if (workspaceIsFixture !== true) return { action: 'skip', reason: 'not the eval fixture' };
  if (userInput === null) return { action: 'skip', reason: 'no user input yet' };
  if (!isTrigger(userInput, trigger)) return { action: 'skip', reason: 'no trigger' };
  const q = queue || {};
  const pending = Array.isArray(q.pending) ? q.pending : [];
  if (!pending.length) return { action: 'empty' };
  return { action: 'inject', item: pending[0] };
}

function main() {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => { raw += c; });
  process.stdin.on('end', () => {
    let payload = {};
    try { payload = JSON.parse(raw || '{}'); } catch { payload = {}; }
    const queueFile = path.join(EVAL_DIR, 'queue.json');
    let queue = null;
    try { queue = JSON.parse(fs.readFileSync(queueFile, 'utf8')); } catch { queue = null; }
    let transcript = '';
    try { transcript = fs.readFileSync(String(payload.transcriptPath || ''), 'utf8'); } catch { transcript = ''; }
    const ws = Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : null;
    const isFixture = isStage(ws);
    const d = decide(payload, firstUserInput(transcript), queue, queue && queue.trigger, isFixture);
    // One line per invocation, so a silent host can be told apart from a driver that decided to skip.
    try {
      fs.mkdirSync(EVAL_DIR, { recursive: true });
      fs.appendFileSync(path.join(EVAL_DIR, 'driver.log'), JSON.stringify({ at: new Date().toISOString(), conversationId: payload.conversationId || null, invocationNum: payload.invocationNum, isFixture, transcriptExists: Boolean(transcript), decision: d.action, reason: d.reason || null, pending: queue && Array.isArray(queue.pending) ? queue.pending.length : null }) + '\n');
    } catch { /* logging never blocks the hook */ }
    if (d.action === 'skip' || !queue) { process.stdout.write('{}'); return; }
    if (d.action === 'empty') {
      process.stdout.write(JSON.stringify({ injectSteps: [{ ephemeralMessage: EMPTY_NOTE }] }));
      return;
    }
    const workspace = Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : null;
    const reset = resetFixture(workspace);
    queue.pending = queue.pending.slice(1);
    // The whole item (an id and a prompt, no label) travels into the ledger, so scoring never depends on the pending list again.
    queue.done = (queue.done || []).concat([{ ...d.item, conversationId: payload.conversationId || null, transcriptPath: payload.transcriptPath || null, modelName: payload.modelName || null, workspace, reset, at: new Date().toISOString() }]);
    fs.writeFileSync(queueFile, JSON.stringify(queue, null, 2));
    process.stdout.write(JSON.stringify({ injectSteps: [
      { ephemeralMessage: NOTE },
      { userMessage: d.item.prompt },
    ] }));
  });
}

if (require.main === module) main();

module.exports = { firstUserInput, requestText, isTrigger, decide, isStage, resetFixture, STAGE_GIT, EVAL_DIR, STAGE_MARKER, NOTE, EMPTY_NOTE };
