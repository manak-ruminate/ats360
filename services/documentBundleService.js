const fs = require('fs');
const path = require('path');
const AppError = require('../errors/AppError');
const { dirFor, urlToPath } = require('../config/uploads');
const { buildDocumentsPdf, buildDocumentsPdfBuffer } = require('../utils/scanPdf');
const { buildInterviewFormPdfBuffer } = require('../utils/interviewFormPdf');
const { buildZipArchiveBuffer } = require('../utils/zip');
const { paginateArray } = require('../utils/pagination');
const { resolveUserContext } = require('./accountUserService');
const {
  Agent,
  Candidate,
  CandidateDocument,
  CandidateIdDocument,
  CandidateEducation,
  CandidateExperience,
  CandidateHiring,
  CandidateInterviewAttempt,
  Interview,
  InterviewSlot,
  Op,
} = require('../models');

const HIRING_DOC_FIELDS = [
  { field: 'interview_form_url', shortKey: 'interview_form', label: 'Interview Form' },
  { field: 'offer_letter_url', shortKey: 'offer_letter', label: 'Offer Letter' },
  { field: 'gamca_url', shortKey: 'gamca', label: 'GAMCA Medical' },
  { field: 'pcc_url', shortKey: 'pcc', label: 'PCC (Police Clearance)' },
  { field: 'visa_url', shortKey: 'visa', label: 'Visa' },
  { field: 'ticket_url', shortKey: 'ticket', label: 'Flight Ticket' },
];

const ID_LABEL = {
  AADHAAR: 'Aadhaar Card',
  PAN: 'PAN Card',
  DRIVING_LICENSE: 'Driving Licence',
  VOTER_ID: 'Voter ID',
  OTHER: 'ID document',
};
const LEVEL_LABEL = {
  '10TH': '10th', '12TH': '12th', ITI: 'ITI', DIPLOMA: 'Diploma', UG: 'UG', PG: 'PG', OTHER: 'Other',
};

const kindOf = url => (/\.pdf($|\?)/i.test(url) ? 'pdf' : 'image');

