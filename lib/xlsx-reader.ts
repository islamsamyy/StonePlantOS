import { inflateRawSync } from "node:zlib";
import Papa from "papaparse";

/**
 * Checks whether a buffer starts with the ZIP / OpenXML (.xlsx) magic header (`PK\x03\x04`).
 */
export function isXlsxBuffer(buf: Uint8Array): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04
  );
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/&amp;/g, "&");
}

function colRefToIndex(cellRef: string): number {
  const match = cellRef.match(/^([A-Z]+)/i);
  if (!match) return -1;
  const letters = match[1].toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function readZipEntries(buf: Uint8Array): Map<string, Buffer> {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const entries = new Map<string, Buffer>();

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the end
  let eocdOffset = -1;
  const minEocd = Math.max(0, b.length - 65557);
  for (let i = b.length - 22; i >= minEocd; i--) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error("Invalid .xlsx file: ZIP End of Central Directory not found.");
  }

  const totalEntries = b.readUInt16LE(eocdOffset + 10);
  const cdOffset = b.readUInt32LE(eocdOffset + 16);

  let ptr = cdOffset;
  for (let i = 0; i < totalEntries && ptr + 46 <= b.length; i++) {
    if (b.readUInt32LE(ptr) !== 0x02014b50) break;
    const compressionMethod = b.readUInt16LE(ptr + 10);
    const compressedSize = b.readUInt32LE(ptr + 20);
    const fileNameLen = b.readUInt16LE(ptr + 28);
    const extraLen = b.readUInt16LE(ptr + 30);
    const commentLen = b.readUInt16LE(ptr + 32);
    const localHeaderOffset = b.readUInt32LE(ptr + 42);

    const fileName = b.toString("utf8", ptr + 46, ptr + 46 + fileNameLen);
    ptr += 46 + fileNameLen + extraLen + commentLen;

    if (
      fileName === "xl/sharedStrings.xml" ||
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(fileName)
    ) {
      if (
        localHeaderOffset + 30 <= b.length &&
        b.readUInt32LE(localHeaderOffset) === 0x04034b50
      ) {
        const localNameLen = b.readUInt16LE(localHeaderOffset + 26);
        const localExtraLen = b.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const rawSlice = b.subarray(dataStart, dataStart + compressedSize);
        const uncompressed =
          compressionMethod === 0
            ? Buffer.from(rawSlice)
            : compressionMethod === 8
            ? inflateRawSync(rawSlice)
            : null;
        if (uncompressed) {
          entries.set(fileName, uncompressed);
        }
      }
    }
  }

  return entries;
}

/**
 * Converts an OpenXML `.xlsx` worksheet buffer into CSV text using Node's built-in `zlib`.
 */
export function xlsxBufferToCsv(buf: Uint8Array): string {
  const entries = readZipEntries(buf);

  const sharedStrings: string[] = [];
  const ssBuf = entries.get("xl/sharedStrings.xml");
  if (ssBuf) {
    const ssXml = ssBuf.toString("utf8");
    const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let siMatch: RegExpExecArray | null;
    while ((siMatch = siRegex.exec(ssXml)) !== null) {
      const siInner = siMatch[1];
      const parts: string[] = [];
      const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
      let tMatch: RegExpExecArray | null;
      while ((tMatch = tRegex.exec(siInner)) !== null) {
        parts.push(decodeXmlEntities(tMatch[1]));
      }
      sharedStrings.push(parts.join(""));
    }
  }

  let sheetBuf = entries.get("xl/worksheets/sheet1.xml");
  if (!sheetBuf) {
    for (const [k, v] of entries.entries()) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(k)) {
        sheetBuf = v;
        break;
      }
    }
  }
  if (!sheetBuf) {
    throw new Error("Invalid .xlsx file: No worksheet XML found.");
  }

  const sheetXml = sheetBuf.toString("utf8");
  const rows: string[][] = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowAttrs = rowMatch[1];
    const rowInner = rowMatch[2];
    const rAttrMatch = rowAttrs.match(/\br="(\d+)"/);
    const rowNumber = rAttrMatch ? Number(rAttrMatch[1]) : rows.length + 1;

    while (rows.length < rowNumber - 1) {
      rows.push([]);
    }

    const rowCells: string[] = [];
    const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;

    while ((cellMatch = cellRegex.exec(rowInner)) !== null) {
      const cellAttrs = cellMatch[1];
      const cellInner = cellMatch[2] ?? "";

      const refMatch = cellAttrs.match(/\br="([A-Z]+\d+)"/i);
      const typeMatch = cellAttrs.match(/\bt="([^"]+)"/);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : rowCells.length;
      const cellType = typeMatch ? typeMatch[1] : "";

      let val = "";
      if (cellType === "inlineStr") {
        const tMatch = cellInner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        val = tMatch ? decodeXmlEntities(tMatch[1]) : "";
      } else {
        const vMatch = cellInner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        if (vMatch) {
          const rawV = decodeXmlEntities(vMatch[1]);
          if (cellType === "s") {
            const sIdx = Number(rawV);
            val = sharedStrings[sIdx] ?? rawV;
          } else {
            val = rawV;
          }
        }
      }

      if (colIdx >= 0) {
        while (rowCells.length <= colIdx) {
          rowCells.push("");
        }
        rowCells[colIdx] = val;
      }
    }

    rows.push(rowCells);
  }

  return Papa.unparse(rows, { newline: "\n" });
}
