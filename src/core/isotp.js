// Parse ELM327 output (headers ON, CAN) into complete ISO-TP payloads per ECU.
// Input lines look like "7E8064100BE3EB813" (11-bit) or "18DAF11006410..." (29-bit),
// with or without spaces. Returns [{ header: '7E8', bytes: [..payload..] }].

export function cleanLines(raw) {
  return String(raw)
    .split(/[\r\n]+/)
    .map((l) => l.replace(/>/g, '').trim())
    .filter((l) => l && !/^(SEARCHING|BUS INIT|OK|\?)/i.test(l));
}

export function splitHeader(line) {
  const hex = line.replace(/\s+/g, '').toUpperCase();
  if (!/^[0-9A-F]+$/.test(hex)) return null;
  // 11-bit header = 3 hex chars; 29-bit = 8 hex chars. 11-bit lines have odd length.
  const hlen = hex.length % 2 === 1 ? 3 : 8;
  if (hex.length <= hlen) return null;
  const header = hex.slice(0, hlen);
  const bytes = [];
  for (let i = hlen; i + 1 < hex.length + 1; i += 2) {
    const b = hex.slice(i, i + 2);
    if (b.length === 2) bytes.push(parseInt(b, 16));
  }
  return { header, bytes };
}

export function assemble(raw) {
  const frames = {};
  const order = [];
  for (const line of cleanLines(raw)) {
    const f = splitHeader(line);
    if (!f || !f.bytes.length) continue;
    if (!frames[f.header]) { frames[f.header] = []; order.push(f.header); }
    frames[f.header].push(f.bytes);
  }
  const out = [];
  for (const header of order) {
    let buf = null; let len = 0;
    for (const fr of frames[header]) {
      const pci = fr[0] >> 4;
      if (pci === 0) {
        const n = fr[0] & 0x0f;
        out.push({ header, bytes: fr.slice(1, 1 + n) });
        buf = null;
      } else if (pci === 1) {
        len = ((fr[0] & 0x0f) << 8) | fr[1];
        buf = fr.slice(2);
      } else if (pci === 2 && buf) {
        buf = buf.concat(fr.slice(1));
        if (buf.length >= len) { out.push({ header, bytes: buf.slice(0, len) }); buf = null; }
      }
    }
    if (buf && buf.length) out.push({ header, bytes: buf.slice(0, len || buf.length), partial: true });
  }
  return out;
}

// Headers OFF (non-CAN protocols): every line is plain data bytes.
export function plainBytes(raw) {
  const lines = cleanLines(raw).filter((l) => /^[0-9A-F\s]+$/i.test(l));
  return lines.map((l) => (l.replace(/\s+/g, '').match(/../g) || []).map((h) => parseInt(h, 16)));
}

export const toHex = (bytes) => bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
