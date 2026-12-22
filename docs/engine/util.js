export const cleanText = (s, max) =>
  String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// Works in Node and in browsers, including plain http pages.
export const randomId = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

export function newCode() {
  const L = 'BCDFGHJKLMNPRSTVWXZ'; // no vowels, so no accidental words in front of the in-laws
  return Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join('');
}

const HEX = /^#[0-9a-f]{6}$/i;

// Strokes are [{c:'#rrggbb', w:width, p:[x,y,x,y...]}] on a 1000x1000 canvas.
export function cleanStrokes(input, maxNumbers = 60000) {
  if (!Array.isArray(input)) return [];
  const out = [];
  let budget = maxNumbers;
  for (const s of input) {
    if (!s || !HEX.test(s.c) || !Array.isArray(s.p) || s.p.length < 2) continue;
    if (budget < s.p.length) break;
    budget -= s.p.length;
    const p = s.p.slice(0, s.p.length & ~1)
      .map((n) => Math.round(Math.max(-50, Math.min(1050, Number(n) || 0))));
    out.push({ c: s.c, w: Math.max(2, Math.min(200, Number(s.w) || 12)), p });
  }
  return out;
}
