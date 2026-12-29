const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const PDFDocument = require('pdfkit');

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 40;
const CONTENT_W = A4.w - MARGIN * 2;
const LOGO_PATH = path.join(__dirname, '../public/assets/sahara-logo.png');

const GULF_RE = /(uae|dubai|abu dhabi|sharjah|saudi|ksa|qatar|doha|oman|muscat|kuwait|bahrain|gulf|gcc)/i;
const INDIA_RE = /(india|^ind$)/i;

const cleanText = val => (val === undefined || val === null ? '' : String(val).replace(/\s+/g, ' ').trim());

const fmtDate = val => {
  const s = cleanText(val);
  if (!s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
};

const fmtDuration = (years, months) => {
  const y = Number(years) || 0;
  const m = Number(months) || 0;
  const parts = [];
  if (y > 0) parts.push(`${y} ${y === 1 ? 'Year' : 'Years'}`);
  if (m > 0) parts.push(`${m} ${m === 1 ? 'Month' : 'Months'}`);
  return parts.join(' ');
};

const firstAlternatePhone = candidate => {
  const list = Array.isArray(candidate?.emergency_contacts) ? candidate.emergency_contacts : [];
  for (const item of list) {
    const p = cleanText(item?.phone || item?.mobile || item?.contact);
    if (p) return p;
  }
  return '';
};

const hasLanguage = (rawLang, target) => {
  const text = cleanText(rawLang).toLowerCase();
  return Boolean(text && text.includes(target.toLowerCase()));
};

const loadPhotoBuffer = async photoPath => {
  if (!photoPath || !fs.existsSync(photoPath)) return null;
  try {
    return await sharp(photoPath, { failOn: 'none' })
      .rotate()
      .resize({ width: 320, height: 360, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch (_e) {
    return null;
  }
};

const drawCell = (doc, x, y, w, h, { fill = null, align = 'left', bold = false, size = 9.5, text = '', padX = 6, color = '#111111' } = {}) => {
  if (fill) {
    doc.save().fillColor(fill).rect(x, y, w, h).fill().restore();
  }
  doc.save().lineWidth(0.75).strokeColor('#222222').rect(x, y, w, h).stroke().restore();

  const label = cleanText(text);
  if (!label) return;

  doc.save()
    .font(bold ? 'Times-Bold' : 'Times-Roman')
    .fontSize(size)
    .fillColor(color);
  const textH = doc.heightOfString(label, { width: Math.max(8, w - padX * 2) });
  const textY = y + Math.max(3, (h - textH) / 2);
  doc.text(label, x + padX, textY, {
    width: Math.max(8, w - padX * 2),
    align,
    lineBreak: true,
    ellipsis: true,
    height: h - 4,
  });
  doc.restore();
};

const drawSectionBanner = (doc, x, y, w, h, title) => {
  drawCell(doc, x, y, w, h, {
    fill: '#ebebeb',
    align: 'center',
    bold: true,
    size: 12.5,
    text: title,
  });
};

const drawCheckMark = (doc, x, y, w, h) => {
  const cx = x + w / 2;
  const cy = y + h / 2;
  doc.save()
    .lineWidth(1.5)
    .strokeColor('#111111')
    .moveTo(cx - 5, cy)
    .lineTo(cx - 1.5, cy + 4)
    .lineTo(cx + 6, cy - 4)
    .stroke()
    .restore();
};

/**
 * Generate the Sahara International Interview Application Form PDF buffer for a candidate.
 */
exports.buildInterviewFormPdfBuffer = async ({
  candidate = {},
  document = null,
  education = [],
  experience = [],
  interviewLocation = '',
  photoPath = null,
  hiring = null,
  attempt = null,
} = {}) => {
  const photoBuf = await loadPhotoBuffer(photoPath);

  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    info: {
      Title: `${cleanText(candidate.full_name) || 'Candidate'} - Interview Application Form`,
      Producer: 'Candidate 360',
    },
  });

  const chunks = [];
  doc.on('data', chunk => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  let y = 34;

  // Header: Logo (left), Title (center), Photo box (right)
  if (fs.existsSync(LOGO_PATH)) {
    doc.image(LOGO_PATH, MARGIN, y, { fit: [110, 68] });
  } else {
    doc.font('Times-Bold').fontSize(13).fillColor('#222222').text('SAHARA', MARGIN, y + 12);
    doc.font('Times-Bold').fontSize(9).fillColor('#d32f2f').text('INTERNATIONAL', MARGIN, y + 27);
  }

  const titleX = MARGIN + 115;
  const titleW = CONTENT_W - 115 - 92;
  doc.save()
    .font('Times-Bold')
    .fontSize(15)
    .fillColor('#000000')
    .text('Interview Application Form', titleX, y + 34, {
      width: titleW,
      align: 'center',
      underline: true,
    })
    .restore();

  const photoBoxW = 78;
  const photoBoxH = 88;
  const photoBoxX = A4.w - MARGIN - photoBoxW;
  const photoBoxY = y;
  doc.save().lineWidth(0.9).strokeColor('#222222').rect(photoBoxX, photoBoxY, photoBoxW, photoBoxH).stroke().restore();
  if (photoBuf) {
    doc.image(photoBuf, photoBoxX + 2, photoBoxY + 2, {
      fit: [photoBoxW - 4, photoBoxH - 4],
      align: 'center',
      valign: 'center',
    });
  } else {
    doc.save()
      .font('Times-Roman')
      .fontSize(8.5)
      .fillColor('#222222')
      .text('AFFIX PHOTO\nHERE', photoBoxX + 4, photoBoxY + 33, { width: photoBoxW - 8, align: 'center' })
      .restore();
  }

  y += 90;

  // Position Applied For
  doc.save().font('Times-Bold').fontSize(11.5).fillColor('#000000').text('Position Applied For:', MARGIN, y).restore();
  const posLabelW = doc.widthOfString('Position Applied For:  ');
  doc.save()
    .font('Times-Roman')
    .fontSize(11.5)
    .fillColor('#111111')
    .text(cleanText(candidate.profession_applied), MARGIN + posLabelW + 8, y)
    .restore();
  y += 20;

  // Personal Data table
  drawSectionBanner(doc, MARGIN, y, CONTENT_W, 24, 'Personal Data');
  y += 24;

  const c1 = 135;
  const c2 = 125;
  const c3 = 125;
  const c4 = CONTENT_W - c1 - c2 - c3;
  const rowH = 22;

  drawCell(doc, MARGIN, y, c1, rowH, { bold: true, text: 'Applicant Full Name' });
  drawCell(doc, MARGIN + c1, y, CONTENT_W - c1, rowH, { text: candidate.full_name });
  y += rowH;

  const personalRows = [
    ['Father Name', document?.father_name, 'Passport No.', document?.passport_number],
    ['Date of Birth', fmtDate(candidate.date_of_birth || document?.date_of_birth), 'Passport Issue Date', fmtDate(document?.date_of_issue)],
    ['Interview Location', interviewLocation, 'Passport Expiry', fmtDate(document?.passport_expiry)],
    ['Mobile No. (Compulsory)', candidate.phone, 'Alternate No.', firstAlternatePhone(candidate)],
    ['Marital Status', candidate.marital_status, 'Religion', candidate.religion],
  ];

  for (const [l1, v1, l2, v2] of personalRows) {
    drawCell(doc, MARGIN, y, c1, rowH, { bold: true, text: l1 });
    drawCell(doc, MARGIN + c1, y, c2, rowH, { text: v1 });
    drawCell(doc, MARGIN + c1 + c2, y, c3, rowH, { bold: true, text: l2 });
    drawCell(doc, MARGIN + c1 + c2 + c3, y, c4, rowH, { text: v2 });
    y += rowH;
  }

  y += 14;

  // Language Known row
  const langCols = [108, 70, 56, 70, 56, 70, CONTENT_W - (108 + 70 + 56 + 70 + 56 + 70)];
  const langH = 24;
  let lx = MARGIN;
  const langCells = [
    { bold: true, align: 'left', text: 'Language Known', w: langCols[0] },
    { bold: true, align: 'center', text: 'English', w: langCols[1] },
    { check: hasLanguage(candidate.language, 'english'), w: langCols[2] },
    { bold: true, align: 'center', text: 'Hindi', w: langCols[3] },
    { check: hasLanguage(candidate.language, 'hindi'), w: langCols[4] },
    { bold: true, align: 'center', text: 'Arabic', w: langCols[5] },
    { check: hasLanguage(candidate.language, 'arabic'), w: langCols[6] },
  ];
  for (const cell of langCells) {
    drawCell(doc, lx, y, cell.w, langH, { bold: Boolean(cell.bold), align: cell.align || 'center', text: cell.text || '' });
    if (cell.check) {
      drawCheckMark(doc, lx, y, cell.w, langH);
    }
    lx += cell.w;
  }
  y += langH + 14;

  // Work Experience table (cap rows gracefully so everything stays cleanly within 1 A4 page)
  drawSectionBanner(doc, MARGIN, y, CONTENT_W, 24, 'Work Experience');
  y += 24;

  const expCols = [100, 185, 115, CONTENT_W - 400];
  drawCell(doc, MARGIN, y, expCols[0], 22, { bold: true, align: 'center', text: 'Position' });
  drawCell(doc, MARGIN + expCols[0], y, expCols[1], 22, { bold: true, align: 'center', text: 'Company Name' });
  drawCell(doc, MARGIN + expCols[0] + expCols[1], y, expCols[2], 22, { bold: true, align: 'center', text: 'Gulf Experience' });
  drawCell(doc, MARGIN + expCols[0] + expCols[1] + expCols[2], y, expCols[3], 22, { bold: true, align: 'center', text: 'Indian Experience' });
  y += 22;

  const expList = (experience || []).slice(0, 4);
  const expRowCount = Math.max(2, expList.length);
  const expRowH = 20;
  for (let i = 0; i < expRowCount; i += 1) {
    const item = expList[i];
    let gulfText = '';
    let indiaText = '';
    if (item) {
      const dur = fmtDuration(item.experience_years, item.experience_months);
      const cty = cleanText(item.country);
      if (cty && GULF_RE.test(cty)) {
        gulfText = dur ? `${dur} (${cty})` : cty;
      } else if (cty && !INDIA_RE.test(cty)) {
        gulfText = dur ? `${dur} (${cty})` : cty;
      } else if (dur || cty) {
        indiaText = dur || cty;
      }
    }
    drawCell(doc, MARGIN, y, expCols[0], expRowH, { size: 9, text: item?.job_title || '' });
    drawCell(doc, MARGIN + expCols[0], y, expCols[1], expRowH, { size: 9, text: item?.company_name || '' });
    drawCell(doc, MARGIN + expCols[0] + expCols[1], y, expCols[2], expRowH, { size: 9, align: 'center', text: gulfText });
    drawCell(doc, MARGIN + expCols[0] + expCols[1] + expCols[2], y, expCols[3], expRowH, { size: 9, align: 'center', text: indiaText });
    y += expRowH;
  }

  y += 14;

  // Educational Qualification table
  drawSectionBanner(doc, MARGIN, y, CONTENT_W, 24, 'Educational Qualification');
  y += 24;

  const eduCols = [160, 235, CONTENT_W - 395];
  drawCell(doc, MARGIN, y, eduCols[0], 22, { bold: true, align: 'center', text: 'Course' });
  drawCell(doc, MARGIN + eduCols[0], y, eduCols[1], 22, { bold: true, align: 'center', text: 'University/College' });
  drawCell(doc, MARGIN + eduCols[0] + eduCols[1], y, eduCols[2], 22, { bold: true, align: 'center', text: 'Year of passing' });
  y += 22;

  const eduList = (education || []).slice(0, 4);
  const eduRowCount = Math.max(2, eduList.length);
  const eduRowH = 20;
  for (let i = 0; i < eduRowCount; i += 1) {
    const item = eduList[i];
    const courseLabel = item ? [cleanText(item.level), cleanText(item.course)].filter(Boolean).join(' - ') : '';
    const univLabel = item ? (cleanText(item.university) || cleanText(item.board_university) || cleanText(item.institution)) : '';
    drawCell(doc, MARGIN, y, eduCols[0], eduRowH, { size: 9, text: courseLabel });
    drawCell(doc, MARGIN + eduCols[0], y, eduCols[1], eduRowH, { size: 9, text: univLabel });
    drawCell(doc, MARGIN + eduCols[0] + eduCols[1], y, eduCols[2], eduRowH, { size: 9, align: 'center', text: item?.year_of_passing ? String(item.year_of_passing) : '' });
    y += eduRowH;
  }

  y += 20;

  // For office use only section
  doc.save()
    .font('Times-Bold')
    .fontSize(13)
    .fillColor('#000000')
    .text('For office use only', MARGIN, y, { width: CONTENT_W, align: 'center', underline: true })
    .restore();
  y += 28;

  const salaryValue = hiring && Number(hiring.monthly_salary) > 0
    ? `${hiring.monthly_salary}${cleanText(hiring.currency) ? ` ${cleanText(hiring.currency)}` : ''}`
    : '';
  const foodValue = hiring && Number(hiring.food_allowance) > 0
    ? `${hiring.food_allowance}${cleanText(hiring.currency) ? ` ${cleanText(hiring.currency)}` : ''}`
    : '';
  const remarksValue = cleanText(hiring?.remarks || attempt?.remarks);

  doc.save().font('Times-Bold').fontSize(11).fillColor('#000000');
  doc.text('Salary offered:', MARGIN, y);
  doc.text('Food Allowances:', MARGIN + 300, y);
  doc.restore();

  doc.save().font('Times-Roman').fontSize(11).fillColor('#111111');
  if (salaryValue) {
    doc.text(salaryValue, MARGIN + 82, y);
  }
  if (foodValue) {
    doc.text(foodValue, MARGIN + 394, y);
  }
  doc.restore();
  y += 26;

  doc.save().font('Times-Bold').fontSize(11).fillColor('#000000').text("Client's Remarks:", MARGIN, y).restore();
  const remarksLabelW = doc.widthOfString("Client's Remarks: ");
  if (remarksValue) {
    doc.save()
      .font('Times-Roman')
      .fontSize(10.5)
      .fillColor('#111111')
      .text(remarksValue, MARGIN + remarksLabelW + 6, y - 1, {
        width: CONTENT_W - remarksLabelW - 8,
        ellipsis: true,
        lineBreak: false,
      })
      .restore();
  }
  doc.save()
    .lineWidth(0.8)
    .strokeColor('#222222')
    .moveTo(MARGIN + remarksLabelW + 4, y + 11)
    .lineTo(A4.w - MARGIN, y + 11)
    .stroke()
    .restore();

  const sigY = Math.max(y + 52, A4.h - 68);
  doc.save().font('Times-Bold').fontSize(10.5).fillColor('#000000');
  doc.text("Client's Signature", MARGIN, sigY);
  doc.text('Candidate acceptance', A4.w - MARGIN - 115, sigY);
  doc.restore();

  doc.end();
  return done;
};
