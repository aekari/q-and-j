'use strict';
const $ = id => document.getElementById(id);
const audio = $('audio');
let urls = [];
let loading = false;
const fromBase64 = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

async function unlock(password) {
  const response = await fetch('content.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('network');
  const envelope = await response.json();
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: fromBase64(envelope.salt), iterations: envelope.iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.data));
  return JSON.parse(new TextDecoder().decode(plain));
}

$('unlock-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (loading) return;
  loading = true;
  $('enter').disabled = true;
  $('enter').textContent = 'Opening…';
  $('unlock-status').textContent = '';
  try {
    const content = await unlock($('password').value);
    for (const [id, asset] of [['photo', content.photo], ['audio', content.audio]]) {
      const url = URL.createObjectURL(new Blob([fromBase64(asset.data)], { type: asset.type }));
      urls.push(url);
      $(id).src = url;
    }
    $('page-heading').textContent = content.heading || '';
    $('recording-heading').textContent = content.caption || '';
    $('photo').alt = content.alt || 'Photo';
    $('password').value = '';
    $('entrance').hidden = true;
    $('album').hidden = false;
    $('photo').focus({ preventScroll: true });
    audio.load();
  } catch (error) {
    $('unlock-status').textContent = error.name === 'OperationError' ? 'That password didn’t work. Try again.' : 'The page couldn’t open. Check your connection and try again.';
    $('password').focus();
  } finally {
    loading = false;
    $('enter').disabled = false;
    $('enter').textContent = 'Enter';
  }
});

$('lock').addEventListener('click', () => {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  $('photo').removeAttribute('src');
  $('photo').alt = 'Photo';
  $('page-heading').textContent = '';
  $('recording-heading').textContent = '';
  urls.forEach(url => URL.revokeObjectURL(url));
  urls = [];
  $('listen').disabled = true;
  $('listen').textContent = 'Listen';
  $('seek').disabled = true;
  $('seek').value = 0;
  $('elapsed').textContent = $('duration').textContent = '0:00';
  $('audio-status').textContent = '';
  $('album').hidden = true;
  $('entrance').hidden = false;
  $('password').focus();
});

$('listen').addEventListener('click', async () => {
  if (!audio.paused) return audio.pause();
  if (audio.ended) audio.currentTime = 0;
  try { await audio.play(); $('audio-status').textContent = ''; }
  catch { $('audio-status').textContent = 'The recording couldn’t play. Please try again.'; }
});
audio.addEventListener('loadedmetadata', () => {
  if (!Number.isFinite(audio.duration)) return;
  $('duration').textContent = formatTime(audio.duration);
  $('seek').max = audio.duration;
  $('seek').disabled = false;
  $('listen').disabled = false;
});
audio.addEventListener('timeupdate', () => {
  $('elapsed').textContent = formatTime(audio.currentTime);
  $('seek').value = audio.currentTime;
  $('seek').setAttribute('aria-valuetext', `${formatTime(audio.currentTime)} of ${formatTime(audio.duration || 0)}`);
});
audio.addEventListener('play', () => { $('listen').textContent = 'Pause'; });
audio.addEventListener('pause', () => { $('listen').textContent = audio.currentTime > 0 && !audio.ended ? 'Resume' : 'Listen'; });
audio.addEventListener('ended', () => { $('listen').textContent = 'Replay'; });
audio.addEventListener('error', () => { if (audio.hasAttribute('src')) $('audio-status').textContent = 'The recording couldn’t load. Lock the page and try opening it again.'; });
$('seek').addEventListener('input', () => { audio.currentTime = Number($('seek').value); });
