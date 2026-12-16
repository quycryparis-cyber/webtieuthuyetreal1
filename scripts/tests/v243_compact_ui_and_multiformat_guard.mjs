#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');
const WORKSPACE_ROOT = path.resolve(ROOT, '..', '..');

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dangPdfHtml = fs.readFileSync(path.join(ROOT, 'danglovepdf.html'), 'utf8');
const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const noirHubJs = fs.readFileSync(path.join(ROOT, 'modules', 'ui', 'noirCardHubShell.js'), 'utf8');
const tooltipJs = fs.readFileSync(path.join(ROOT, 'modules', 'ui', 'globalTooltipEngine.js'), 'utf8');
const mod46Js = fs.readFileSync(path.join(ROOT, 'mod46_danglovepdf_and_doc_converter.js'), 'utf8');
const uscJs = fs.readFileSync(path.join(ROOT, 'modules', 'pdf', 'universalSmartConverter.js'), 'utf8');
const smfJs = fs.readFileSync(path.join(ROOT, 'modules', 'pdf', 'smartMultiFormatMergeSplit.js'), 'utf8');
const skillMd = fs.readFileSync(path.join(WORKSPACE_ROOT, '.agents', 'skills', 'LanguageGraphicBi', 'SKILL.md'), 'utf8');

// Minimal real PKZIP-compatible JSZip mock using Node built-in zlib (writes real Local File Headers!)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

class MiniRealZip {
  constructor() {
    this._order = [];
    this.files = {};
  }
  file(name, data, opts = {}) {
    if (arguments.length === 1) return this.files[name] || null;
    const raw =
      typeof data === 'string'
        ? Buffer.from(data, 'utf8')
        : data instanceof Uint8Array
          ? Buffer.from(data)
          : Buffer.from(data);
    const comp = opts.compression || 'DEFLATE';
    if (!this.files[name]) this._order.push(name);
    this.files[name] = {
      name,
      dir: false,
      compression: comp,
      _buf: raw,
      async async(type) {
        if (type === 'string') return this._buf.toString('utf8');
        if (type === 'uint8array') return new Uint8Array(this._buf);
        return this._buf;
      },
    };
    return this;
  }
  remove(name) {
    delete this.files[name];
    this._order = this._order.filter((n) => n !== name);
  }
  async generateAsync({ type = 'uint8array', compression } = {}) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const name of this._order) {
      const entry = this.files[name];
      if (!entry) continue;
      const nameBuf = Buffer.from(name, 'utf8');
      const uncomp = entry._buf;
      const useStore = (entry.compression || compression || 'DEFLATE') === 'STORE';
      const method = useStore ? 0 : 8;
      const compData = useStore ? uncomp : zlib.deflateRawSync(uncomp);
      const crc = crc32(uncomp);

      const lh = Buffer.alloc(30 + nameBuf.length);
      lh.writeUInt32LE(0x04034b50, 0);
      lh.writeUInt16LE(20, 4);
      lh.writeUInt16LE(0, 6);
      lh.writeUInt16LE(method, 8);
      lh.writeUInt16LE(0, 10);
      lh.writeUInt16LE(0, 12);
      lh.writeUInt32LE(crc, 14);
      lh.writeUInt32LE(compData.length, 18);
      lh.writeUInt32LE(uncomp.length, 22);
      lh.writeUInt16LE(nameBuf.length, 26);
      lh.writeUInt16LE(0, 28);
      nameBuf.copy(lh, 30);

      const ch = Buffer.alloc(46 + nameBuf.length);
      ch.writeUInt32LE(0x02014b50, 0);
      ch.writeUInt16LE(20, 4);
      ch.writeUInt16LE(20, 6);
      ch.writeUInt16LE(0, 8);
      ch.writeUInt16LE(method, 10);
      ch.writeUInt16LE(0, 12);
      ch.writeUInt16LE(0, 14);
      ch.writeUInt32LE(crc, 16);
      ch.writeUInt32LE(compData.length, 20);
      ch.writeUInt32LE(uncomp.length, 24);
      ch.writeUInt16LE(nameBuf.length, 28);
      ch.writeUInt16LE(0, 30);
      ch.writeUInt16LE(0, 32);
      ch.writeUInt16LE(0, 34);
      ch.writeUInt16LE(0, 36);
      ch.writeUInt32LE(0, 38);
      ch.writeUInt32LE(offset, 42);
      nameBuf.copy(ch, 46);

      localParts.push(lh, compData);
      centralParts.push(ch);
      offset += lh.length + compData.length;
    }
    const centralBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(centralParts.length, 8);
    eocd.writeUInt16LE(centralParts.length, 10);
    eocd.writeUInt32LE(centralBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);
    const full = Buffer.concat([...localParts, centralBuf, eocd]);
    return type === 'uint8array' ? new Uint8Array(full) : full;
  }
  static async loadAsync(buf) {
    const b = Buffer.from(buf);
    const z = new MiniRealZip();
    let pos = 0;
    while (pos + 30 <= b.length && b.readUInt32LE(pos) === 0x04034b50) {
      const method = b.readUInt16LE(pos + 8);
      const compSize = b.readUInt32LE(pos + 18);
      const nameLen = b.readUInt16LE(pos + 26);
      const extraLen = b.readUInt16LE(pos + 28);
      const name = b.subarray(pos + 30, pos + 30 + nameLen).toString('utf8');
      const dataStart = pos + 30 + nameLen + extraLen;
      const compSlice = b.subarray(dataStart, dataStart + compSize);
      const raw = method === 0 ? Buffer.from(compSlice) : zlib.inflateRawSync(compSlice);
      z.file(name, raw, { compression: method === 0 ? 'STORE' : 'DEFLATE' });
      pos = dataStart + compSize;
    }
    return z;
  }
}

