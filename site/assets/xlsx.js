/* ============================================================================
   Spark Lab — a minimal XLSX writer, no dependencies.
   ----------------------------------------------------------------------------
   The deployment rule for this application is that it must run with nothing
   installed and no network access: no npm, no CDN, no build step. That rule
   applies to exports too, so this writes the workbook itself rather than
   pulling in a library.

   What it produces: a real .xlsx (Office Open XML) — a ZIP of XML parts, with
   stored (uncompressed) entries, which every spreadsheet application reads.
   Numbers are numeric cells, not text, so a reader can add them up.

   Two things it deliberately does NOT do: formulas and shared strings. Inline
   strings are used instead, which is what "you can open it in Excel and it says
   what it should" needs, and nothing more.

   Works in the browser (window.SPARKLAB_XLSX) and under Node (module.exports),
   the same way gate-exit.js does, so the test suite can exercise the real
   generator rather than a copy of it.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SPARKLAB_XLSX = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ util -- */
  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    return new Uint8Array(Buffer.from(str, 'utf8'));
  }

  /* Control characters are illegal in XML 1.0 and make Excel refuse the file.
     They arrive in text copied out of other applications, so they are stripped
     rather than trusted. */
  function esc(value) {
    return String(value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /* Excel's own limit. A longer string is silently truncated by Excel on open,
     so it is truncated here where it can at least be reported. */
  var CELL_LIMIT = 32767;
  function clip(str) {
    str = String(str);
    return str.length > CELL_LIMIT ? str.slice(0, CELL_LIMIT - 1) + '\u2026' : str;
  }

  function colName(index) {
    var name = '';
    var n = index;
    while (n >= 0) {
      name = String.fromCharCode(65 + (n % 26)) + name;
      n = Math.floor(n / 26) - 1;
    }
    return name;
  }

  /* --------------------------------------------------------------- CRC32 -- */
  var CRC_TABLE = null;
  function crcTable() {
    if (CRC_TABLE) return CRC_TABLE;
    CRC_TABLE = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      CRC_TABLE[n] = c >>> 0;
    }
    return CRC_TABLE;
  }
  function crc32(bytes) {
    var table = crcTable();
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xFF];
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  /* ----------------------------------------------------------------- ZIP --- */
  /* Stored entries only. Compression would need a deflate implementation; the
     workbooks here are a few kilobytes, so the trade is not worth a dependency.
     ZIP64 is not implemented, so there is a hard ceiling at 4 GB and 65535
     entries — a limit this writer is nowhere near. */
  function dosTime(date) {
    return {
      time: ((date.getHours() & 0x1F) << 11) | ((date.getMinutes() & 0x3F) << 5) | (Math.floor(date.getSeconds() / 2) & 0x1F),
      date: (((date.getFullYear() - 1980) & 0x7F) << 9) | (((date.getMonth() + 1) & 0x0F) << 5) | (date.getDate() & 0x1F)
    };
  }

  function zip(files, now) {
    var stamp = dosTime(now || new Date());
    var locals = [];
    var centrals = [];
    var offset = 0;

    files.forEach(function (file) {
      var name = encodeUtf8(file.name);
      var data = file.data;
      var crc = crc32(data);

      var local = new Uint8Array(30 + name.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);      /* local file header signature */
      lv.setUint16(4, 20, true);              /* version needed to extract */
      lv.setUint16(6, 0x0800, true);          /* general purpose flag: UTF-8 names */
      lv.setUint16(8, 0, true);               /* compression method: stored */
      lv.setUint16(10, stamp.time, true);
      lv.setUint16(12, stamp.date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);    /* compressed size */
      lv.setUint32(22, data.length, true);    /* uncompressed size */
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);              /* extra field length */
      local.set(name, 30);
      locals.push(local, data);

      var central = new Uint8Array(46 + name.length);
      var cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);      /* central directory signature */
      cv.setUint16(4, 20, true);              /* version made by */
      cv.setUint16(6, 20, true);              /* version needed */
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, stamp.time, true);
      cv.setUint16(14, stamp.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);              /* extra */
      cv.setUint16(32, 0, true);              /* comment */
      cv.setUint16(34, 0, true);              /* disk number start */
      cv.setUint16(36, 0, true);              /* internal attributes */
      cv.setUint32(38, 0, true);              /* external attributes */
      cv.setUint32(42, offset, true);         /* offset of local header */
      central.set(name, 46);
      centrals.push(central);

      offset += local.length + data.length;
    });

    var centralSize = centrals.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);        /* end of central directory */
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    var total = offset + centralSize + end.length;
    var out = new Uint8Array(total);
    var p = 0;
    locals.forEach(function (part) { out.set(part, p); p += part.length; });
    centrals.forEach(function (part) { out.set(part, p); p += part.length; });
    out.set(end, p);
    return out;
  }

  /* --------------------------------------------------------------- styles --- */
  /* Five cell formats, which is all the export needs:
     0 default · 1 header · 2 money · 3 percent · 4 note (italic, wrapped) */
  var STYLES =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2">' +
      '<numFmt numFmtId="164" formatCode="#,##0"/>' +
      '<numFmt numFmtId="165" formatCode="0.0%"/>' +
    '</numFmts>' +
    '<fonts count="3">' +
      '<font><sz val="11"/><color rgb="FF1B2436"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
      '<font><i/><sz val="10"/><color rgb="FF5B6B85"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF14286E"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left/><right/><top/><bottom style="thin"><color rgb="FFC9D6EC"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">' +
        '<alignment wrapText="1" vertical="top"/>' +
      '</xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  var SHEET_LIMIT = 31;
  /* Excel's rules for a sheet name, enforced rather than hoping. */
  function sheetName(name, taken) {
    var clean = String(name || 'Sheet')
      .replace(/[\[\]\*\/\\\?:]/g, ' ')
      .replace(/\s+/g, ' ')          /* two illegal characters in a row left two spaces */
      .replace(/^'+|'+$/g, '')
      .trim();
    if (!clean) clean = 'Sheet';
    if (clean.length > SHEET_LIMIT) clean = clean.slice(0, SHEET_LIMIT);
    var candidate = clean;
    var i = 2;
    while (taken.indexOf(candidate.toLowerCase()) >= 0) {
      var suffix = ' (' + i + ')';
      candidate = clean.slice(0, SHEET_LIMIT - suffix.length) + suffix;
      i++;
    }
    taken.push(candidate.toLowerCase());
    return candidate;
  }

  function styleFor(type) {
    if (type === 'header') return 1;
    if (type === 'money') return 2;
    if (type === 'pct') return 3;
    if (type === 'note') return 4;
    return 0;
  }

  function cellXml(ref, value, type) {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'object' && !Array.isArray(value)) {
      return cellXml(ref, value.value !== undefined ? value.value : value.v, value.type || type);
    }
    var s = styleFor(type);
    var attr = ' r="' + ref + '"' + (s ? ' s="' + s + '"' : '');
    if (typeof value === 'number' && isFinite(value)) {
      return '<c' + attr + '><v>' + value + '</v></c>';
    }
    if (typeof value === 'boolean') {
      return '<c' + attr + ' t="inlineStr"><is><t>' + (value ? 'Yes' : 'No') + '</t></is></c>';
    }
    return '<c' + attr + ' t="inlineStr"><is><t xml:space="preserve">' + esc(clip(value)) + '</t></is></c>';
  }

  function sheetXml(sheet) {
    var columns = sheet.columns || [];
    var rows = sheet.rows || [];
    var lastCol = Math.max(0, columns.length - 1);
    var lastRow = rows.length + 1;

    var cols = '';
    if (columns.length) {
      cols = '<cols>' + columns.map(function (c, i) {
        return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' +
          (c.width || 18) + '" customWidth="1"/>';
      }).join('') + '</cols>';
    }

    var header = '';
    if (columns.length) {
      header = '<row r="1">' + columns.map(function (c, i) {
        return cellXml(colName(i) + '1', c.header === undefined ? '' : c.header, 'header');
      }).join('') + '</row>';
    }

    var body = rows.map(function (row, r) {
      var rowNumber = r + 2;
      if (!row) return '<row r="' + rowNumber + '"/>';
      var cells = [];
      for (var i = 0; i < Math.max(row.length, columns.length); i++) {
        var column = columns[i] || {};
        var xml = cellXml(colName(i) + rowNumber, row[i], column.type);
        if (xml) cells.push(xml);
      }
      return '<row r="' + rowNumber + '">' + cells.join('') + '</row>';
    }).join('');

    var freeze = sheet.freeze === false ? '' :
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<dimension ref="A1:' + colName(lastCol) + Math.max(lastRow, 1) + '"/>' +
        '<sheetViews><sheetView workbookViewId="0">' + freeze + '</sheetView></sheetViews>' +
        '<sheetFormatPr defaultRowHeight="15"/>' +
        cols +
        '<sheetData>' + header + body + '</sheetData>' +
      '</worksheet>';
  }

  /* ---------------------------------------------------------------- build --- */
  /**
   * build({ title, sheets: [{ name, columns: [{header, width, type}], rows, freeze }] })
   *   → { bytes: Uint8Array, name: string, sheets: [names] }
   * `type` is one of 'text' | 'money' | 'pct' | 'note' and only changes the
   * number format or font, never the value.
   */
  function build(spec, options) {
    spec = spec || {};
    var opts = options || {};
    var now = opts.now || new Date();
    var sheets = (spec.sheets || []).filter(function (s) { return s && (s.columns || []).length; });
    if (!sheets.length) throw new Error('a workbook needs at least one sheet with columns');

    var taken = [];
    var names = sheets.map(function (s) { return sheetName(s.name, taken); });

    var contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets.map(function (s, i) {
          return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ' +
            'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        }).join('') +
      '</Types>';

    var rootRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    var workbook =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets>' + names.map(function (name, i) {
          return '<sheet name="' + esc(name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
        }).join('') + '</sheets>' +
      '</workbook>';

    var workbookRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map(function (s, i) {
          return '<Relationship Id="rId' + (i + 1) + '" ' +
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
            'Target="worksheets/sheet' + (i + 1) + '.xml"/>';
        }).join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" ' +
          'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    var files = [
      { name: '[Content_Types].xml', data: encodeUtf8(contentTypes) },
      { name: '_rels/.rels', data: encodeUtf8(rootRels) },
      { name: 'xl/workbook.xml', data: encodeUtf8(workbook) },
      { name: 'xl/_rels/workbook.xml.rels', data: encodeUtf8(workbookRels) },
      { name: 'xl/styles.xml', data: encodeUtf8(STYLES) }
    ];
    sheets.forEach(function (sheet, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: encodeUtf8(sheetXml(sheet)) });
    });

    return { bytes: zip(files, now), name: spec.name || 'workbook.xlsx', sheets: names };
  }

  return { build: build, colName: colName, crc32: crc32, sheetName: sheetName, esc: esc };
});
