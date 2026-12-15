import { mandarin, japaneseMora, latin } from './articulation.mjs';
import { japaneseReadings } from './japanese.mjs';

const JAPANESE = /[ぁ-ゖァ-ヺ]/u, HAN = /\p{Script=Han}/u;
const CJK = /[ぁ-ゖァ-ヺー々〇〆\p{Script=Han}]/u;
const CREDIT = /^(?:(?:作詞|作词|詞曲|词曲|詞|词|曲|作曲|編曲|编曲|唄|演唱|歌手|制作人|监制|混音|母带|录音|和声|发行|制作|出品|翻译|歌|演奏|OP|SP|Copyright|Lyricist|Lyrics|Composer|Arranger|Music|Vocal)\s*[:：/]|[【(（\[]?(?:前奏|间奏|尾奏|純音樂|纯音乐|伴奏|間奏|instrumental|intro|outro|interlude|verse|bridge|chorus|solo)(?:\s*\d+)?[】)）\]]?$)/iu;
const VOWELS = new Set(['a','i','u','e','o','jaU','eh','yu','er']);
const MAX_TEXT = 65536;
const punctuation = /[，,。.!！?？:：、…;；\n]/u;
const tone = /[āáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜê0-5]/iu;
const roman = /[a-zāáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜê]/iu;
const normalize = text => typeof text === 'string' ? text.normalize('NFKC') : '';
const atMs = t => Number.isFinite(t) && Number.isSafeInteger(Math.round(t)) && t >= 0;

// A kana phrase inside a Chinese sentence should not change how we
// pronounce adjacent Mandarin clauses, or vice versa.
const likelyChinese = /[你吗嗎说她们們这這么麼爱绿听给没谢谁请欢见还闪风飞愿儿妈爷买骑梦门声时书边]/u;
function preferredLanguage(request, text, defaultLang) {
  if (request === 'ja' || request === 'zh' || request === 'pinyin') return request;
  if (JAPANESE.test(text)) return 'ja';
  if (likelyChinese.test(text)) return 'zh';
  return defaultLang;
}

let zh;
async function chineseReadings(chars) {
  const [{ pinyin }, { default: simplify }] = await (zh ??= Promise.all([
    import('./vendor/pinyin-pro.mjs'), import('../listen/vendor/opencc-ts-characters.mjs'),
  ]));
  const text = chars.map(c => simplify[c] || c).join('');
  const syllables = pinyin(text, { type:'array', toneType:'none' });
  // Some high-frequency adverbs and verb complements in spoken phrases
  // are missing from the compact pinyin-pro dictionary.
  const plain = [...text];
  for (let i = 0; i < plain.length; i++) {
    if (plain[i] === '地' && ((i > 1 && plain[i-1] === plain[i-2])
        || /(?:悄悄|认真|温柔|安静|开心|不停|忽然|紧紧|自由|用力|快乐|勇敢)$/u.test(plain.slice(Math.max(0, i-2), i).join('')))) syllables[i] = 'de';
    if (plain[i] === '还' && /[给钱债书清款原愿我你他她]/u.test(plain[i+1] || '')) syllables[i] = 'huan';
    if (plain[i] === '得' && /[我你他她们也都可就总还]/u.test(plain[i-1] || '')
        && /[去要走来学说先做想赶]/u.test(plain[i+1] || '')) syllables[i] = 'dei';
  }
  return syllables;
}