const sandbox = {};
const loadSmf = vm.runInThisContext(`(function(window, globalThis){\n${smfJs}\nreturn window.NoirSmartMultiFormatMergeSplit;\n})`);
const smf = loadSmf(sandbox, sandbox);
assert.ok(smf, 'NoirSmartMultiFormatMergeSplit must export cleanly');

const passed = [];
async function check(name, fn) {
  await fn();
  passed.push(name);
  console.log(`PASS: ${name}`);
}

await check('1. Compact Clean-UI CSS, borderless centered headings & iOS WebClip hover guard', () => {
  assert.ok(indexHtml.includes('.bns-sec-title'), 'index.html must define .bns-sec-title');
  assert.ok(indexHtml.includes('.bns-compact-grid[data-count="2"]'), 'index.html must define data-count="2" grid');
  assert.ok(indexHtml.includes('.bns-compact-grid[data-count="5plus"]'), 'index.html must define data-count="5plus" grid');
  assert.ok(indexHtml.includes('.bns-compact-card.has-badge'), 'index.html must define .has-badge card rule');
  assert.ok(indexHtml.includes('id="noir-subhub-header-bar" class="bns-sec-title"'), '#noir-subhub-header-bar must use borderless centered .bns-sec-title');
  assert.ok(indexHtml.includes('max-w-[500px]'), '#modal-writing-mode-chooser must use compact max-w-[500px]');
  assert.ok(indexHtml.includes('max-w-[740px]'), '#noir-home-4hubs-screen must use compact max-w-[740px]');
  assert.ok(noirHubJs.includes('class="bns-sec-num"'), 'noirCardHubShell must style section number cleanly');
  assert.ok(noirHubJs.includes("cardBtn.classList.toggle('has-badge'"), 'noirCardHubShell must keep .has-badge synced');
  assert.ok(tooltipJs.includes("matchMedia('(hover: hover)')"), 'globalTooltipEngine must guard desktop hover for iOS WebClip');
  assert.ok(skillMd.includes('Tiêu chí 6b'), 'LanguageGraphicBi SKILL.md must include Tiêu chí 6b');
});

await check('2. Mod 46 & UniversalSmartConverter strip lingering icons/padding and expose "Định dạng khác" button', () => {
  assert.ok(!mod46Js.includes('<div class="text-5xl">📂</div>'), 'mod46 dropzone must not show 📂 icon');
  assert.ok(!mod46Js.includes('<div class="text-4xl">${tool.icon}</div>'), 'mod46 header must not show huge tool.icon');
  assert.ok(mod46Js.includes('id="btn-mod46-other-formats"'), 'mod46 must render #btn-mod46-other-formats');
  assert.ok(mod46Js.includes("tool.id === 'merge' || tool.id === 'split'"), 'Other Formats CTA must be rendered on both merge and split');
  assert.ok(!uscJs.includes('<div class="text-2xl mb-1">📁</div>'), 'universalSmartConverter must not show 📁 icon');
  assert.ok(!uscJs.includes('<div class="text-3xl">✨</div>'), 'universalSmartConverter must not show ✨ icon');
  assert.ok(uscJs.includes('convertSingleFileToPdfBytes'), 'universalSmartConverter must export convertSingleFileToPdfBytes');
  assert.ok(indexHtml.includes('modules/pdf/smartMultiFormatMergeSplit.js'), 'index.html must load smartMultiFormatMergeSplit.js');
  assert.ok(dangPdfHtml.includes('modules/pdf/smartMultiFormatMergeSplit.js'), 'danglovepdf.html must load smartMultiFormatMergeSplit.js');
  assert.ok(swJs.includes('./modules/pdf/smartMultiFormatMergeSplit.js'), 'sw.js must cache smartMultiFormatMergeSplit.js');
});

