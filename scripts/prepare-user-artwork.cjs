// Prepare supplied artwork: prefer transparent PNG, preserve alpha, trim outer padding,
// resize and encode WebP. Retain JPG only when its PNG is missing or incomplete.
const {chromium: chromium} = require('playwright');

const fs = require('node:fs');

const path = require('node:path');

const crypto = require('node:crypto');

function completePng(bytes) {
  let offset = 8;
  const idat = [];
  if (!bytes.subarray(0, 8).equals(Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]))) return false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
    if (offset + 12 + length > bytes.length) return false;
    if (type === 'IDAT') idat.push(bytes.subarray(offset + 8, offset + 8 + length));
    if (type === 'IEND') {
      try {
        require('node:zlib').inflateSync(Buffer.concat(idat));
        return true;
      } catch {
        return false;
      }
    }
    offset += 12 + length;
  }
  return false;
}

const files = {
  SNEAKER: 'sneaker',
  CASH: 'cash',
  GUN: 'gun',
  RING: 'ring',
  DOLLAR: 'dollarzeichen',
  BAR: 'bar',
  DIAMOND: 'diamant',
  SEVEN: 'sieben',
  WILD: 'wild',
  SCATTER: 'bonus',
  TITLE: 'lucky_seven_titel'
};

(async () => {
  const browser = await chromium.launch();
  try {
    const onlyAt = process.argv.indexOf('--only'), only = onlyAt < 0 ? null : process.argv[onlyAt + 1];
    if (onlyAt >= 0 && !Object.hasOwn(files, only)) throw Error('Unknown symbol for --only: ' + only);
    const sourcePath = 'src/generated/artwork.json';
    const page = await browser.newPage(), sources = only ? JSON.parse(fs.readFileSync(sourcePath, 'utf8')) : {}, manifest = only ? JSON.parse(fs.readFileSync('assets/user-artwork/manifest.json', 'utf8')).filter(entry => entry.symbol !== only) : [];
    for (const [symbol, base] of Object.entries(files)) {
      if (only && symbol !== only) continue;
      const pngPath = path.join('assets/source/bilder', base + '.png');
      const png = fs.existsSync(pngPath) ? fs.readFileSync(pngPath) : null;
      const usePng = !!png && completePng(png);
      const file = base + (usePng ? '.png' : '.jpg');
      const bytes = usePng ? png : fs.readFileSync(path.join('assets/source/bilder', file));
      const fallbackReason = usePng ? undefined : png ? 'PNG incomplete' : 'PNG missing';
      if (fallbackReason) console.log(symbol + ': ' + fallbackReason + '; using ' + file);
      const result = await page.evaluate(async ({src: src, title: title, transparent: transparent}) => {
        const image = new Image;
        image.src = src;
        await image.decode();
        const c = document.createElement('canvas');
        c.width = image.naturalWidth;
        c.height = image.naturalHeight;
        const g = c.getContext('2d');
        g.drawImage(image, 0, 0);
        const {data: data, width: width, height: height} = g.getImageData(0, 0, c.width, c.height);
        let x0 = width, y0 = height, x1 = 0, y1 = 0;
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          if (transparent ? data[i + 3] > 4 : Math.min(data[i], data[i + 1], data[i + 2]) < 230) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
        }
        const pad = Math.round(Math.max(width, height) * .025);
        x0 = Math.max(0, x0 - pad);
        y0 = Math.max(0, y0 - pad);
        x1 = Math.min(width - 1, x1 + pad);
        y1 = Math.min(height - 1, y1 + pad);
        const w = x1 - x0 + 1, h = y1 - y0 + 1;
        const out = document.createElement('canvas');
        out.width = title ? 1400 : 512;
        out.height = title ? Math.round(1400 * h / w) : 512;
        const ctx = out.getContext('2d');
        if (!transparent) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, out.width, out.height);
        }
        ctx.imageSmoothingQuality = 'high';
        const scale = Math.min(out.width / w, out.height / h), dw = w * scale, dh = h * scale;
        ctx.drawImage(image, x0, y0, w, h, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
        return {
          src: out.toDataURL('image/webp', .94),
          width: out.width,
          height: out.height,
          crop: [ x0, y0, w, h ]
        };
      }, {
        src: 'data:image/' + (usePng ? 'png' : 'jpeg') + ';base64,' + bytes.toString('base64'),
        title: symbol === 'TITLE',
        transparent: usePng
      });
      const output = 'assets/user-artwork/' + symbol.toLowerCase() + '.webp';
      fs.writeFileSync(output, Buffer.from(result.src.split(',')[1], 'base64'));
      sources[symbol] = result.src;
      manifest.push({
        symbol: symbol,
        transparent: usePng,
        fallbackReason: fallbackReason,
        source: 'assets/source/bilder/' + file,
        sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
        output: output,
        width: result.width,
        height: result.height,
        crop: result.crop
      });
    }
    manifest.sort((a, b) => Object.keys(files).indexOf(a.symbol) - Object.keys(files).indexOf(b.symbol));
    fs.writeFileSync('assets/user-artwork/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
    fs.writeFileSync('output/user-artwork/sources.json', JSON.stringify(sources));
    fs.writeFileSync(sourcePath, JSON.stringify(sources, null, 2) + '\n');
    (await (import('./assemble-source.mjs'))).assembleSource();
    await page.setViewportSize({
      width: 1100,
      height: 1e3
    });
    await page.setContent('<body style="margin:0;background:#321124;color:white;font:16px sans-serif"><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:16px;padding:16px">' + Object.entries(sources).map(([name, src]) => '<div>' + name + '<img style="display:block;width:100%;height:200px;object-fit:contain;background:#291020;border-radius:10px" src="' + src + '"></div>').join('') + '</div></body>');
    await page.screenshot({
      path: 'output/user-artwork/contact-sheet.png',
      fullPage: true
    });
    console.log(manifest.map(r => r.symbol + ': ' + r.source + ' -> ' + r.output + ' (' + r.width + 'x' + r.height + ')').join('\n'));
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
