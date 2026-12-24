import { papers, samples, crop, render } from './print.js';
const $ = (selector) => document.querySelector(selector);

samples();
const snow = $('#snow');
for (let i = 0; i < 85; i++) {
  const flake = document.createElement('i');
  flake.style.cssText = `left:${Math.random() * 100}%;width:${1 + Math.random() ** 2 * 4}px;opacity:${0.2 + Math.random() * 0.6};animation-duration:${9 + Math.random() * 16}s;animation-delay:-${Math.random() * 25}s`;
  snow.append(flake);
}
function setSnow(on) {
  snow.hidden = !on;
  $('#snow-toggle').setAttribute('aria-pressed', on);
}
setSnow(!matchMedia('(prefers-reduced-motion: reduce)').matches);
$('#snow-toggle').onclick = () => setSnow(snow.hidden);

const dialog = $('dialog');
function showDialog(title, message, action = null, label = '확인') {
  $('#dialog-title').textContent = title;
  $('#message').textContent = message;
  $('#steps').hidden = title !== '이용 방법';
  $('#confirm').textContent = label;
  $('#confirm').onclick = () => {
    dialog.close();
    action?.();
  };
  dialog.showModal();
}
$('#help').onclick = () =>
  showDialog('이용 방법', '사진은 서버에 전송되지 않아요. 페이지를 닫기 전에 저장해 주세요.');
$('#close-dialog').onclick = () => dialog.close();

const video = $('video');
const photos = Array(4).fill(null);
const slots = $('#slots');
let selected = null;
let stream;
let cameraRequest = 0;
let connecting = false;
let running = false;
let pendingTick;
let facing = 'user';
let paper = papers[0];
let sessionDate;

function show(id) {
  for (const page of document.querySelector('main').children) {
    page.toggleAttribute('hidden', page.id !== id);
  }
  window.scrollTo(0, 0);
  $('#' + id + ' h2, #' + id + ' #start')?.focus({ preventScroll: true });
}

function home() {
  stopCamera();
  photos.fill(null);
  $('#still').replaceChildren();
  slots.replaceChildren();
  $('#print').width = 1;
  $('#print').height = 1;
  selected = null;
  sessionDate = null;
  paper = papers[0];
  $('#date').checked = true;
  show('home');
}

function leave() {
  stopCamera();
  if (!photos.some(Boolean)) return home();
  updateStudio();
  showDialog(
    '처음으로 돌아갈까요?',
    '지금 만든 네컷은 이 페이지에서 사라져요. 저장한 파일은 그대로 남아요.',
    home,
    '처음으로',
  );
}
$('#leave').onclick = $('#reset').onclick = leave;

function updateStudio(message = '') {
  const count = photos.filter(Boolean).length;
  const target = selected ?? photos.indexOf(null);
  const live = Boolean(stream);
  const status = $('.status');
  slots.replaceChildren();
  photos.forEach((photo, i) => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', i + 1 + (photo ? '번째 사진 교체' : '번째 빈칸'));
    button.setAttribute('aria-pressed', String(selected === i));
    button.classList.toggle('target', target === i);
    button.disabled = running || !photo;
    if (photo) button.append(photo);
    else button.textContent = String(i + 1);
    button.onclick = () => {
      selected = selected === i ? null : i;
      if (selected === null && count === 4) stopCamera();
      updateStudio();
    };
    slots.append(button);
  });

  $('#still').replaceChildren();
  if (!live && !connecting && count && !message) {
    const preview = selected ?? photos.findLastIndex(Boolean);
    const still = document.createElement('canvas');
    still.width = 1056;
    still.height = 792;
    still.getContext('2d').drawImage(photos[preview], 0, 0);
    $('#still').append(still);
  }
  status.textContent =
    message ||
    (connecting
      ? '카메라 권한을 허용해 주세요'
      : !live && !count
        ? '카메라를 켜거나 앨범에서 사진을 골라주세요'
        : '');
  status.hidden = !status.textContent;
  video.hidden = !live;
  $('#flip').hidden = !live || running;
  $('#timer').hidden = !live;
  $('#timer').disabled = running;
  $('#add').disabled = running;
  $('#add').lastChild.textContent = selected === null ? '사진 추가' : '사진 교체';
  $('#shoot').disabled = connecting;
  $('#shoot span').textContent = running
    ? '촬영 중지'
    : connecting
      ? '연결 중'
      : !live
        ? '카메라 켜기'
        : selected !== null
          ? '다시 찍기'
          : 4 - count + '컷 촬영';
  $('#done').hidden = running || count !== 4;
  $('.controls').hidden = count === 4 && selected === null;
  $('#tip').textContent = running
    ? target + 1 + '번째 컷을 찍고 있어요'
    : selected !== null
      ? selected + 1 + '번째 사진을 다시 찍거나 교체하세요'
      : count === 4
        ? '바꾸고 싶은 사진을 선택하세요'
        : count
          ? 4 - count + '장 더 찍거나 앨범에서 추가하세요'
          : live
            ? '타이머에 맞춰 네 장을 연속으로 찍어요'
            : '사진은 이 기기에서만 처리돼요';
}

