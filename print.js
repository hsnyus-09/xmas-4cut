export const papers = [
  { name: '바닐라 크림', base: '#fff7e4', ink: '#ac1724', gold: '#bc8f43' },
  { name: '포레스트 그린', base: '#103e32', ink: '#fff1cd', gold: '#e8c580' },
  { name: '체리 레드', base: '#941220', ink: '#fff1cd', gold: '#f4d48e' },
  { name: '로즈 핑크', base: '#ffdadb', ink: '#9b142a', gold: '#a76c42' },
  { name: '미드나이트', base: '#18233e', ink: '#fff3e2', gold: '#e8c580' },
];

const holly = new Image();
holly.src = 'assets/holly.svg';
const ready = Promise.allSettled([holly.decode(), document.fonts.load('120px Greeting')]);

// Preserve the same centered 4:3 crop in the viewfinder, thumbnails and print.
export function crop(image, mirror = false) {
  const w = image.videoWidth || image.naturalWidth;
  const h = image.videoHeight || image.naturalHeight;
  const width = Math.min(w, (h * 4) / 3);
  const height = (width * 3) / 4;
  const canvas = document.createElement('canvas');
  canvas.width = 1056;
  canvas.height = 792;
  const ctx = canvas.getContext('2d');
  if (mirror) ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
  ctx.drawImage(image, (w - width) / 2, (h - height) / 2, width, height, 0, 0, 1056, 792);
  return canvas;
}

function sparkle(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size * 1.4);
  ctx.beginPath();
  ctx.moveTo(0, -1);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(0, 0, 1, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

// Use a smaller backing store for previews so mobile browsers can keep both prints in memory.
function compose(canvas, paper, date, drawPhoto, scale = 0.3) {
  canvas.width = 1200 * scale;
  canvas.height = 3820 * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = paper.base;
  ctx.fillRect(0, 0, 1200, 3820);
  for (let i = 0; i < 4; i++) drawPhoto(ctx, i, 72, 72 + i * 836, 1056, 792);
  ctx.translate(0, date ? 0 : 54);
  ctx.fillStyle = paper.gold;
  for (const [x, y, r] of [
    [151, 3490, 38],
    [217, 3443, 19],
    [1051, 3690, 33],
    [1120, 3645, 19],
    [412, 3475, 19],
    [788, 3475, 19],
  ]) {
    sparkle(ctx, x, y, r);
  }
  if (holly.naturalWidth) ctx.drawImage(holly, 504, 3412, 192, 111);
  ctx.fillStyle = paper.ink;
  ctx.textAlign = 'center';
  ctx.font = '154px Greeting, cursive';
  ctx.fillText('Merry Christmas', 592, 3664, 1050);
  if (date) {
    ctx.font = '52px Georgia, serif';
    ctx.fillText(date, 600, 3760);
  }
}

export async function samples() {
  const pets = new Image();
  pets.src = 'assets/friends.webp';
  await Promise.all([pets.decode(), ready]);
  ['puppy', 'kitten'].forEach((id, col) => {
    const canvas = document.getElementById(id);
    compose(canvas, papers[col], '2 0 2 6  .  1 2  .  2 5', (ctx, i, ...rect) => {
      ctx.drawImage(pets, col * 512 + 3, i * 384 + 3, 506, 378, ...rect);
    });
  });
}

export async function render(canvas, photos, paper, date, scale) {
  await ready;
  compose(canvas, paper, date, (ctx, i, ...rect) => ctx.drawImage(photos[i], ...rect), scale);
}
