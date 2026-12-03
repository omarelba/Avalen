// A small PDF writer for pages drawn on canvas. Each canvas becomes one A4 page holding a
// JPEG of it. Drawing on canvas uses the app's own fonts, so Arabic and the editorial type
// render exactly as on screen, without a PDF library.
const A4 = [595.28, 841.89];
const encoder = new TextEncoder();

async function jpegBytes(canvas) {
  const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the PDF page.'))), 'image/jpeg', 0.92));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function canvasesToPdf(canvases) {
  const parts = [], offsets = [];
  let length = 0;
  const push = (chunk) => { const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk; parts.push(bytes); length += bytes.length; };
  const object = (n, body) => { offsets[n] = length; push(`${n} 0 obj\n`); for (const piece of body) push(piece); push('\nendobj\n'); };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const pageIds = canvases.map((_, i) => 3 + i * 3);
  object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  object(2, [`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${canvases.length} >>`]);
  for (const [i, canvas] of canvases.entries()) {
    const page = pageIds[i], image = page + 1, content = page + 2;
    const jpeg = await jpegBytes(canvas);
    const draw = `q ${A4[0]} 0 0 ${A4[1]} 0 0 cm /Im${i} Do Q`;
    object(page, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4[0]} ${A4[1]}] /Resources << /XObject << /Im${i} ${image} 0 R >> >> /Contents ${content} 0 R >>`]);
    object(image, [`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream']);
    object(content, [`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`]);
  }
  const count = 3 + canvases.length * 3;
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

// A4 page canvases at print-friendly resolution, with a cursor-based text layout.
export function pageWriter({ rtl = false, background = '#ffffff' } = {}) {
  const W = 1240, H = 1754, M = 96; // 150 dpi A4
  const pages = [];
  let ctx, y;
  function page() {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    ctx = canvas.getContext('2d');
    ctx.fillStyle = background; ctx.fillRect(0, 0, W, H);
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textBaseline = 'alphabetic';
    pages.push(canvas); y = M;
    return canvas;
  }
  page();
  const x = (offset = 0) => (rtl ? W - M - offset : M + offset);
  const align = () => { ctx.textAlign = rtl ? 'right' : 'left'; };
  function ensure(space) { if (y + space > H - M) page(); }
  function wrap(text, width) {
    const words = String(text).split(/\s+/), lines = [];
    let line = '';
    for (const word of words) { const next = line ? `${line} ${word}` : word; if (ctx.measureText(next).width > width && line) { lines.push(line); line = word; } else line = next; }
    if (line) lines.push(line);
    return lines;
  }
  return {
    W, H, M, pages,
    get ctx() { return ctx; },
    get y() { return y; }, set y(v) { y = v; },
    space(n) { y += n; },
    ensure(n) { ensure(n); },
    text(value, { size = 28, weight = 400, color = '#141414', font = 'Manrope, Arial, sans-serif', gap = 1.45, width = W - 2 * M, offset = 0, tracking } = {}) {
      ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = color; align();
      if (tracking != null && 'letterSpacing' in ctx) ctx.letterSpacing = `${tracking}px`;
      for (const line of wrap(value, width)) { ensure(size * gap); y += size; ctx.fillText(line, x(offset), y); y += size * (gap - 1); }
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    },
    rule(color = '#e2e2dc') { ensure(24); ctx.fillStyle = color; ctx.fillRect(M, y + 10, W - 2 * M, 2); y += 24; },
    row(label, value) {
      ctx.font = '400 26px Manrope, Arial, sans-serif';
      const lines = wrap(value, W - 2 * M - 360);
      ensure(Math.max(1, lines.length) * 38 + 30);
      const top = y;
      ctx.fillStyle = '#6b6b64'; align(); ctx.fillText(label, x(), top + 30);
      ctx.fillStyle = '#141414'; ctx.font = '600 26px Manrope, Arial, sans-serif';
      lines.forEach((line, i) => ctx.fillText(line, x(360), top + 30 + i * 38));
      y = top + 30 + (lines.length - 1) * 38 + 26;
      ctx.fillStyle = '#ecece7'; ctx.fillRect(M, y, W - 2 * M, 2); y += 10;
    },
    footer(textFor) { pages.forEach((canvas, i) => { const c = canvas.getContext('2d'); c.font = '400 20px Manrope, Arial, sans-serif'; c.fillStyle = '#8a8a82'; c.textAlign = 'center'; c.fillText(textFor(i + 1, pages.length), W / 2, H - 48); }); },
  };
}