const collect = async (candidateId, userOrId, { interviewId = null } = {}) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  let where = { id: candidateId };
  if (!isAdmin) {
    const ownAgent = await Agent.findOne({
      where: { user_id: userId },
      attributes: ['id'],
      raw: true,
    });
    where = ownAgent
      ? { id: candidateId, [Op.or]: [{ user_id: userId }, { agent_id: ownAgent.id }] }
      : { id: candidateId, user_id: userId };
  }

  const base = await Candidate.findOne({
    where,
    attributes: [
      'id',
      'candidate_code',
      'full_name',
      'phone',
      'date_of_birth',
      'marital_status',
      'religion',
      'language',
      'target_country',
      'profession_applied',
      'candidate_photo_url',
      'cv_url',
      'emergency_contacts',
    ],
    raw: true,
  });
  if (!base) return null;

  const hiringInclude = interviewId
    ? [
        {
          model: CandidateInterviewAttempt,
          as: 'attempt',
          where: { interview_id: Number(interviewId) },
          attributes: [],
          required: true,
          paranoid: false,
        },
      ]
    : [];

  const [passport, ids, edu, exp, hirings] = await Promise.all([
    CandidateDocument.findOne({
      where: { candidate_id: candidateId },
      attributes: [
        'passport_number',
        'father_name',
        'date_of_birth',
        'date_of_issue',
        'passport_expiry',
        'front_image_url',
        'back_image_url',
      ],
      raw: true,
    }),
    CandidateIdDocument.findAll({
      where: { candidate_id: candidateId },
      attributes: ['id', 'doc_type', 'document_url', 'document_back_url'],
      order: [['id', 'ASC']],
      raw: true,
    }),
    CandidateEducation.findAll({
      where: { candidate_id: candidateId },
      attributes: ['id', 'level', 'course', 'institution', 'board_university', 'university', 'year_of_passing', 'document_url'],
      order: [['id', 'ASC']],
      raw: true,
    }),
    CandidateExperience.findAll({
      where: { candidate_id: candidateId },
      attributes: ['id', 'job_title', 'company_name', 'country', 'experience_years', 'experience_months', 'document_url'],
      order: [['id', 'ASC']],
      raw: true,
    }),
    CandidateHiring.findAll({
      where: { candidate_id: candidateId },
      include: hiringInclude,
      attributes: [
        'id',
        'hiring_date',
        'gamca_url',
        'interview_form_url',
        'offer_letter_url',
        'pcc_url',
        'visa_url',
        'ticket_url',
      ],
      order: [['hiring_date', 'DESC'], ['id', 'DESC']],
      paranoid: false,
      raw: true,
    }),
  ]);

  const out = [];
  const add = (key, group, label, url, page, title, extra = {}) => {
    if (url) out.push({ key, group, label, url, type: kindOf(url), page, title, ...extra });
  };

  add('profile_photo', 'Profile', 'Profile photo', base.candidate_photo_url, 'profile', 'Profile photo', { compact: true });
  add('cv', 'CV', 'CV / Resume', base.cv_url, 'cv', 'CV / Resume');
  add('passport_front', 'Passport', 'Passport front page', passport?.front_image_url, 'passport', 'Passport');
  add('passport_back', 'Passport', 'Passport back page', passport?.back_image_url, 'passport', 'Passport');

  ids.forEach(d => {
    const name = ID_LABEL[d.doc_type] || d.doc_type;
    add(`id:${d.id}:front`, 'ID documents', `${name} - Front`, d.document_url, `id:${d.id}`, name);
    add(`id:${d.id}:back`, 'ID documents', `${name} - Back`, d.document_back_url, `id:${d.id}`, name);
  });
  edu.forEach(d => {
    const label = `${LEVEL_LABEL[d.level] || d.level}${d.course ? ` - ${d.course}` : ''}`;
    add(`edu:${d.id}`, 'Education', label, d.document_url, `edu:${d.id}`, `Education: ${label}`);
  });
  exp.forEach(d => add(`exp:${d.id}`, 'Experience', d.job_title, d.document_url, `exp:${d.id}`, `Experience: ${d.job_title}`));

  hirings.forEach(h => {
    const suffix = hirings.length > 1 && h.hiring_date ? ` (${h.hiring_date})` : '';
    HIRING_DOC_FIELDS.forEach(doc => {
      const url = h[doc.field];
      const label = `${doc.label}${suffix}`;
      add(`hiring:${h.id}:${doc.shortKey}`, 'Hiring', label, url, `hiring:${h.id}:${doc.shortKey}`, label, {
        shortKey: doc.shortKey,
      });
    });
  });

  const subtitleParts = [
    base.profession_applied,
    base.target_country,
    passport?.passport_number ? `Passport: ${passport.passport_number}` : null,
  ].filter(Boolean);

  return {
    items: out,
    formContext: {
      candidateId,
      candidate: base,
      document: passport,
      education: edu,
      experience: exp,
    },
    header: {
      title: base.full_name
        ? `${base.full_name}${base.candidate_code ? ` (${base.candidate_code})` : ''}`
        : `Candidate #${candidateId}`,
      subtitle: subtitleParts.join(' | '),
    },
  };
};

exports.listBundle = async (candidateId, userId, query = {}) => {
  const bundle = await collect(candidateId, userId);
  if (!bundle) throw new AppError('Candidate not found', 404);
  const formatted = bundle.items.map(({ key, group, label, url, type }) => ({ key, group, label, url, type }));
  if (!formatted.some(item => item.key === 'interview_form' || item.key.endsWith(':interview_form'))) {
    formatted.push({
      key: 'interview_form',
      group: 'Hiring',
      label: 'Interview Form',
      url: '',
      type: 'image',
    });
  }
  return paginateArray(formatted, query, ['group', 'label', 'type', 'key']);
};

const wantsInterviewFormKey = keys =>
  Array.isArray(keys) && keys.some(k => k === 'interview_form' || String(k).endsWith(':interview_form'));

