import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../create-video.html', import.meta.url), 'utf8');

test('video creator keeps text-only workflow and makes images/audio optional', () => {
  assert.match(html, /id="photos" type="file" accept="image\/\*" multiple/);
  assert.match(html, /id="audioTrack" type="file" accept="audio\/\*"/);
  assert.match(html, /النص وحده دون رفع صور/);
  assert.match(html, /التعليق الصوتي أو الموسيقى \(اختياري\)/);
});

test('audio is bounded, locally processed, and mixed into the recording stream', () => {
  assert.match(html, /selectedAudio\.size>25\*1024\*1024/);
  assert.match(html, /URL\.createObjectURL\(selectedAudio\)/);
  assert.match(html, /createMediaElementSource\(audioElement\)/);
  assert.match(html, /createMediaStreamDestination\(\)/);
  assert.match(html, /audioDestination\.stream\.getAudioTracks\(\)/);
  assert.match(html, /audioElement\.play\(\)/);
  assert.match(html, /URL\.revokeObjectURL\(audioUrl\)/);
  assert.match(html, /لا تُرفع ملفاتك إلى خوادم الموقع/);
});

test('export keeps the actual MP4 or WebM extension based on recorded MIME type', () => {
  assert.match(html, /const isMp4=finalMime\.toLowerCase\(\)\.startsWith\('video\/mp4'\)/);
  assert.match(html, /const extension=isMp4\?'mp4':'webm'/);
});

test('audio validation failures show specific guidance instead of recorder troubleshooting', () => {
  for (const code of ['audio_too_large', 'invalid_audio_type', 'audio_not_supported', 'audio_load_failed']) {
    assert.match(html, new RegExp(code + `:'[^']+'`));
  }
  assert.match(html, /تعذر تسجيل الفيديو باستخدام صيغ التسجيل المتاحة/);
});

test('audio readiness handles mobile canplay events and times out with cleanup', () => {
  assert.match(html, /audioElement\.addEventListener\('canplay',onReady/);
  assert.match(html, /audioElement\.addEventListener\('loadeddata',onReady/);
  assert.match(html, /setTimeout\(\(\)=>finish\(new Error\('audio_load_timeout'\)\),15000\)/);
  assert.match(html, /audio_load_timeout:'[^']+'/);
  assert.match(html, /removeEventListener\('canplay',onReady\)/);
  assert.match(html, /clearTimeout\(timer\)/);
});
