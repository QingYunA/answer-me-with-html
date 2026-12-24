// What am does when ElevenLabs refuses its default voice (paid_plan_required on the free plan, voice_not_found when it is gone),
// and when the system voice writes only silence (macOS say in a sandbox exits 0 with a WAV that has no samples).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

// Stands in for both say and espeak-ng, so the tests need neither and never run the real one. A line that matches a pattern
// in the file `silent` gets a WAV without samples.
const FAKE_VOICE = `#!/bin/sh
bin="$(dirname "$0")"
out=
text=
while [ $# -gt 0 ]; do
  case "$1" in -o|-w) out="$2" ;; -f) text="$2" ;; esac
  shift
done
[ -n "$out" ] || exit 0
clip=clip.wav
if grep -q -f "$bin/silent" "$text"; then clip=empty.wav; fi
cp "$bin/$clip" "$out"
`;
const noFakeVoice = process.platform === 'win32' && 'the fake system voice is a shell script';

let dir;
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'am-voice-fallback-'));
  mkdirSync(join(dir, 'bin'));
  mkdirSync(join(dir, 'empty'));
  writeFileSync(join(dir, 'bin', 'clip.wav'), wav(clip(SYSTEM)));
  writeFileSync(join(dir, 'bin', 'empty.wav'), wav(new Int16Array(0)));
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
// silent: a grep pattern for the lines the system voice reads as silence.
async function run(args, { replies = [FREE_PLAN], env = {}, stdin = DRAFT, systemVoice = true, silent = '', home = mkdtempSync(join(dir, 'home-')) } = {}) {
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
  writeFileSync(join(dir, 'bin', 'silent'), silent && `${silent}\n`);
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

test('voice fallback: am patch keeps the error and the page when no system voice can take over', async () => {
  const r = await patchVoiced('patch-no-system.html', [], { systemVoice: false });
  assert.equal(r.code, 1, r.err);
  assert.match(r.err, /✗ Voice-over failed: ElevenLabs returned 402: /);
  assert.deepEqual(notices(r), []);
  assert.deepEqual(amplitudes(page('patch-no-system.html')), [ELEVEN]);
});

const NO_KEY = { ELEVENLABS_API_KEY: '' };
const ALL = '.';
const cacheFiles = (home) => readdirSync(join(home, 'cache', 'tts')).map((f) => join(home, 'cache', 'tts', f));

function assertCaptionsOnly(r, name) {
  assert.equal(r.code, 0, r.err);
  assert.doesNotMatch(page(name), /<html[^>]* data-voice=|data:audio/);
  assert.match(r.out, /voice: none \(captions only\)/);
  const { 1: data } = page(name).match(/id="amv-data">(.*?)<\/script>/);
  const beats = JSON.parse(data).segments.flatMap((s) => s.beats);
  assert.equal(beats.length, LINES);
  for (const b of beats) assert.ok(b.end > b.start, `${b.start} to ${b.end}`);
  assert.match(notices(r).at(-1), /^! The system voice \((say|espeak-ng)\) wrote only silence, so the video has captions only\. This happens inside a sandbox: run am video again outside it to add narration\.$/);
}

function assertSilenceStopped(r) {
  assert.equal(r.code, 1, r.err);
  assert.match(r.err, /✗ Voice-over failed: The system voice \((say|espeak-ng)\) wrote only silence, which happens inside a sandbox; run am again outside it\. Add --voice off for captions only/);
}

test('silent system voice: an automatic voice choice makes the video with captions only and says so', { skip: noFakeVoice }, async () => {
  const r = await run(['video', '-', '-o', 'silent-auto.html'], { env: NO_KEY, silent: ALL });
  assertCaptionsOnly(r, 'silent-auto.html');
  assert.equal(notices(r).length, 1, r.err);
});

test('silent system voice: the switch from a refused ElevenLabs voice ends with captions only too', { skip: noFakeVoice }, async () => {
  const r = await run(['video', '-', '-o', 'silent-switch.html'], { silent: ALL });
  assertCaptionsOnly(r, 'silent-switch.html');
  assert.equal(notices(r).length, 2, r.err);
  assert.match(notices(r)[0], /^! ElevenLabs refused its default voice/);
});

test('silent system voice: --voice system and the config value system stop without a file', { skip: noFakeVoice }, async () => {
  const home = mkdtempSync(join(dir, 'home-'));
  assert.equal((await run(['config', 'set', 'voice', 'system'], { home })).code, 0);
  for (const [name, args, options] of [['silent-flag.html', ['--voice', 'system'], {}], ['silent-config.html', [], { home }]]) {
    const r = await run(['video', '-', '-o', name, ...args], { silent: ALL, ...options });
    assertSilenceStopped(r);
    assert.deepEqual(notices(r), []);
    assert.equal(existsSync(join(dir, name)), false, 'no page is written');
  }
});

test('silent system voice: am patch stops and leaves the voiced page as it was', { skip: noFakeVoice }, async () => {
  const name = 'silent-patch.html';
  assert.equal((await run(['video', '-', '-o', name], { env: NO_KEY })).code, 0);
  const made = page(name);
  assert.match(made, /<html[^>]* data-voice="system"/);
  const old = made.replace(' data-voice="system"', '');
  for (const [before, args] of [[made, []], [made, ['--voice', 'auto']], [old, []]]) {
    writeFileSync(join(dir, name), before);
    const r = await run(['patch', name, '--panel', 'Handshake', '--no-open', ...args], { env: NO_KEY, silent: ALL, stdin: '- one\n> A new line.\n' });
    assertSilenceStopped(r);
    assert.deepEqual(notices(r), []);
    assert.ok(page(name) === before, 'the page is unchanged');
  }
});

test('silent system voice: one silent line among good ones keeps the narration and is not cached', { skip: noFakeVoice }, async () => {
  const home = mkdtempSync(join(dir, 'home-'));
  const r = await run(['video', '-', '-o', 'silent-line.html'], { env: NO_KEY, home, silent: 'SYN-ACK' });
  assert.equal(r.code, 0, r.err);
  assert.match(page('silent-line.html'), /<html[^>]* data-voice="system"/);
  assert.deepEqual(amplitudes(page('silent-line.html')), [SYSTEM]);
  assert.deepEqual(notices(r), []);
  assert.equal(cacheFiles(home).length, LINES - 1);

  // The silent line is the only one read this time.
  const again = await run(['video', '-', '-o', 'silent-line.html'], { env: NO_KEY, home, silent: 'SYN-ACK' });
  assert.equal(again.code, 0, again.err);
  assert.deepEqual(amplitudes(page('silent-line.html')), [SYSTEM]);
  assert.deepEqual(notices(again), []);
});

test('silent system voice: lines from the cache do not count as read', { skip: noFakeVoice }, async () => {
  const home = mkdtempSync(join(dir, 'home-'));
  assert.equal((await run(['video', '-', '-o', 'cached.html'], { env: NO_KEY, home })).code, 0);
  const all = await run(['video', '-', '-o', 'cached.html', '--voice', 'system'], { env: NO_KEY, home, silent: ALL });
  assert.equal(all.code, 0, all.err);
  assert.deepEqual(amplitudes(page('cached.html')), [SYSTEM]);
  assertSilenceStopped(await run(['video', '-', '-o', 'one-new.html', '--voice', 'system'], { env: NO_KEY, home, silent: ALL, stdin: `${DRAFT}> One new line.\n` }));
});

test('silent system voice: silence is never cached, and an old silent clip is read again', { skip: noFakeVoice }, async () => {
  const home = mkdtempSync(join(dir, 'home-'));
  assert.equal((await run(['video', '-', '-o', 'cache.html'], { env: NO_KEY, home, silent: ALL })).code, 0);
  assert.deepEqual(cacheFiles(home), []);

  assert.equal((await run(['video', '-', '-o', 'cache.html'], { env: NO_KEY, home })).code, 0);
  const files = cacheFiles(home);
  assert.equal(files.length, LINES);
  for (const file of files) writeFileSync(file, Buffer.alloc(1764));
  const r = await run(['video', '-', '-o', 'cache.html'], { env: NO_KEY, home });
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(amplitudes(page('cache.html')), [SYSTEM]);
  for (const file of files) assert.ok(readFileSync(file).some(Boolean), 'the silent clip is replaced');
});