await check('3. OOXML Native DOCX Merge preserves namespaces, remaps rId/media/docPr/bookmarks/numId, strips secondary headers', async () => {
  const mkDocx = async ({ extraNs = '', ignorable = '', body = '', rels = '', media = {}, styles = '', numbering = '' }) => {
    const z = new MiniRealZip();
    z.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>`
    );
    z.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ${extraNs} ${ignorable ? `mc:Ignorable="${ignorable}"` : ''}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`
    );
    z.file(
      'word/_rels/document.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`
    );
    if (styles) z.file('word/styles.xml', styles);
    if (numbering) z.file('word/numbering.xml', numbering);
    for (const [k, v] of Object.entries(media)) z.file(k, v);
    return z.generateAsync({ type: 'uint8array' });
  };

  const doc1 = await mkDocx({
    ignorable: 'w14',
    body: `<w:p><w:bookmarkStart w:id="0" w:name="bm1"/><w:r><w:t>Trang 1</w:t><w:drawing><wp:docPr id="1" name="Pic1"/><a:blip r:embed="rId1"/></w:drawing></w:r><w:bookmarkEnd w:id="0"/></w:p>`,
    rels: `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>`,
    media: { 'word/media/image1.png': Buffer.from([137, 80, 78, 71]) },
  });
  const doc2 = await mkDocx({
    extraNs: 'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"',
    ignorable: 'w14 wps',
    body: `<w:p><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr><w:bookmarkStart w:id="0" w:name="bm2"/><w:r><w:t>Trang 2</w:t><w:drawing><wp:docPr id="1" name="Pic2"/><a:blip r:embed="rId1"/></w:drawing></w:r><w:bookmarkEnd w:id="0"/><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="rId9"/></w:sectPr></w:pPr></w:p>`,
    rels: `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/photo.webp"/>`,
    media: { 'word/media/photo.webp': Buffer.from('RIFFWEBP') },
    numbering: `<?xml version="1.0" encoding="UTF-8"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num></w:numbering>`,
  });

  const mergedBytes = await smf.mergeDocxOoxmlNative([doc1, doc2], { JSZip: MiniRealZip });
  const mergedZip = await MiniRealZip.loadAsync(mergedBytes);
  const outDocXml = await mergedZip.file('word/document.xml').async('string');
  const outRelsXml = await mergedZip.file('word/_rels/document.xml.rels').async('string');
  const outTypesXml = await mergedZip.file('[Content_Types].xml').async('string');

  assert.ok(outDocXml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'), 'Must restore XML declaration');
  assert.ok(outDocXml.includes('xmlns:w14='), 'Must merge missing xmlns:w14 onto root');
  assert.ok(outDocXml.includes('xmlns:wps='), 'Must merge missing xmlns:wps onto root');
  assert.ok(outDocXml.includes('mc:Ignorable="w14 wps"'), 'Must merge mc:Ignorable list');
  assert.ok(!outDocXml.includes('w:headerReference'), 'Must strip secondary headerReference');
  assert.ok(outDocXml.includes('r:embed="m2_rId1"'), 'Must remap secondary media rId');
  assert.ok(outDocXml.includes('<w:br w:type="page"/>'), 'Must insert page break between merged docs');
  assert.ok(outDocXml.includes('w:numId w:val="1001"'), 'Must offset secondary numId by +1000');

  const docPrIds = [...outDocXml.matchAll(/<wp:docPr[^>]*\bid="(\d+)"/g)].map((m) => m[1]);
  assert.equal(new Set(docPrIds).size, docPrIds.length, 'Zero duplicate wp:docPr/@id allowed');
  const bmStartIds = [...outDocXml.matchAll(/<w:bookmarkStart[^>]*\bw:id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(bmStartIds).size, bmStartIds.length, 'Zero duplicate bookmarkStart/@w:id allowed');

  assert.ok(mergedZip.file('word/media/m2_photo.webp'), 'Must copy prefixed media into word/media/');
  assert.ok(outRelsXml.includes('Id="m2_rId1"'), 'Must add remapped relationship');
  assert.ok(outTypesXml.includes('Extension="webp"'), 'Must sync webp Content-Type in [Content_Types].xml');

  // Test fallback trigger on footnotes
  const docWithFootnotes = await mkDocx({
    body: `<w:p><w:r><w:footnoteReference w:id="1"/></w:r></w:p>`,
  });
  let fallbackTriggered = false;
  try {
    await smf.mergeDocxOoxmlNative([doc1, docWithFootnotes], { JSZip: MiniRealZip });
  } catch (err) {
    fallbackTriggered = err?.code === 'FALLBACK_REQUIRED';
  }
  assert.ok(fallbackTriggered, 'Must trigger FALLBACK_REQUIRED when secondary docx has footnotes');
});

await check('4. OOXML Native DOCX Split slices cleanly and prunes unreferenced media', async () => {
  const z = new MiniRealZip();
  z.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chuong 1</w:t><a:blip r:embed="rId1"/></w:r></w:p><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chuong 2</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`
  );
  z.file(
    'word/_rels/document.xml.rels',
    `<Relationships><Relationship Id="rId1" Target="media/img1.png"/></Relationships>`
  );
  z.file('word/media/img1.png', Buffer.from([1, 2, 3, 4]));
  const srcBytes = await z.generateAsync({ type: 'uint8array' });

  const parts = await smf.splitDocxOoxmlNative(srcBytes, 'heading', 1, { JSZip: MiniRealZip });
  assert.equal(parts.length, 2, 'Must split into 2 heading chapters');
  const z1 = await MiniRealZip.loadAsync(parts[0]);
  const z2 = await MiniRealZip.loadAsync(parts[1]);
  assert.ok(z1.file('word/media/img1.png'), 'Part 1 must retain referenced img1.png');
  assert.ok(!z2.file('word/media/img1.png'), 'Part 2 must prune unreferenced img1.png');
});

await check('5. EPUB Merge & Split enforce entry #0 === "mimetype" with STORE (compressionMethod === 0)', async () => {
  const b1 = await smf.buildValidEpubBytes(
    'Sach 1',
    [{ title: 'Ch 1', xhtml: '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Ch 1</title></head><body><h1>Ch 1</h1></body></html>' }],
    { JSZip: MiniRealZip }
  );
  const b2 = await smf.buildValidEpubBytes(
    'Sach 2',
    [{ title: 'Ch 2', xhtml: '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Ch 2</title></head><body><h1>Ch 2</h1></body></html>' }],
    { JSZip: MiniRealZip }
  );
  const mergedEpub = await smf.mergeEpubBuffers([b1, b2], 'TongHop', { JSZip: MiniRealZip });

  // Verify raw PKZIP Local File Header at byte 0!
  const raw = Buffer.from(mergedEpub);
  assert.equal(raw.readUInt32LE(0), 0x04034b50, 'Valid PKZIP Local File Header signature at offset 0');
  assert.equal(raw.readUInt16LE(8), 0, 'Entry #0 compressionMethod MUST be 0 (STORE uncompressed)');
  const nameLen = raw.readUInt16LE(26);
  const entry0Name = raw.subarray(30, 30 + nameLen).toString('utf8');
  assert.equal(entry0Name, 'mimetype', 'Entry #0 filename MUST be strictly "mimetype"');

  const splitParts = await smf.splitEpubBuffer(mergedEpub, 'TongHop.epub', 'per_chapter', 1, { JSZip: MiniRealZip });
  assert.equal(splitParts.length, 2, 'Must split merged EPUB back into 2 chapters');
  const part0 = Buffer.from(splitParts[0].bytes);
  assert.equal(part0.readUInt16LE(8), 0, 'Split EPUB entry #0 MUST also be STORE (method 0)');
});

await check('6. SheetJS name sanitizer, range parser & TXT/JSON merge/split work cleanly', () => {
  const used = new Set();
  const s1 = smf.sanitizeSheetName('Bao:Cao/Nam?2026*[DuLieu]RatDaiVuotQua31KyTu', used);
  const s2 = smf.sanitizeSheetName('Bao:Cao/Nam?2026*[DuLieu]RatDaiVuotQua31KyTu', used);
  assert.ok(s1.length <= 31 && s2.length <= 31, 'Sheet names must be <= 31 chars');
  assert.ok(!/[:\\/?*\[\]]/.test(s1), 'Sheet name must have zero illegal Excel chars');
  assert.notEqual(s1, s2, 'Duplicate sheet names must be deduplicated');

  assert.deepEqual(smf.parseRangeString('1-3, 5', 6), [[0, 1, 2], [4]]);
  const mergedJson = smf.mergeTextOrJsonItems([{ text: '[1,2]' }, { text: '[3,4]' }], 'json');
  assert.deepEqual(JSON.parse(mergedJson), [1, 2, 3, 4]);
  const splitJson = smf.splitTextOrJsonContent(mergedJson, 'data.json', 'json', 'every_n_items', 2);
  assert.equal(splitJson.length, 2);
});

console.log(`\nALL ${passed.length}/${passed.length} V243 COMPACT-UI & MULTI-FORMAT MERGE/SPLIT GUARD CHECKS PASSED`);