const buildPagesFromBundle = async (bundle, keys, { interviewId = null } = {}) => {
  const wantsInterviewForm = wantsInterviewFormKey(keys) || (!Array.isArray(keys) && Boolean(interviewId));
  let chosen = bundle.items;
  if (Array.isArray(keys)) {
    const wanted = new Set(keys);
    chosen = bundle.items.filter(d => wanted.has(d.key) || (d.shortKey && wanted.has(d.shortKey)));
    if (!chosen.length && !wantsInterviewForm) {
      throw new AppError('Selected documents were not found', 400);
    }
  } else if (!chosen.length && !wantsInterviewForm) {
    throw new AppError('No documents found for candidate', 400);
  }

  const pages = [];
  const byPage = {};
  chosen.forEach(d => {
    if (!byPage[d.page]) {
      byPage[d.page] = { title: d.title, compact: !!d.compact, files: [] };
      pages.push(byPage[d.page]);
    }
    byPage[d.page].files.push({ path: urlToPath(d.url), type: d.type });
  });

  const hasUploadedInterviewForm = chosen.some(
    d => (d.shortKey === 'interview_form' || d.key === 'interview_form') && d.url && fs.existsSync(urlToPath(d.url)),
  );
  if (wantsInterviewForm && !hasUploadedInterviewForm && bundle.formContext) {
    const ctx = bundle.formContext;
    const attemptWhere = {
      candidate_id: ctx.candidateId,
      ...(interviewId ? { interview_id: Number(interviewId) } : {}),
    };
    const latestAttempt = await CandidateInterviewAttempt.findOne({
      where: attemptWhere,
      attributes: ['id', 'interview_id', 'status', 'offer_accepted', 'remarks'],
      include: [{ model: InterviewSlot, as: 'slot', attributes: ['location'], required: false, paranoid: false }],
      order: [['id', 'DESC']],
      paranoid: false,
      raw: true,
    });

    let hiring = null;
    if (latestAttempt?.id) {
      hiring = await CandidateHiring.findOne({
        where: { interview_attempt_id: latestAttempt.id },
        attributes: ['id', 'hiring_date', 'currency', 'monthly_salary', 'food_allowance', 'accommodation_allowance', 'transport_allowance', 'agency_charge', 'duty_hours', 'gamca_status', 'remarks'],
        order: [['hiring_date', 'DESC'], ['id', 'DESC']],
        paranoid: false,
        raw: true,
      });
    }
    if (!hiring && !interviewId) {
      hiring = await CandidateHiring.findOne({
        where: { candidate_id: ctx.candidateId },
        attributes: ['id', 'hiring_date', 'currency', 'monthly_salary', 'food_allowance', 'accommodation_allowance', 'transport_allowance', 'agency_charge', 'duty_hours', 'gamca_status', 'remarks'],
        order: [['hiring_date', 'DESC'], ['id', 'DESC']],
        paranoid: false,
        raw: true,
      });
    }

    const interviewLocation = latestAttempt?.['slot.location'] || '';
    const photoPath = ctx.candidate?.candidate_photo_url ? urlToPath(ctx.candidate.candidate_photo_url) : null;
    const formBuffer = await buildInterviewFormPdfBuffer({
      candidate: ctx.candidate,
      document: ctx.document,
      education: ctx.education,
      experience: ctx.experience,
      interviewLocation,
      photoPath,
      hiring,
      attempt: latestAttempt,
    });
    pages.push({
      title: 'Interview Application Form',
      compact: false,
      files: [{ buffer: formBuffer, type: 'pdf' }],
    });
  }

  if (!pages.length) {
    throw new AppError('Selected documents were not found', 400);
  }

  return { pages, header: bundle.header };
};

const buildPagesForKeys = async (candidateId, userId, keys, { interviewId = null } = {}) => {
  const bundle = await collect(candidateId, userId, { interviewId });
  if (!bundle) throw new AppError('Candidate not found', 404);
  return await buildPagesFromBundle(bundle, keys, { interviewId });
};

exports.downloadBundle = async (candidateId, userId, keys, options = {}) => {
  const { pages, header } = await buildPagesForKeys(candidateId, userId, keys, options);

  const dir = dirFor('passport_pdf');
  fs.readdirSync(dir)
    .filter(f => f.startsWith(`bundle_${candidateId}_`))
    .forEach(f => fs.unlink(path.join(dir, f), () => {}));

  const fileName = `bundle_${candidateId}_${Date.now()}.pdf`;
  try {
    const { pages: count, skipped } = await buildDocumentsPdf({ pages, header, outPath: path.join(dir, fileName) });
    return { url: `/uploads/passports/${fileName}`, pages: count, skipped };
  } catch (e) {
    if (e.code === 'NO_PAGES') {
      throw new AppError(e.message, 422, 'NO_PAGES');
    }
    throw e;
  }
};

const safeFileSlug = val => String(val || '')
  .replace(/[^a-zA-Z0-9_-]+/g, '_')
  .replace(/^_+|_+$/g, '')
  .slice(0, 80);