// Process a phrase with its neighbours intact, then assign each mora /
// syllable back to its source word. A timestamp between 音 and 乐, for
// instance, mustn't force 乐 to be read in isolation as lè.
async function articulate(words, lang, speech = false, auto = true) {
  const chars = [], owner = [], groups = words.map(() => []);
  for (let w = 0; w < words.length; w++) {
    for (const c of normalize(words[w].text)) { chars.push(c); owner.push(w); }
  }
  let previous = '';
  function add(index, unit, text) {
    if (!unit) return;
    const group = groups[owner[index]];
    const weight = unit.weight * (speech && unit.core && unit.core !== 'rest'
      ? .90 + .085 * (unit.before.length + unit.after.length) : 1);
    group.push({ ...unit, weight, text });
    if (VOWELS.has(unit.core)) previous = unit.core;
    else previous = '';
  }
  function sustain(index) {
    if (previous) add(index, japaneseMora('ー', previous), chars[index]);
  }
  const japanese = lang === 'ja';
  // A switch of script need not contain punctuation. Keep normal kanji and
  // okurigana together, but route clear Mandarin runs in a mixed line to
  // the Mandarin reader, preserving each character's original lyric owner.
  const forcedMandarin = new Uint8Array(chars.length);
  const japaneseWords = japanese && auto ? words.map(w => JAPANESE.test(w.text) && !likelyChinese.test(w.text)) : [];
  if (japanese && auto) for (let i=0; i<chars.length;) {
    if (!HAN.test(chars[i])) { i++; continue; }
    const start=i++;
    while (i<chars.length && HAN.test(chars[i]) && japaneseWords[owner[i]] === japaneseWords[owner[start]]) i++;
    const phrase = chars.slice(start,i).join('');
    if (likelyChinese.test(phrase) || /[啊唉哦嘛啦吧呀呢您啥咱]|奶綠|早上好|晚上好|下午好|再见|再見|晚安|谢谢|謝謝/u.test(phrase))
      forcedMandarin.fill(1,start,i);
  }
  for (let i = 0; i < chars.length;) {
    const c = chars[i];
    if (CJK.test(c) && c !== 'ー') {
      const start = i;
      const isJa = (japanese && !forcedMandarin[i]) || JAPANESE.test(c);
      // Short runs keep worst-case dictionary work bounded on malformed files.
      while (i < chars.length && i - start < 512 && CJK.test(chars[i])
          && (japanese ? !forcedMandarin[i] === isJa : (JAPANESE.test(chars[i]) || chars[i] === 'ー') === isJa)) i++;
      const source = chars.slice(start, i).join('');
      if (isJa) {
        // Keep offsets in source code points, including any rare astral kanji.
        const reading = await japaneseReadings(source.replace(/[\u{10000}-\u{10FFFF}]/gu, '□'));
        // An isolated Mandarin clause can default to Japanese when the next
        // one has kana. Only retry fully unread Han runs in auto dialogue.
        if (speech && auto && HAN.test(source) && !JAPANESE.test(source)
            && reading.every(moras => !moras.length)) {
          const syllables = await chineseReadings(chars.slice(start, i));
          for (let j = start; j < i; j++) add(j, mandarin(syllables[j-start]), chars[j]);
          continue;
        }
        for (let j = start; j < i; j++) {
          const moras = reading[j-start];
          if (!moras.length && /[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/u.test(chars[j])) {
            if (owner[j] !== owner[j-1]) sustain(j);
            continue;
          }
          for (const mora of moras) add(j, japaneseMora(mora, previous), chars[j]);
        }
      } else {
        const syllables = await chineseReadings(chars.slice(start, i));
        for (let j = start; j < i; j++) add(j, mandarin(syllables[j-start]), chars[j]);
      }
      continue;
    }
    if (roman.test(c)) {
      const start = i++;
      while (i < chars.length && owner[start] === owner[i] && roman.test(chars[i])) i++;
      if (chars[i] === ':' && /u/iu.test(chars[i-1]) && owner[start] === owner[i]) {
        i++;
        while (i < chars.length && owner[start] === owner[i] && roman.test(chars[i])) i++;
      }
      if (/[0-5]/u.test(chars[i] || '') && owner[start] === owner[i]) i++;
      const text = chars.slice(start, i).join('');
      const candidate = lang !== 'ja' && (lang === 'pinyin' || tone.test(text) || text === text.toLowerCase())
        ? mandarin(text) : null;
      if (candidate) add(start, candidate, text);
      else if (/^[a-z]+$/iu.test(text) && lang !== 'pinyin') {
        for (const u of latin(text)) add(start, u, text);
      }
      continue;
    }
    if (/\d/u.test(c)) {
      if (japanese) {
        for (const k of ['ゼロ','イチ','ニ','サン','ヨン','ゴ','ロク','ナナ','ハチ','キュウ'][+c]) {
          add(i, japaneseMora(k, previous), c);
        }
      } else add(i, mandarin(['ling','yi','er','san','si','wu','liu','qi','ba','jiu'][+c]), c);
    } else if (/^[ー〜~—]$/u.test(c)) sustain(i);
    else if (punctuation.test(c)) {
      // Pause time is represented by a gap, so a silence cannot steal the
      // face from its idle expression. A run of dots is just one pause.
      const weight = /[。.!?…\n]/u.test(c) ? 1.12 : .65;
      const group = groups[owner[i]];
      if (group.length && group.at(-1).core) add(i, { core:null, weight }, c);
    }
    i++;
  }
  for (const group of groups) if (!group.at(-1)?.core) group.pop();
  return groups;
}

function emit(out, unit, start, end) {
  const { core, before, after, text } = unit;
  if (!core || end <= start) return;
  const span = end - start;
  // Sustain the vowel on long notes instead of stretching a plosive for
  // half a second. Keep the nucleus when a source stamp is extremely short.
  const pre = [], post = [];
  let room = Math.floor(span / 22) - 1;
  if (room > 0 && before.length) { pre.push(before[0]); room--; }
  if (room > 0 && after.length) { post.push(after.at(-1)); room--; }
  if (room > 0 && before.length > 1) { pre.push(...before.slice(1, room+1)); room -= pre.length-1; }
  if (room > 0 && after.length > 1) post.unshift(...after.slice(Math.max(0,after.length-room-1),-1));
  const count = pre.length + post.length;
  const fraction = Math.min(.245, .56 / Math.max(1,count));
  const duration = s => Math.min(s === 'n' ? 108 : VOWELS.has(s) ? 114 : 72, Math.max(18, Math.round(span * fraction)));
  function push(shape, stop, primary = false) {
    const level = shape === 'rest' ? 0 : shape === 'mbp' ? 1
      : VOWELS.has(shape) ? (primary ? 1 : .90) : shape === 'n' ? .86 : .84;
    if (stop > start) out.push({ timeMs:start, endMs:stop, shape, level, text });
    start = stop;
  }
  for (const shape of pre) push(shape, start + duration(shape));
  push(core, end - post.reduce((sum, s) => sum + duration(s), 0), true);
  for (const shape of post) push(shape, start + duration(shape));
}

function schedule(out, group, begin, end, estimated = false, includeUnits = false) {
  const total = group.reduce((sum, item) => sum + item.weight, 0);
  if (!total || end <= begin) return;
  // A plain LRC usually gives the *next* line's start as this line's end.
  // Don't keep the last vowel open through an instrumental or a long outro.
  if (estimated) end = Math.min(end, begin + Math.max(1600, Math.round(850 + total * 475)));
  let used = 0, start = begin, unit = 0;
  for (const item of group) {
    used += item.weight;
    const stop = Math.round(begin + (end - begin) * (used / total));
    const first = out.length;
    emit(out, item, start, stop);
    if (includeUnits && first < out.length) {
      for (let k = first; k < out.length; k++) out[k].unit = unit;
      unit++;
    }
    start = stop;
  }
}

function lyricRows(lyrics, limit, request) {
  const rows = [];
  let length = 0, ja = 0, zh = 0;
  for (const line of lyrics.lines) {
    if (!atMs(line?.timeMs) || line.timeMs >= limit) continue;
    const words = Array.isArray(line.words) ? line.words : [];
    const text = normalize(words.length ? words.map(w => typeof w?.text === 'string' ? w.text : '').join('') : line.text);
    length += text.length;
    if (length > MAX_TEXT || rows.length >= 10000) break;
    const silent = !text.trim() || CREDIT.test(text.trim());
    if (!silent) {
      if (JAPANESE.test(text)) ja++;
      else if (HAN.test(text)) zh++;
    }
    rows.push({ timeMs:Math.round(line.timeMs), endMs:line.endMs, words, text, silent });
  }
  // Keep a single source at coincident timestamps (translation / original).
  const fallback = ja > 0 && ja*2 >= zh ? 'ja' : 'zh';
  const primary = request === 'auto' ? fallback : request;
  const score = row => row.silent ? -1 : (row.words.length ? 3 : 0)
    + Number(primary === 'ja' ? JAPANESE.test(row.text) : HAN.test(row.text) && !JAPANESE.test(row.text));
  rows.sort((a,b) => a.timeMs - b.timeMs || score(b) - score(a));
  return { fallback, rows:rows.filter((row, i) => !i || row.timeMs !== rows[i-1].timeMs) };
}

/** Compile original YRC/QRC word stamps or estimate the inside of LRC lines.
 * No clock of our own. All output times are absolute milliseconds, half-open.
 * Unknown/unsynchronized inputs return no song rather than a synthetic clock. */
export async function compileSong(lyrics, { language = 'auto', durationMs = Infinity } = {}) {
  if (!Array.isArray(lyrics?.lines) || (lyrics.status && lyrics.status !== 'synced')
      || !(durationMs === Infinity || atMs(durationMs))) return [];
  const out = [], limit = Math.floor(durationMs);
  const { fallback, rows } = lyricRows(lyrics, limit, language);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.silent) continue;
    const next = rows[i+1]?.timeMs ?? limit;
    const end = atMs(row.endMs) && row.endMs > row.timeMs ? Math.min(Math.round(row.endMs), next) : next;
    const lang = preferredLanguage(language, row.text, fallback);
    if (row.words.length) {
      const words = row.words.filter(w => atMs(w?.timeMs) && atMs(w.endMs)
        && w.endMs > w.timeMs && w.timeMs >= row.timeMs && w.timeMs < end && typeof w.text === 'string')
        .sort((a,b) => a.timeMs - b.timeMs);
      const groups = await articulate(words, lang, false, language === 'auto');
      for (let j = 0; j < words.length; j++) {
        const start = Math.round(words[j].timeMs);
        const stop = Math.min(end, Math.round(words[j].endMs), Math.round(words[j+1]?.timeMs ?? Infinity));
        schedule(out, groups[j], start, stop);
      }
    } else {
      const [group] = await articulate([row], lang, false, language === 'auto');
      schedule(out, group, row.timeMs, end, true);
    }
  }
  return out;
}

/** A whole utterance, normalized to the supplied playback duration. Punctuation
 * consumes time within the utterance; audio gating and seeking stay host-owned. */
export async function compileSpeech(text, { language = 'auto', durationMs = 1000, includeUnits = false } = {}) {
  if (!atMs(durationMs) || durationMs < 1 || typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return [];
  const lang = preferredLanguage(language, normalize(text), 'zh');
  const [group] = await articulate([{ text }], lang, true, language === 'auto');
  const out = [];
  schedule(out, group, 0, Math.floor(durationMs), false, includeUnits);
  return out;
}
