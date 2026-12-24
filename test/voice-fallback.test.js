// What am does when ElevenLabs refuses its default voice (paid_plan_required on the free plan, voice_not_found when it is gone).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { readWav, wav, SAMPLE_RATE } from '../src/video/tts.js';
import { main } from '../src/cli.js';

const DRAFT = '---\ntitle: Handshake\nlang: en\n---\n## Handshake\n- one\n- two\n- three\n> The client sends SYN.\n> The server answers SYN-ACK.\n> The client confirms.\n';
const LINES = 3;
// Each source has its own amplitude, so the audio of a page shows who read it.
const ELEVEN = 1000;
const SYSTEM = 2000;
const clip = (amplitude) => new Int16Array(SAMPLE_RATE / 10).fill(amplitude);

// Stands in for both say and espeak-ng, so the tests need neither and never run the real one.
const FAKE_VOICE = `#!/bin/sh
out=
while [ $# -gt 0 ]; do
  case "$1" in -o|-w) out="$2" ;; esac
  shift
done
[ -z "$out" ] || cp "$(dirname "$0")/clip.wav" "$out"
`;
const noFakeVoice = process.platform === 'win32' && 'the fake system voice is a shell script';

let dir;
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'am-voice-fallback-'));
  mkdirSync(join(dir, 'bin'));
  mkdirSync(join(dir, 'empty'));
  writeFileSync(join(dir, 'bin', 'clip.wav'), wav(clip(SYSTEM)));
  for (const name of ['say', 'espeak-ng']) {
    writeFileSync(join(dir, 'bin', name), FAKE_VOICE);
    chmodSync(join(dir, 'bin', name), 0o755);
  }
});
after(() => rmSync(dir, { recursive: true, force: true }));

function sink() {
  let text = '';
  const stream = new Writable({ write(chunk, _enc, cb) { text += chunk; cb(); } });
  return { stream, get text() { return text; } };
}

const FREE_PLAN = [402, 'paid_plan_required'];

// replies: the HTTP status and error code of each ElevenLabs request in turn; the last one repeats.
async function run(args, { replies = [FREE_PLAN], env = {}, stdin = DRAFT, systemVoice = true, home = mkdtempSync(join(dir, 'home-')) } = {}) {
  const out = sink();
  const err = sink();
  const realFetch = globalThis.fetch;
  const realPath = process.env.PATH;
  let requests = 0;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /^https:\/\/api\.elevenlabs\.io\//);
    const [status, code] = replies[Math.min(requests++, replies.length - 1)];
    return status === 200 ? new Response(clip(ELEVEN).buffer) : new Response(JSON.stringify({ detail: { code, message: 'm' } }), { status });
  };
  process.env.PATH = systemVoice ? `${join(dir, 'bin')}${delimiter}${realPath}` : join(dir, 'empty');
  try {
    const code = await main(args, {
      stdout: out.stream, stderr: err.stream, stdin: Readable.from([stdin]), cwd: dir,
      env: { AM_HOME: home, AM_NO_OPEN: '1', AM_NO_UPDATE_CHECK: '1', ELEVENLABS_API_KEY: 'k', ...env },
    });
    return { code, out: out.text, err: err.text, requests };
  } finally {
    globalThis.fetch = realFetch;
    process.env.PATH = realPath;
  }
}