function stopSequence() {
  clearTimeout(pendingTick);
  running = false;
  $('.counter').textContent = '';
}
function stopCamera() {
  stopSequence();
  cameraRequest++;
  connecting = false;
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
}
async function connect() {
  stopCamera();
  const request = cameraRequest;
  if (!navigator.mediaDevices?.getUserMedia) {
    updateStudio('카메라는 HTTPS 또는 localhost에서 사용할 수 있어요. 앨범 사진으로도 만들 수 있어요.');
    return;
  }
  connecting = true;
  updateStudio();
  try {
    const next = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1440 }, height: { ideal: 1080 } },
      audio: false,
    });
    if (request !== cameraRequest) {
      next.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = next;
    const [track] = next.getVideoTracks();
    track.onended = () => {
      if (cameraRequest !== request) return;
      stopCamera();
      updateStudio('카메라 연결이 끊겼어요. 다시 켜주세요.');
    };
    facing = track.getSettings().facingMode || facing;
    video.classList.toggle('mirror', facing === 'user');
    video.srcObject = next;
    video.hidden = false;
    await video.play();
    if (request !== cameraRequest) return;
    connecting = false;
    updateStudio();
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    if (request === cameraRequest)
      $('#flip').disabled = devices.filter((d) => d.kind === 'videoinput').length < 2;
  } catch (error) {
    if (request !== cameraRequest) return;
    stopCamera();
    updateStudio(
      error.name === 'NotAllowedError'
        ? '카메라 권한이 꺼져 있어요. 브라우저에서 허용한 뒤 다시 켜거나 앨범 사진을 추가하세요.'
        : '카메라를 연결할 수 없어요. 다른 앱에서 사용 중인지 확인하거나 앨범 사진을 추가하세요.',
    );
  }
}
$('#start').onclick = () => {
  show('studio');
  connect();
};
$('#flip').onclick = () => {
  facing = facing === 'user' ? 'environment' : 'user';
  connect();
};
function tick(seconds) {
  if (seconds > 0) {
    $('.counter').textContent = seconds;
    pendingTick = setTimeout(() => tick(seconds - 1), 1000);
    return;
  }
  if (!stream || video.readyState < 2 || video.paused) {
    stopCamera();
    updateStudio('카메라 영상을 확인할 수 없어요. 다시 켜주세요.');
    return;
  }
  const index = selected ?? photos.indexOf(null);
  photos[index] = crop(video, facing === 'user');
  $('.counter').textContent = '✓';
  if (selected !== null || photos.every(Boolean)) {
    stopSequence();
    selected = null;
    if (photos.every(Boolean)) return review();
    updateStudio();
    return;
  }
  updateStudio();
  pendingTick = setTimeout(() => tick(Number($('#timer').value)), 450);
}
$('#shoot').onclick = () => {
  if (!stream) return connect();
  if (running) {
    stopSequence();
    updateStudio();
    return;
  }
  running = true;
  updateStudio();
  tick(Number($('#timer').value));
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (stream || connecting)) {
    stopCamera();
    updateStudio();
  }
});
window.addEventListener('pagehide', stopCamera);

const files = $('#files');
$('#import').onclick = $('#add').onclick = () => {
  files.multiple = selected === null && photos.filter(Boolean).length < 3;
  files.value = '';
  files.click();
};
files.onchange = async () => {
  const list = Array.from(files.files);
  if (!list.length) return;
  files.value = '';
  stopCamera();
  const available = selected === null ? photos.flatMap((p, i) => (p ? [] : [i])) : [selected];
  const notices = new Set();
  if (list.length > available.length) notices.add('앞에서부터 ' + available.length + '장만 사용했어요.');
  $('main').inert = true;
  for (const [i, file] of list.slice(0, available.length).entries()) {
    const image = new Image();
    image.src = URL.createObjectURL(file);
    try {
      await image.decode();
      photos[available[i]] = crop(image);
    } catch {
      notices.add('사진을 읽지 못했어요. JPG나 PNG 파일로 다시 선택해 주세요.');
    } finally {
      URL.revokeObjectURL(image.src);
    }
  }
  $('main').inert = false;
  selected = null;
  if (photos.every(Boolean)) review();
  else {
    show('studio');
    updateStudio();
  }
  if (notices.size) showDialog('앨범 사진', [...notices].join(' '));
};

async function repaint() {
  $('#notice').textContent = '';
  for (const [i, button] of Array.from($('.colors').children).entries()) {
    button.setAttribute('aria-pressed', papers[i] === paper);
  }
  $('#save').disabled = true;
  await render($('#print'), photos, paper, $('#date').checked ? sessionDate : '');
  $('#save').disabled = false;
}
function review() {
  stopCamera();
  const now = new Date();
  sessionDate ??= [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0').split('').join(' '))
    .join('  .  ');
  selected = null;
  show('review');
  repaint();
}
for (const color of papers) {
  const button = document.createElement('button');
  button.style.backgroundColor = color.base;
  button.style.color = color.ink;
  button.setAttribute('aria-label', color.name);
  button.title = color.name;
  button.onclick = () => {
    paper = color;
    repaint();
  };
  $('.colors').append(button);
}
$('#date').onchange = repaint;
$('#change').onclick = () => {
  show('studio');
  updateStudio();
};
$('#done').onclick = review;
$('#save').onclick = async () => {
  const button = $('#save');
  button.disabled = true;
  const output = document.createElement('canvas');
  await render(output, photos, paper, $('#date').checked ? sessionDate : '', 1);
  output.toBlob((blob) => {
    button.disabled = false;
    if (!blob) {
      $('#notice').textContent = '저장에 실패했어요. 다시 시도해 주세요.';
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Merry-Christmas-' + Date.now() + '.png';
    link.click();
    $('#notice').textContent = '다운로드 폴더를 확인해 주세요.';
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }, 'image/png');
};