exports.generateBundleZipBuffer = async (candidateIds, userOrId, keys, { interviewId = null } = {}) => {
  const cleanInterviewId = interviewId ? Number(interviewId) : null;
  let cleanIds = [...new Set((candidateIds || []).map(Number).filter(n => Number.isInteger(n) && n > 0))];

  if (cleanInterviewId) {
    const { userId, isAdmin } = await resolveUserContext(userOrId);
    const interview = await Interview.findOne({
      where: isAdmin ? { id: cleanInterviewId } : { id: cleanInterviewId, user_id: userId },
      attributes: ['id'],
      paranoid: false,
      raw: true,
    });
    if (!interview) {
      throw new AppError('Interview not found', 404);
    }

    if (!cleanIds.length) {
      const attempts = await CandidateInterviewAttempt.findAll({
        where: { interview_id: cleanInterviewId },
        attributes: ['candidate_id'],
        order: [['id', 'ASC']],
        paranoid: false,
        raw: true,
      });
      cleanIds = [...new Set(attempts.map(a => Number(a.candidate_id)).filter(n => Number.isInteger(n) && n > 0))];
    }
  }

  if (!cleanIds.length) {
    throw new AppError(
      cleanInterviewId ? 'No candidates found for this interview' : 'Select at least one candidate',
      cleanInterviewId ? 404 : 400,
    );
  }

  const zipEntries = [];
  const included = [];
  const skippedCandidates = [];
  const usedNames = new Set();

  for (const cid of cleanIds) {
    const bundle = await collect(cid, userOrId, { interviewId: cleanInterviewId });
    if (!bundle) {
      skippedCandidates.push({ candidate_id: cid, reason: 'Candidate not found' });
      continue;
    }

    let builtPages;
    try {
      builtPages = await buildPagesFromBundle(bundle, keys, { interviewId: cleanInterviewId });
    } catch (err) {
      skippedCandidates.push({ candidate_id: cid, name: bundle.header?.title || null, reason: err.message });
      continue;
    }

    try {
      const { buffer, pages: count, skipped } = await buildDocumentsPdfBuffer({
        pages: builtPages.pages,
        header: builtPages.header,
      });

      const baseSlug = safeFileSlug(bundle.header?.title) || `candidate_${cid}`;
      let pdfName = `${baseSlug}.pdf`;
      if (usedNames.has(pdfName)) {
        pdfName = `${baseSlug}_${cid}.pdf`;
      }
      usedNames.add(pdfName);

      zipEntries.push({ name: pdfName, data: buffer });
      included.push({ candidate_id: cid, filename: pdfName, pages: count, skipped });
    } catch (e) {
      if (e.code === 'NO_PAGES') {
        skippedCandidates.push({ candidate_id: cid, name: bundle.header?.title || null, reason: e.message });
        continue;
      }
      throw e;
    }
  }

  if (!zipEntries.length) {
    throw new AppError('No readable documents found for the selected candidates', 422, 'NO_PAGES');
  }

  return {
    buffer: await buildZipArchiveBuffer(zipEntries),
    filename: `candidates_bundle_${Date.now()}.zip`,
    files: included,
    skipped_candidates: skippedCandidates,
  };
};

exports.downloadBundleZip = async (candidateIds, userOrId, keys, options = {}) => {
  const { buffer, files, skipped_candidates } = await exports.generateBundleZipBuffer(
    candidateIds,
    userOrId,
    keys,
    options,
  );

  const dir = dirFor('passport_pdf');
  const cutoff = Date.now() - 60 * 60 * 1000;
  fs.readdirSync(dir)
    .filter(f => f.startsWith('bundle_zip_') && f.endsWith('.zip'))
    .forEach(f => {
      const full = path.join(dir, f);
      fs.stat(full, (err, st) => {
        if (!err && st.mtimeMs < cutoff) fs.unlink(full, () => {});
      });
    });

  const savedName = `bundle_zip_${Date.now()}.zip`;
  fs.writeFileSync(path.join(dir, savedName), buffer);

  return {
    url: `/uploads/passports/${savedName}`,
    filename: savedName,
    count: files.length,
    files,
    skipped_candidates,
  };
};

exports.generateBundlePdfBuffer = async (candidateId, userId, keys) => {
  const { pages, header } = await buildPagesForKeys(candidateId, userId, keys);
  try {
    const { buffer, pages: count, skipped } = await buildDocumentsPdfBuffer({ pages, header });
    return {
      buffer,
      filename: `candidate_${candidateId}_bundle.pdf`,
      pages: count,
      skipped,
    };
  } catch (e) {
    if (e.code === 'NO_PAGES') {
      throw new AppError(e.message, 422, 'NO_PAGES');
    }
    throw e;
  }
};