const page = (name) => readFileSync(join(dir, name), 'utf8');
const notices = (r) => r.err.split('\n').filter((l) => l.startsWith('!'));
const amplitudes = (html) => {
  const { 1: audio } = html.match(/data:audio\/wav;base64,([^"]+)"/);
  return [...new Set(readWav(Buffer.from(audio, 'base64')))].filter(Boolean);
};

function assertSystemVoice(r, name, [status, code] = FREE_PLAN) {
  assert.equal(r.code, 0, r.err);
  assert.match(page(name), /<html[^>]* data-voice="system"/);
  assert.deepEqual(amplitudes(page(name)), [SYSTEM], 'one voice reads the whole video');
  assert.match(r.err, new RegExp(`Voice-over: (say|espeak-ng), ${LINES} lines`));
  assert.match(r.out, /voice: (say|espeak-ng)/);
  assert.equal(notices(r).length, 1, r.err);
  assert.match(notices(r)[0], new RegExp(`^! ElevenLabs refused its default voice \\(${status} ${code}\\), so the system voice \\((say|espeak-ng)\\) .*ELEVENLABS_VOICE_ID.* run am video again`));
}

function assertStopped(r, name, [status, code] = FREE_PLAN) {
  assert.equal(r.code, 1, r.err);
  assert.match(r.err, new RegExp(`✗ Voice-over failed: ElevenLabs returned ${status}: .*${code}`));
  assert.deepEqual(notices(r), []);
  assert.equal(existsSync(join(dir, name)), false, 'no page is written');
}

for (const reply of [FREE_PLAN, [404, 'voice_not_found'], [403, 'voice_access_denied']]) {
  test(`voice fallback: ${reply.join(' ')} on the default ElevenLabs voice makes the whole video with the system voice`, { skip: noFakeVoice }, async () => {
    const name = `auto-${reply[1]}.html`;
    assertSystemVoice(await run(['video', '-', '-o', name], { replies: [reply] }), name, reply);
  });
}

test('voice fallback: a refusal after a line that worked still gives one voice for the whole video', { skip: noFakeVoice }, async () => {
  const r = await run(['video', '-', '-o', 'later.html'], { replies: [[200], FREE_PLAN] });
  assert.ok(r.requests >= 2, `${r.requests} requests`);
  assertSystemVoice(r, 'later.html');
});

test('voice fallback: without a system voice the video keeps captions only, and the notice says so', async () => {
  const r = await run(['video', '-', '-o', 'captions.html'], { systemVoice: false });
  assert.equal(r.code, 0, r.err);
  assert.doesNotMatch(page('captions.html'), /data-voice=|data:audio/);
  assert.match(r.out, /voice: none \(captions only\)/);
  assert.equal(notices(r).length, 1, r.err);
  assert.match(notices(r)[0], /^! ElevenLabs refused its default voice \(402 paid_plan_required\), .*captions only.*ELEVENLABS_VOICE_ID/);
});

for (const reply of [[401, 'invalid_api_key'], [402, 'insufficient_credits'], [403, 'model_access_denied'], [404, 'model_not_found'], [429, 'rate_limit_exceeded'], [500, 'internal_error']]) {
  test(`voice fallback: ${reply.join(' ')} stops the video as before`, async () => {
    const name = `auto-${reply[1]}.html`;
    assertStopped(await run(['video', '-', '-o', name], { replies: [reply] }), name, reply);
  });
}

test('voice fallback: a voice the user chose is never replaced', async () => {
  assertStopped(await run(['video', '-', '-o', 'own.html'], { env: { ELEVENLABS_VOICE_ID: 'mine' } }), 'own.html');
  assertStopped(await run(['video', '-', '-o', 'flag.html', '--voice', 'elevenlabs']), 'flag.html');

  const home = mkdtempSync(join(dir, 'home-'));
  assert.equal((await run(['config', 'set', 'voice', 'elevenlabs'], { home })).code, 0);
  assertStopped(await run(['video', '-', '-o', 'config.html'], { home }), 'config.html');
});

async function patchVoiced(name, args = [], options = {}) {
  const made = await run(['video', '-', '-o', name], { replies: [[200]] });
  assert.equal(made.code, 0, made.err);
  assert.match(page(name), /<html[^>]* data-voice="elevenlabs"/);
  assert.deepEqual(amplitudes(page(name)), [ELEVEN]);
  const stdin = '- one\n- two\n- three\n> A new first line.\n> A new second line.\n> A new third line.\n';
  return run(['patch', name, '--panel', 'Handshake', '--no-open', ...args], { stdin, ...options });
}

test('voice fallback: am patch of an ElevenLabs page switches when the default voice is refused', { skip: noFakeVoice }, async () => {
  assertSystemVoice(await patchVoiced('patch.html'), 'patch.html');
  assert.match(page('patch.html'), /A new first line/);
});

test('voice fallback: am patch keeps the error and the page when ElevenLabs is chosen by --voice or config', async () => {
  const home = mkdtempSync(join(dir, 'home-'));
  assert.equal((await run(['config', 'set', 'voice', 'elevenlabs'], { home })).code, 0);
  for (const [name, args, options] of [['patch-flag.html', ['--voice', 'elevenlabs'], {}], ['patch-config.html', [], { home }]]) {
    const r = await patchVoiced(name, args, options);
    assert.equal(r.code, 1, r.err);
    assert.match(r.err, /✗ Voice-over failed: ElevenLabs returned 402: /);
    assert.deepEqual(notices(r), []);
    assert.match(page(name), /<html[^>]* data-voice="elevenlabs"/);
    assert.doesNotMatch(page(name), /A new first line/);
  }
});
