/**
 * Builds a single-page A4 PDF that looks like a scanned passport copy.
 *   front page on top, back page below (or just the front if there is no back).
 *
 * Needs:  npm i sharp pdfkit
 */
const fs = require('fs');
const sharp = require('sharp');
const PDFDocument = require('pdfkit');
const PDFLib = require('pdf-lib');

const A4 = { w: 595.28, h: 841.89 }; // points
const MARGIN = 40;
const GAP = 24;
const SCAN_MODE = 'color';

// Straighten, whiten the paper, boost contrast, sharpen text
const enhance = async filePath => {
  let img = sharp(filePath, { failOn: 'none' })
    .rotate() // honour EXIF orientation from the phone camera
    .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' });

  if (SCAN_MODE === 'gray') img = img.grayscale();
  img = img.normalise({ lower: 1, upper: 99 }).linear(1.12, -14).sharpen({ sigma: 1.1 });
  if (SCAN_MODE === 'color') img = img.modulate({ saturation: 1.1 });

  const { data, info } = await img.jpeg({ quality: 88, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

exports.buildScannedPassportPdf = async ({ frontPath, backPath, outPath }) => {
  const sources = [frontPath, backPath].filter(p => p && fs.existsSync(p));
  if (!sources.length) throw new Error('No readable passport images');

  const images = [];
  for (const p of sources) images.push(await enhance(p));

  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: 'Passport copy', Producer: 'Candidate 360' } });
  const stream = fs.createWriteStream(outPath);
  doc.pipe(stream);

  const slotW = A4.w - MARGIN * 2;
  const slotH = (A4.h - MARGIN * 2 - GAP) / 2;

  images.forEach((img, i) => {
    const scale = Math.min(slotW / img.width, slotH / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    const x = MARGIN + (slotW - w) / 2;
    const y = MARGIN + i * (slotH + GAP) + (slotH - h) / 2;
    doc.image(img.data, x, y, { width: w, height: h });
    doc.lineWidth(0.5).strokeColor('#cfcfcf').rect(x, y, w, h).stroke();
  });

  doc.end();
  await new Promise((resolve, reject) => {
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
  return outPath;
};

const buildDocumentsPdfBuffer = async ({ pages }) => {
  const { PDFDocument: LibDoc, StandardFonts, rgb } = PDFLib;
  const out = await LibDoc.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const skipped = [];

  for (const pg of pages) {
    const files = pg.files.filter(f => f.path && fs.existsSync(f.path));
    if (!files.length) { skipped.push(pg.title); continue; }

    try {
      const imgFiles = files.filter(f => f.type === 'image');
      if (imgFiles.length) {
        const imgs = [];
        for (const f of imgFiles) imgs.push(await enhance(f.path));

        const page = out.addPage([A4.w, A4.h]);
        page.drawText(pg.title, { x: MARGIN, y: A4.h - 26, size: 9, font, color: rgb(0.45, 0.45, 0.45) });

        const top = A4.h - MARGIN - 8;
        const areaH = top - MARGIN;
        const slotW = A4.w - MARGIN * 2;
        // compact (profile photo): never taller than half a page
        const slotH = pg.compact ? (areaH - GAP) / 2 : (areaH - GAP * (imgs.length - 1)) / imgs.length;

        for (let i = 0; i < imgs.length; i++) {
          const img = imgs[i];
          const scale = Math.min(slotW / img.width, slotH / img.height);
          const w = img.width * scale;
          const h = img.height * scale;
          const x = MARGIN + (slotW - w) / 2;
          const slotTop = top - i * (slotH + GAP);
          const y = slotTop - (slotH + h) / 2;
          const jpg = await out.embedJpg(img.data);
          page.drawImage(jpg, { x, y, width: w, height: h });
          page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.81, 0.81, 0.81), borderWidth: 0.5 });
        }
      }

      for (const f of files.filter(f => f.type === 'pdf')) {
        const src = await LibDoc.load(fs.readFileSync(f.path), { ignoreEncryption: true });
        const copied = await out.copyPages(src, src.getPageIndices());
        copied.forEach(p => out.addPage(p));
      }
    } catch (e) {
      console.error('Bundle page failed:', pg.title, e.message);
      skipped.push(pg.title);
    }
  }

  if (!out.getPageCount()) {
    throw Object.assign(new Error('None of the selected files could be read'), { code: 'NO_PAGES' });
  }
  const bytes = await out.save();
  return { buffer: Buffer.from(bytes), pages: out.getPageCount(), skipped };
};

exports.buildDocumentsPdfBuffer = buildDocumentsPdfBuffer;

exports.buildDocumentsPdf = async ({ pages, outPath }) => {
  const { buffer, pages: count, skipped } = await buildDocumentsPdfBuffer({ pages });
  fs.writeFileSync(outPath, buffer);
  return { pages: count, skipped };
};