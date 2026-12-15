// Offline IPA word readings. Use a minimum-cost path through the full phrase,
// including the cost of joining adjacent parts of speech. Per-character lookups
// alone misread compounds such as 今日, 明日 and 大人, and particles は and へ.
let dictionary;
async function unpack() {
  const { default: data, size } = await import('./vendor/ipadic.mjs');
  let bytes;
  if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(data);
  else {
    const raw = atob(data);
    bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  }
  const stream = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  // 65537 offsets into packed rows, then signed connection costs. Words are
  // sorted by first UTF-16 unit, which is implicit. The CSVs use equal left
  // and right context IDs. The target Node and Electron platforms are LE.
  const starts = new Uint32Array(buffer, 0, 65537);
  const links = new Int16Array(buffer, starts.byteLength, size * size);
  const rows = new Uint16Array(buffer, starts.byteLength + links.byteLength);
  if (starts[65536] !== rows.length) throw new Error('IPADIC index mismatch');
  return { starts, links, rows, size, individual:new Map() };
}

const katakana = c => /[ぁ-ゖ]/u.test(c) ? String.fromCharCode(c.charCodeAt(0) + 96) : c;
const kana = /[ぁ-ゖァ-ヺー]/u;
function segment(text, { starts, links, rows, size }) {
  const lattice = Array.from({ length: text.length + 1 }, () => new Map());
  lattice[0].set(0, { end: 0, cost: 0, id: 0 });
  for (let i = 0; i < text.length; i++) {
    const initial = text.charCodeAt(i);
    function insert(end, id, penalty, reading) {
      let cost = Infinity, prev;
      for (const node of lattice[i].values()) {
        const sum = node.cost + links[node.id * size + id] + penalty;
        if (sum < cost) { cost = sum; prev = node; }
      }
      if (cost < (lattice[end].get(id)?.cost ?? Infinity)) {
        lattice[end].set(id, { end, id, cost, reading, prev });
      }
    }
    let found = false;
    for (let p = starts[initial], stop = starts[initial + 1]; p < stop;) {
      const packed = rows[p++], suffix = packed & 255, count = packed >> 8;
      const id = rows[p++], penalty = rows[p++] << 16 >> 16;
      const key = p, end = i + 1 + suffix;
      p += suffix + count;
      if (end > text.length) continue;
      let j = 0;
      while (j < suffix && rows[key + j] === text.charCodeAt(i + 1 + j)) j++;
      if (j === suffix) {
        found = true;
        insert(end, id, penalty, String.fromCharCode(...rows.subarray(p - count, p)));
      }
    }
    if (!found) insert(i + 1, 1285, 11426, kana.test(text[i]) ? katakana(text[i]) : '');
  }
  let last, best = Infinity;
  for (const node of lattice.at(-1).values()) {
    const cost = node.cost + links[node.id * size];
    if (cost < best) { best = cost; last = node; }
  }
  const result = [];
  for (let node = last; node?.prev; node = node.prev) {
    result.push({ start: node.prev.end, surface: text.slice(node.prev.end, node.end), reading: node.reading });
  }
  return result.reverse();
}

const small = /[ァィゥェォャュョヮ]/u;
function morae(text) {
  const out = [];
  for (let index = 0; index < text.length; index++) {
    const c = katakana(text[index]);
    if (small.test(c) && out.length && !/[ッンー]/u.test(out.at(-1).sound)) {
      out.at(-1).sound += c;
    } else out.push({ index, sound: c });
  }
  return out;
}

// A provider may give separate timestamps for each kanji in a compound.
// Prefer a plausible reading boundary (地|球 = チ|キュー, 世界 = セ|カイ)
// when the number of written characters differs from the number of morae.
function singleReadings(c, { individual, starts, rows }) {
  if (!individual.has(c)) {
    const initial = c.charCodeAt(0), result = new Set();
    for (let p = starts[initial]; p < starts[initial+1];) {
      const suffix = rows[p] & 255, length = rows[p] >> 8;
      p += 3 + suffix;
      if (!suffix) result.add(String.fromCharCode(...rows.subarray(p, p+length)));
      p += length;
    }
    individual.set(c, result);
  }
  return individual.get(c);
}

