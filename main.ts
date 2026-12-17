// Top-10 word frequency, least CPU: single pass over the input bytes,
// zero per-word allocation. Words up to 12 letters pack exactly into two
// int32 keys (5 bits per letter, first six + next six); words of 1-3
// letters count in a direct array indexed by their packed key; longer
// words key on first-six + a negative FNV hash and are verified byte for
// byte, so hash collisions never merge distinct words.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = readdirSync(inDir);
let name = names[0];
for (let q = 0; q < names.length; q++) {
  if (names[q].endsWith('.in')) { name = names[q]; break; }
}
const raw = readFileSync(inDir + '/' + name);
const n = raw.length;
// Sentinel copy: buf[n] = 0 stops every word scan without a bounds check.
const buf = Buffer.allocUnsafe(n + 1);
raw.copy(buf, 0);
buf[n] = 0;

// Table sized for the field: sub-megabyte texts can hold ~88k distinct
// words, megabyte prose far fewer, and multi-megabyte texts are long-word
// families with few distinct words; growth doubles past 70% load anyway,
// so a small table only ever costs one rehash, never correctness.
let size = n < 200000 ? 16384 : n < 1000000 ? 131072 : n < 2500000 ? 65536 : 32768;
let mask = size - 1;
let shift = 32 - Math.log2(size);
let k1s = new Int32Array(size);
let k2s = new Int32Array(size);
let cnts = new Int32Array(size);
let offs = new Int32Array(size);
let lens = new Int32Array(size);
// Direct counts for 1-3 letter words, indexed by packed key (max 27482).
const dCnt = new Int32Array(27483);
const dOff = new Int32Array(27483);
const dList = [];
let distinct = 0;
let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97) { i++; continue; }
  const start = i;
  let k1 = c - 96; i++; c = buf[i];
  let k2 = 0;
  if (c >= 97) { k1 = (k1 << 5) | (c - 96); i++; c = buf[i];
    if (c >= 97) { k1 = (k1 << 5) | (c - 96); i++; c = buf[i];
      if (c >= 97) { k1 = (k1 << 5) | (c - 96); i++; c = buf[i];
        if (c >= 97) { k1 = (k1 << 5) | (c - 96); i++; c = buf[i];
          if (c >= 97) { k1 = (k1 << 5) | (c - 96); i++; c = buf[i];
            if (c >= 97) { k2 = c - 96; i++; c = buf[i];
              if (c >= 97) { k2 = (k2 << 5) | (c - 96); i++; c = buf[i];
                if (c >= 97) { k2 = (k2 << 5) | (c - 96); i++; c = buf[i];
                  if (c >= 97) { k2 = (k2 << 5) | (c - 96); i++; c = buf[i];
                    if (c >= 97) { k2 = (k2 << 5) | (c - 96); i++; c = buf[i];
                      if (c >= 97) { k2 = (k2 << 5) | (c - 96); i++; c = buf[i];
                        while (c >= 97) { i++; c = buf[i]; }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  const len = i - start;
  if (len <= 3) {
    if (dCnt[k1] === 0) { dOff[k1] = start; dList.push(k1); }
    dCnt[k1]++;
    continue;
  }
  if (len > 12) {
    let h = 2166136261;
    for (let j = start; j < i; j++) h = Math.imul(h ^ buf[j], 16777619);
    k2 = h | -2147483648; // sign bit separates long keys from packed ones
  }
  let idx = Math.imul(k1 ^ k2, 2654435761) >>> shift;
  for (;;) {
    const a = k1s[idx];
    if (a === 0) {
      k1s[idx] = k1; k2s[idx] = k2; cnts[idx] = 1; offs[idx] = start; lens[idx] = len;
      distinct++;
      if (distinct * 10 > size * 7) {
        const oa = k1s, ob = k2s, oc = cnts, oo = offs, ol = lens, os = size;
        size *= 2; mask = size - 1; shift--;
        k1s = new Int32Array(size); k2s = new Int32Array(size);
        cnts = new Int32Array(size); offs = new Int32Array(size); lens = new Int32Array(size);
        for (let s = 0; s < os; s++) {
          if (oa[s] === 0) continue;
          let t = Math.imul(oa[s] ^ ob[s], 2654435761) >>> shift;
          while (k1s[t] !== 0) t = (t + 1) & mask;
          k1s[t] = oa[s]; k2s[t] = ob[s]; cnts[t] = oc[s]; offs[t] = oo[s]; lens[t] = ol[s];
        }
      }
      break;
    }
    if (a === k1 && k2s[idx] === k2) {
      if (len <= 12) { cnts[idx]++; break; }
      if (lens[idx] === len && raw.compare(raw, offs[idx], offs[idx] + len, start, i) === 0) {
        cnts[idx]++;
        break;
      }
    }
    idx = (idx + 1) & mask;
  }
}

// Partial top-10: one scan, threshold reject, exact byte-order ties.
const tCnt = new Int32Array(10);
const tOff = new Int32Array(10);
const tLen = new Int32Array(10);
let topN = 0;
let thresh = 0;
function consider(cnt, off, len) {
  if (topN === 10 && cnt === thresh) {
    const m = len < tLen[9] ? len : tLen[9];
    let less = len < tLen[9];
    for (let j = 0; j < m; j++) {
      const d = buf[off + j] - buf[tOff[9] + j];
      if (d !== 0) { less = d < 0; break; }
    }
    if (!less) return;
  }
  let pos = topN < 10 ? topN : 9;
  while (pos > 0) {
    if (tCnt[pos - 1] > cnt) break;
    if (tCnt[pos - 1] === cnt) {
      const m = tLen[pos - 1] < len ? tLen[pos - 1] : len;
      let less = tLen[pos - 1] < len;
      for (let j = 0; j < m; j++) {
        const d = buf[tOff[pos - 1] + j] - buf[off + j];
        if (d !== 0) { less = d < 0; break; }
      }
      if (less) break;
    }
    tCnt[pos] = tCnt[pos - 1]; tOff[pos] = tOff[pos - 1]; tLen[pos] = tLen[pos - 1];
    pos--;
  }
  tCnt[pos] = cnt; tOff[pos] = off; tLen[pos] = len;
  if (topN < 10) topN++;
  if (topN === 10) thresh = tCnt[9];
}
for (let s = 0; s < size; s++) {
  const cnt = cnts[s];
  if (cnt !== 0 && (topN < 10 || cnt >= thresh)) consider(cnt, offs[s], lens[s]);
}
for (let q = 0; q < dList.length; q++) {
  const p = dList[q];
  const cnt = dCnt[p];
  if (topN < 10 || cnt >= thresh) consider(cnt, dOff[p], p < 27 ? 1 : p < 1000 ? 2 : 3);
}
let out = '';
const NL = String.fromCharCode(10);
for (let t = 0; t < topN; t++) {
  out += raw.toString('latin1', tOff[t], tOff[t] + tLen[t]) + ' ' + tCnt[t] + NL;
}
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
try {
  writeFileSync(outDir + '/' + outName, out);
} catch (e) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outDir + '/' + outName, out);
}
