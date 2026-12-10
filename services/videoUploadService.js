const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const AppError = require('../errors/AppError');
const { dirFor, urlToPath } = require('../config/uploads');
const { Candidate } = require('../models');

const SAFE_UPLOAD_ID = /^[a-zA-Z0-9_-]{3,120}$/;
const MAX_VIDEO_MB = Number.parseInt(process.env.MAX_VIDEO_MB, 10) || 200;
const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;
const MAX_CHUNKS = 2000;
const STREAM_HWM = 1024 * 1024;
const mergingLocks = new Map();

const getChunksDir = uploadId => path.join(dirFor('consent_video'), '.chunks', uploadId);

const validateUploadId = raw => {
  const id = String(raw || '').trim();
  if (!SAFE_UPLOAD_ID.test(id)) {
    throw new AppError('Valid upload_id (3-120 alphanumeric, _ or - characters) is required', 400);
  }
  return id;
};

const parseIntField = (raw, name, min, max) => {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new AppError(`Valid ${name} (${min}..${max}) is required`, 400);
  }
  return n;
};

const moveFile = async (src, dest) => {
  const tmpDest = `${dest}.part_${crypto.randomBytes(3).toString('hex')}`;
  try {
    await fsp.rename(src, tmpDest);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    await fsp.copyFile(src, tmpDest);
    await fsp.unlink(src).catch(() => {});
  }
  await fsp.rename(tmpDest, dest);
};

const writeBufferAtomic = async (buf, dest) => {
  const tmpDest = `${dest}.part_${crypto.randomBytes(3).toString('hex')}`;
  await fsp.writeFile(tmpDest, buf);
  await fsp.rename(tmpDest, dest);
};

const safeExtension = filename => {
  const ext = path.extname(String(filename || '')).toLowerCase();
  return /^\.[a-z0-9]{1,10}$/.test(ext) ? ext : '.mp4';
};

const assertCandidateEditable = async (candidateId, userId) => {
  const candidate = await Candidate.findOne({ where: { id: candidateId, user_id: userId } });
  if (!candidate) throw new AppError('Candidate not found', 404);
  if (candidate.current_status === 'DEPLOYED') {
    throw new AppError('Candidate is marked as deployed. Profile and documents are locked.', 403);
  }
  return candidate;
};

const attachVideoToCandidate = async (candidate, videoUrl) => {
  const oldPath = urlToPath(candidate.consent_video_url);
  await candidate.update({ consent_video_url: videoUrl });
  if (oldPath && oldPath !== urlToPath(videoUrl)) {
    fsp.unlink(oldPath).catch(() => {});
  }
};

const getChunkPresence = async (chunksDir, totalChunks) => {
  let entries = [];
  try {
    entries = await fsp.readdir(chunksDir);
  } catch {
    entries = [];
  }
  const present = new Set(entries);
  const received = [];
  const missing = [];
  for (let i = 0; i < totalChunks; i++) {
    if (present.has(`chunk_${i}`)) {
      received.push(i);
    } else {
      missing.push(i);
    }
  }
  return { received, missing };
};

const streamAppend = (srcPath, writeStream) => new Promise((resolve, reject) => {
  const rs = fs.createReadStream(srcPath, { highWaterMark: STREAM_HWM });
  rs.on('error', reject);
  rs.on('end', resolve);
  rs.pipe(writeStream, { end: false });
});

const mergeChunks = async ({ uploadId, totalChunks, filename }) => {
  if (mergingLocks.has(uploadId)) {
    return mergingLocks.get(uploadId);
  }

  const run = (async () => {
    const chunksDir = getChunksDir(uploadId);
    const { missing } = await getChunkPresence(chunksDir, totalChunks);
    if (missing.length) {
      throw new AppError(`Missing chunks: ${missing.join(', ')}`, 400);
    }

    const chunkPaths = Array.from({ length: totalChunks }, (_, i) => path.join(chunksDir, `chunk_${i}`));
    const stats = await Promise.all(chunkPaths.map(p => fsp.stat(p)));
    const totalBytes = stats.reduce((sum, s) => sum + s.size, 0);
    if (totalBytes > MAX_VIDEO_BYTES) {
      throw new AppError(`Total video size exceeds ${MAX_VIDEO_MB}MB limit`, 400);
    }

    const videosDir = dirFor('consent_video');
    const uid = crypto.randomBytes(4).toString('hex');
    const outName = `consent_video_${Date.now()}_${uid}${safeExtension(filename)}`;
    const outPath = path.join(videosDir, outName);

    const ws = fs.createWriteStream(outPath, { highWaterMark: STREAM_HWM });
    const wsFinished = new Promise((resolve, reject) => {
      ws.on('finish', resolve);
      ws.on('error', reject);
    });

    try {
      for (const chunkPath of chunkPaths) {
        await streamAppend(chunkPath, ws);
      }
      ws.end();
      await wsFinished;
    } catch (err) {
      ws.destroy();
      fsp.unlink(outPath).catch(() => {});
      throw err;
    }

    await fsp.rm(chunksDir, { recursive: true, force: true }).catch(() => {});

    const url = `/uploads/videos/${outName}`;
    return {
      consent_video_url: url,
      url,
      filename: outName,
      size: totalBytes,
    };
  })();

  mergingLocks.set(uploadId, run);
  try {
    return await run;
  } finally {
    mergingLocks.delete(uploadId);
  }
};

