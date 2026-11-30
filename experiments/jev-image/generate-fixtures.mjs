import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { baseline, sha256 } from './core.mjs';

const root = fileURLToPath(new URL('./fixtures/', import.meta.url));
await mkdir(root, { recursive: true });
const text = (x, y, value, size = 32) => `<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" fill="#20202b">${value}</text>`;
const line = (x1, y1, x2, y2, width = 2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#252530" stroke-width="${width}"/>`;

function chart(index) {
  const progressions = [['C', 'G', 'Am', 'F'], ['Dm', 'G7', 'Cmaj7', 'Am7'], ['Cm', 'Gm/Bb', 'Ab/C', 'Fm/C'], ['D', 'A/C#', 'Bm', 'G'], ['F', 'Bb', 'C7', 'F']];
  const chords = progressions[index % progressions.length];
  let svg = text(100, 110, ['Evening Study', 'Quiet Return', 'Small Changes'][index % 3], 36);
  for (let row = 0; row < 3; row++) {
    svg += text(100, 190 + row * 170, row === 0 ? 'A' : 'B', 22);
    for (let col = 0; col < 4; col++) {
      const x = 100 + col * 200;
      const y = 255 + row * 170;
      svg += `<path d="M${x - 20} ${y - 45}v65" stroke="#777" stroke-width="2"/>`;
      svg += text(x, y, chords[(col + row) % 4], index % 2 ? 40 : 46);
      svg += text(x, y + 35, '/ / / /', 22);
    }
  }
  return svg;
}

function staff(index) {
  let svg = text(95, 100, ['Morning Study', 'A Quiet Turn', 'Four Measures'][index % 3], 36);
  for (let row = 0; row < 3; row++) {
    const top = 190 + row * 170;
    for (let l = 0; l < 5; l++) svg += line(90, top + l * 15, 920, top + l * 15);
    // Bass-clef curve and two dots, with notes on the five-line staff.
    svg += `<path d="M108 ${top + 32}C145 ${top - 16} 166 ${top + 50} 106 ${top + 61}C141 ${top + 42} 139 ${top + 4} 116 ${top + 12}" fill="#20202b"/>`;
    svg += `<circle cx="164" cy="${top + 9}" r="3"/><circle cx="164" cy="${top + 22}" r="3"/>`;
    for (let n = 0; n < 12; n++) {
      const x = 205 + n * 57;
      const y = top + 15 + ((n + index + row) % 7) * 7.5;
      svg += `<ellipse cx="${x}" cy="${y}" rx="10" ry="7" transform="rotate(-18 ${x} ${y})"/><path d="M${x + 9} ${y}v-47" stroke="#20202b" stroke-width="2"/>`;
      if (n % 3 === 2) svg += `<path d="M${x + 25} ${top}v60" stroke="#20202b"/>`;
    }
  }
  return svg;
}

function keyboard(index) {
  let svg = text(100, 110, ['Cm', 'F', 'Dm', 'G', 'Am'][index % 5], 45);
  const colors = ['#df4d54', '#3c80d6', '#2eaa76'];
  const patterns = [[0, 3, 7], [5, 9, 12], [2, 5, 9], [7, 11, 14], [9, 12, 16]];
  const notes = patterns[index % 5];
  const whites = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
  const fill = (midi, normal) => notes.includes(midi) ? colors[notes.indexOf(midi)] : normal;
  for (const [i, midi] of whites.entries()) {
    const x = 100 + i * 57;
    svg += `<rect x="${x}" y="210" width="57" height="345" fill="${fill(midi, '#fff')}" stroke="#30303b" stroke-width="2"/>`;
    if (notes.includes(midi)) svg += text(x + 20, 520, [5, 3, 1][notes.indexOf(midi)], 26);
  }
  for (const [i, midi] of whites.entries()) {
    if ([0, 2, 5, 7, 9].includes(midi % 12)) {
      const x = 100 + (i + 1) * 57 - 17;
      svg += `<rect x="${x}" y="210" width="34" height="214" fill="${fill(midi + 1, '#23232b')}" stroke="#20202b"/>`;
      if (notes.includes(midi + 1)) svg += `<text x="${x + 10}" y="396" fill="white" font-family="Arial" font-size="24">${[5, 3, 1][notes.indexOf(midi + 1)]}</text>`;
    }
  }
  return svg;
}

function other(index) {
  let svg = text(100, 110, ['Weekly Plan', 'Supply List', 'Room Schedule', 'Order Summary', 'Study Notes'][index], 36);
  const labels = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  for (let row = 0; row < 5; row++) {
    svg += line(100, 200 + row * 90, 900, 200 + row * 90);
    svg += text(110, 245 + row * 90, labels[(row + index) % 5], 28);
    svg += text(460, 245 + row * 90, `${(index + 1) * (row + 2)} units`, 28);
    svg += text(700, 245 + row * 90, row % 2 ? 'Ready' : 'Pending', 28);
  }
  return svg;
}

const specs = [];
for (let i = 0; i < 15; i++) specs.push({ type: 'chord_chart', index: i, content: chart(i) });
for (let i = 0; i < 15; i++) specs.push({ type: 'staff_notation', index: i, content: staff(i) });
for (let i = 0; i < 10; i++) specs.push({ type: 'keyboard_diagram', index: i, content: keyboard(i) });
for (let i = 0; i < 5; i++) specs.push({ type: 'other', index: i, content: other(i) });
specs.push(
  { type: null, index: 0, content: '', variant: 'blank' },
  { type: null, index: 1, content: `<g filter="url(#blur)">${chart(0)}</g>`, variant: 'heavy_blur' },
  { type: null, index: 2, content: '<rect width="1000" height="750" fill="#aaa"/>', variant: 'solid' },
  { type: null, index: 3, content: `<g opacity="0.005">${staff(0)}</g>`, variant: 'near_invisible' },
  { type: null, index: 4, content: `${keyboard(0)}<rect x="0" y="0" width="990" height="750" fill="#eee"/>`, variant: 'covered' },
);

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 750 }, deviceScaleFactor: 1 });
  const cases = [];
  const thumbnails = [];
  for (const [i, spec] of specs.entries()) {
    const id = `case-${String(i + 1).padStart(2, '0')}`;
    const angle = spec.type ? (spec.index % 3 - 1) * 3 : 0;
    const opacity = spec.type ? [1, 0.65, 0.4][Math.floor(spec.index / 3) % 3] : 1;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="750" viewBox="0 0 1000 750"><defs><filter id="blur"><feGaussianBlur stdDeviation="24"/></filter></defs><rect width="1000" height="750" fill="white"/><g opacity="${opacity}" transform="rotate(${angle} 500 375)">${spec.content}</g></svg>`;
    await writeFile(`${root}/${id}.svg`, svg);
    await page.setContent(`<style>body{margin:0}</style>${svg}`);
    const bytes = await page.screenshot({ path: `${root}/${id}.png` });
    const dataUrl = `data:image/png;base64,${bytes.toString('base64')}`;
    const stats = await page.evaluate(async (src) => {
      const image = new Image(); image.src = src; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 750;
      const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, 1000, 750);
      const gray = new Float64Array(750000);
      let sum = 0; let squares = 0; let edge = 0; let comparisons = 0;
      for (let n = 0; n < gray.length; n++) {
        const p = n * 4; const v = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
        gray[n] = v; sum += v; squares += v * v;
        if (n % 1000) { edge += Math.abs(v - gray[n - 1]); comparisons++; }
        if (n >= 1000) { edge += Math.abs(v - gray[n - 1000]); comparisons++; }
      }
      return { luminanceStdDev: Math.sqrt(Math.max(0, squares / gray.length - (sum / gray.length) ** 2)), meanEdgeDifference: edge / comparisons };
    }, dataUrl);
    const item = {
      id, file: `${id}.png`, sha256: sha256(bytes), provenance: 'original_synthetic',
      expectedType: spec.type, expectedAction: spec.type === null ? 'retake' : spec.type === 'other' ? 'unsupported' : spec.type,
      variant: spec.variant || `rotation ${angle}; opacity ${opacity}`, stats, baselineAction: baseline(stats),
    };
    cases.push(item);
    thumbnails.push(`<figure><img src="${id}.png" alt="${id}"/><figcaption>${id} | ${spec.type || 'unreadable'}<small>${item.variant}</small></figcaption></figure>`);
  }
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Jev synthetic test set</title><style>body{margin:20px;font-family:Arial;background:#eee;color:#222}h1{font-size:24px}main{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}figure{margin:0;background:white}img{display:block;width:100%;aspect-ratio:4/3}figcaption{padding:8px;font-size:13px}small{display:block;margin-top:5px;color:#555}</style><h1>Baby Steps: 50 synthetic fixtures, not a real-photo benchmark</h1><main>${thumbnails.join('')}</main></html>`;
  await writeFile(`${root}/contact-sheet.html`, html);
  await writeFile(`${root}/manifest.json`, JSON.stringify({ version: 1, source: 'Original programmatic SVG, rasterized with Playwright. No private or third-party images.', cases }, null, 2) + '\n');
  await page.setViewportSize({ width: 1500, height: 1000 });
  await page.goto(new URL('./fixtures/contact-sheet.html', import.meta.url).href);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  await page.screenshot({ path: `${root}/contact-sheet.png`, fullPage: true });
  console.log(`Generated ${cases.length} original synthetic fixtures and contact sheet.`);
} finally {
  await browser.close();
}