function splitKanji(chars, sounds, dictionary) {
  const count = chars.length, width = sounds.length;
  if (count < 2 || count >= width || count > 15 || !chars.every(c => /[一-鿿]/u.test(c))) return null;
  let states = new Map([[0, {cost:0, bounds:[0]}]]);
  for (let i = 0; i < count; i++) {
    const next = new Map(), readings = singleReadings(chars[i], dictionary);
    for (const [start, prev] of states) {
      for (let end = start+1; end <= width - (count-i-1); end++) {
        if (i === count-1 && end !== width) continue;
        const segment = sounds.slice(start, end).join('');
        const penalty = /^[ーッン]/u.test(segment) ? 8 : readings.has(segment) ? 0
          : readings.has(segment.normalize('NFD').replace(/[\u3099\u309a]/gu,'').normalize('NFC')) ? .25 : 2;
        const cost = prev.cost + penalty + .3 * (end-start-width/count) ** 2;
        if (cost < (next.get(end)?.cost ?? Infinity)) next.set(end, { cost, bounds:[...prev.bounds, end] });
      }
    }
    states = next;
  }
  return states.get(width)?.bounds;
}

// Anchor written okurigana before distributing the remaining morae over kanji.
// This keeps a provider boundary between 走 and る even though 走 is two morae.
function align({ surface, reading, start }, out, dictionary) {
  const written = morae(surface), spoken = morae(reading);
  if (!spoken.length) return;
  let left = 0, cursor = 0;
  function run(to, end) {
    const bounds = splitKanji(written.slice(left,to).map(m => m.sound), spoken.slice(cursor,end).map(m => m.sound), dictionary);
    const cut = index => cursor + (bounds?.[index-left] ?? Math.round((index-left) * (end-cursor) / (to-left)));
    for (let index = left; index < to; index++) {
      const b = cut(index), e = cut(index+1);
      for (let i = b; i < e; i++) out[start + written[index].index].push(spoken[i].sound);
    }
    left = to;
    cursor = end;
  }
  for (let i = 0; i < written.length; i++) {
    if (!kana.test(written[i].sound)) continue;
    const limit = Math.min(spoken.length, spoken.length - (written.length - i - 1));
    let j = cursor + (i - left);
    while (j < limit && spoken[j].sound !== written[i].sound) j++;
    if (j >= limit || (left === i && j !== cursor)) continue;
    run(i, j);
    run(i + 1, j + 1);
  }
  run(written.length, spoken.length);
}

export async function japaneseReadings(text) {
  const out = Array.from({ length: text.length }, () => []);
  if (text.length === 1 && kana.test(text) || text.includes('はひふへほ') || !/[一-鿿々〇〆はへ]|[おこごそぞとどのほぼぽもよろょ]う/u.test(text)) {
    for (const { index, sound } of morae(text)) out[index].push(sound);
  } else {
    const dict = await (dictionary ??= unpack());
    for (const token of segment(text, dict)) align(token, out, dict);
    // A few everyday lyric readings lose to counters, surnames or literary
    // alternatives in newspaper-trained IPADIC. Keep numeric counters intact.
    for (const match of text.matchAll(/(?<![一二三四五六七八九十百千万])(?:一人|二人)(?![称前])|夜風|春風|風色|明後日|紅蓮華/gu)) {
      const phrase = {
        一人:['ヒト','リ'], 二人:['フタ','リ'], 夜風:['ヨ','カゼ'], 春風:['ハル','カゼ'],
        風色:['カゼ','イロ'], 明後日:['ア','サッ','テ'], 紅蓮華:['グ','レン','ゲ'],
      }[match[0]];
      for (let i = 0; i < phrase.length; i++) out[match.index+i] = morae(phrase[i]).map(m => m.sound);
    }
  }
  // Some inflections put the volitional う in a separate token (歌おう).
  // Preserve genuinely separate vowels after a kanji, as in 思う and 歌う.
  for (let i = 0; i < text.length; i++) {
    if (i > 0 && katakana(text[i]) === 'ウ' && /[オコゴソゾトドノホボポモヨロョ]/u.test(katakana(text[i-1])) && out[i][0] === 'ウ') out[i][0] = 'ー';
    if (text[i] === '傍' && /[にでをへ]/u.test(text[i+1] || '')) out[i] = ['ソ','バ'];
    if (i > 0 && out[i].length === 1 && out[i][0].length === 1 && small.test(out[i][0])
        && out[i-1].length && !/[ッンー]/u.test(out[i-1].at(-1))) {
      out[i-1][out[i-1].length-1] += out[i].pop();
    }
  }
  return out;
}