const cleanupUploadedTmp = files => {
  Object.values(files || {}).flat().forEach(f => {
    if (f?.path) fsp.unlink(f.path).catch(() => {});
  });
};

exports.uploadVideoChunk = async ({ userId, candidateId, body = {}, query = {}, files = {}, rawBuffer = null }) => {
  const allFiles = Object.values(files || {}).flat();
  const chunkFile = files.chunk?.[0] || files.video?.[0] || files.file?.[0] || files.consent_video?.[0] || allFiles[0];

  try {
    if (!chunkFile && !rawBuffer?.length) {
      throw new AppError('Chunk file is required (field name: chunk)', 400);
    }

    const uploadId = validateUploadId(body.upload_id ?? query.upload_id);
    const totalChunks = parseIntField(body.total_chunks ?? query.total_chunks, 'total_chunks', 1, MAX_CHUNKS);
    const chunkIndex = parseIntField(body.chunk_index ?? query.chunk_index, 'chunk_index', 0, totalChunks - 1);
    const autoMerge = String(body.auto_merge ?? query.auto_merge ?? 'true').toLowerCase() !== 'false';
    const filename = body.filename ?? query.filename ?? chunkFile?.originalname;

    const chunksDir = getChunksDir(uploadId);
    await fsp.mkdir(chunksDir, { recursive: true });
    const destPath = path.join(chunksDir, `chunk_${chunkIndex}`);

    if (rawBuffer) {
      await writeBufferAtomic(rawBuffer, destPath);
    } else {
      await moveFile(chunkFile.path, destPath);
    }

    const { received, missing } = await getChunkPresence(chunksDir, totalChunks);
    if (!autoMerge || missing.length > 0) {
      return {
        completed: false,
        upload_id: uploadId,
        chunk_index: chunkIndex,
        total_chunks: totalChunks,
        received_chunks: received.length,
        missing_chunks: missing,
      };
    }

    let candidate = null;
    if (candidateId) {
      candidate = await assertCandidateEditable(candidateId, userId);
    }

    const merged = await mergeChunks({ uploadId, totalChunks, filename });
    if (candidate) {
      await attachVideoToCandidate(candidate, merged.consent_video_url);
    }

    return {
      completed: true,
      upload_id: uploadId,
      chunk_index: chunkIndex,
      total_chunks: totalChunks,
      received_chunks: totalChunks,
      candidate_id: candidate ? candidate.id : null,
      ...merged,
    };
  } finally {
    cleanupUploadedTmp(files);
  }
};

exports.completeVideoUpload = async ({ userId, candidateId, body = {}, query = {} }) => {
  const uploadId = validateUploadId(body.upload_id ?? query.upload_id);
  const totalChunks = parseIntField(body.total_chunks ?? query.total_chunks, 'total_chunks', 1, MAX_CHUNKS);

  let candidate = null;
  if (candidateId) {
    candidate = await assertCandidateEditable(candidateId, userId);
  }

  const merged = await mergeChunks({
    uploadId,
    totalChunks,
    filename: body.filename ?? query.filename,
  });

  if (candidate) {
    await attachVideoToCandidate(candidate, merged.consent_video_url);
  }

  return {
    completed: true,
    upload_id: uploadId,
    total_chunks: totalChunks,
    candidate_id: candidate ? candidate.id : null,
    ...merged,
  };
};

exports.getVideoUploadStatus = async (query = {}) => {
  const uploadId = validateUploadId(query.upload_id);
  const totalChunks = parseIntField(query.total_chunks, 'total_chunks', 1, MAX_CHUNKS);
  const chunksDir = getChunksDir(uploadId);
  const { received, missing } = await getChunkPresence(chunksDir, totalChunks);
  return {
    upload_id: uploadId,
    total_chunks: totalChunks,
    received_chunks: received,
    missing_chunks: missing,
    ready_to_merge: missing.length === 0,
  };
};
