const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const crc32 = buf => {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const toDosDateTime = date => {
  const d = date instanceof Date ? date : new Date();
  const year = Math.max(1980, d.getFullYear()) - 1980;
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const seconds = Math.floor(d.getSeconds() / 2);
  return {
    dosTime: (hours << 11) | (minutes << 5) | seconds,
    dosDate: (year << 9) | (month << 5) | day,
  };
};

const sanitizeEntryName = (rawName, index, usedNames) => {
  const base = path
    .basename(String(rawName || ''))
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/^-+/, '')
    .trim();
  const fallback = base || `file_${index + 1}.bin`;
  if (!usedNames.has(fallback)) {
    usedNames.add(fallback);
    return fallback;
  }
  const ext = path.extname(fallback);
  const stem = ext ? fallback.slice(0, -ext.length) : fallback;
  let suffix = 2;
  let candidate = `${stem}_${suffix}${ext}`;
  while (usedNames.has(candidate)) {
    suffix += 1;
    candidate = `${stem}_${suffix}${ext}`;
  }
  usedNames.add(candidate);
  return candidate;
};

/**
 * Build a standard PKZIP buffer from `{ name, data }` entries without external dependencies.
 */
exports.buildZipBuffer = (entries = []) => {
  const localParts = [];
  const centralParts = [];
  const usedNames = new Set();
  let offset = 0;
  const { dosTime, dosDate } = toDosDateTime(new Date());

  entries.forEach((entry, index) => {
    const entryName = sanitizeEntryName(entry?.name, index, usedNames);
    const rawData = Buffer.isBuffer(entry?.data) ? entry.data : Buffer.from(entry?.data || '');
    const isAscii = /^[\x20-\x7e]+$/.test(entryName);
    const nameBuf = Buffer.from(entryName, 'utf8');
    const flag = isAscii ? 0 : 0x0800;
    const crc = crc32(rawData);
    const deflated = zlib.deflateRawSync(rawData);
    const useDeflate = deflated.length < rawData.length;
    const payload = useDeflate ? deflated : rawData;
    const method = useDeflate ? 8 : 0;
    const versionNeeded = useDeflate ? 20 : 10;

    // Local file header (30 bytes + filename)
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(versionNeeded, 4);
    local.writeUInt16LE(flag, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(rawData.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localParts.push(local, payload);

    // Central directory header (46 bytes + filename)
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4); // version made by: Unix (3), PKZIP 3.0
    central.writeUInt16LE(versionNeeded, 6);
    central.writeUInt16LE(flag, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(rawData.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0x81a40020 >>> 0, 38); // Unix -rw-r--r-- + DOS archive bit
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centralParts.push(central);
    offset += local.length + payload.length;
  });

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
};

/**
 * Build a ZIP buffer using system Info-ZIP (`zip`) for maximum OS compatibility,
 * falling back to the pure-Node PKZIP builder if `zip` is unavailable.
 */
exports.buildZipArchiveBuffer = async (entries = []) => {
  if (!entries.length) {
    return exports.buildZipBuffer([]);
  }

  let tempDir;
  try {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ats360-zip-'));
    const usedNames = new Set();
    const fileNames = [];

    for (let i = 0; i < entries.length; i += 1) {
      const entryName = sanitizeEntryName(entries[i]?.name, i, usedNames);
      const rawData = Buffer.isBuffer(entries[i]?.data)
        ? entries[i].data
        : Buffer.from(entries[i]?.data || '');
      fs.writeFileSync(path.join(tempDir, entryName), rawData);
      fileNames.push(entryName);
    }

    const outZip = 'archive.zip';
    await execFileAsync('zip', ['-q', outZip, ...fileNames], {
      cwd: tempDir,
      timeout: 60000,
    });
    return fs.readFileSync(path.join(tempDir, outZip));
  } catch (err) {
    console.warn(`[zip] Falling back to pure-Node ZIP builder: ${err.message}`);
    return exports.buildZipBuffer(entries);
  } finally {
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
};
