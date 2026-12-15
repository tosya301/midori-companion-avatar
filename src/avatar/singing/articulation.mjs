// Each unit has one sustained target (the nucleus) and short surrounding
// gestures. Keep this table independent of coordinates and artwork.
const unit = (core, before = [], after = [], weight = 1) => ({ core, before, after, weight });
const consonants = new Map([
  ['mbp', 'b p m'], ['fv', 'f'], ['tdnl', 'd t n l'], ['kg', 'g k h'],
  ['sz', 'z c s j q x'], ['sh', 'zh ch sh r'],
].flatMap(([shape, letters]) => letters.split(' ').map(key => [key, shape])));

// A capital initial marks the vowel to sustain. Chinese /ɤ/, /y/, /ɚ/
// and Japanese /ɯ/ intentionally have independent targets.
const finals = {
  a:'A', ai:'A i', an:'A n', ang:'A n', ao:'A u',
  e:'Eh', ei:'E i', en:'Eh n', eng:'Eh n', er:'Er', o:'O', ou:'O u', ong:'O n',
  i:'I', ia:'i A', ian:'i E n', iang:'i A n', iao:'i A u', ie:'i E',
  io:'i O', in:'I n', ing:'I n', iong:'i O n', iu:'i O u', iou:'i O u',
  u:'U', ua:'u A', uai:'u A i', uan:'u A n', uang:'u A n', ui:'u E i',
  uei:'u E i', un:'u Eh n', uen:'u Eh n', ueng:'u Eh n', uo:'u O',
  ü:'Yu', üan:'yu E n', üe:'yu E', ün:'Yu n', ê:'E',
};
const zeroInitial = {
  yi:'i', ya:'ia', ye:'ie', yo:'io', yao:'iao', you:'iu', yan:'ian', yin:'in', ying:'ing',
  yang:'iang', yong:'iong', yu:'ü', yuan:'üan', yue:'üe', yun:'ün',
  wu:'u', wa:'ua', wo:'uo', wai:'uai', wei:'ui', wan:'uan', wen:'un', wang:'uang', weng:'ueng',
};

export function mandarin(input) {
  if (!input) return null;
  // ü can be written v or u:, or carry a combining tone over the umlaut.
  const py = input.toLowerCase().normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/gu, '')
    .normalize('NFC').replace(/[0-5]$/u, '').replace(/v|u:/gu, 'ü');
  if (py === 'ng' || py === 'n' || py === 'hng') return unit('n');
  if (py === 'm' || py === 'hm') return unit('mbp');
  const initial = py.match(/^(?:zh|ch|sh|[bpmfdtnlgkhjqxzcsr])/u)?.[0] || '';
  let final = Object.hasOwn(zeroInitial, py) ? zeroInitial[py] : py.slice(initial.length);
  if (/^[jqx]$/u.test(initial)) final = final.replace(/^u/u, 'ü');
  if (/^[nl]$/u.test(initial) && final === 'ue') final = 'üe';
  if (/^(zh|ch|sh|r)$/u.test(initial) && final === 'i') final = 'er';
  if (!Object.hasOwn(finals, final)) return null;
  const sequence = finals[final].split(' '), center = sequence.findIndex(s => /^[A-Z]/u.test(s));
  const before = sequence.slice(0, center);
  if (initial) before.unshift(consonants.get(initial));
  return unit(sequence[center].toLowerCase(), before, sequence.slice(center + 1));
}

const sounds = new Map();
for (const [row, onset] of [
  ['アイウエオ', ''], ['ァィゥェォ', ''], ['カキクケコ','kg'], ['ガギグゲゴ','kg'],
  ['サシスセソ','sz'], ['ザジズゼゾ','sz'], ['タチツテト','tdnl'], ['ダヂヅデド','tdnl'],
  ['ナニヌネノ','tdnl'], ['ハヒフヘホ','kg'], ['バビブベボ','mbp'], ['パピプペポ','mbp'],
  ['マミムメモ','mbp'], ['ヤ ユ ヨ','i'], ['ャ ュ ョ','i'], ['ラリルレロ','tdnl'],
  ['ワヰ ヱヲ','jaU'], ['ヮ   ヲ',''], ['  ヴ  ','fv'], ['ヵ  ヶ ','kg'],
]) [...row].forEach((c,i) => {
  if (c === ' ') return;
  const shape = 'シジチヂ'.includes(c) ? 'sh' : 'ツヅ'.includes(c) ? 'sz'
    : c === 'フ' ? 'fv' : 'ヰヱヲ'.includes(c) ? '' : onset;
  sounds.set(c, { core: ['a','i','jaU','e','o'][i], shape });
});

export function japaneseMora(sound, lastVowel) {
  if (sound === 'ー') return lastVowel ? unit(lastVowel, [], [], .94) : null;
  if (sound === 'ッ') return unit('rest', [], [], .76);
  if (sound === 'ン') return unit('n', [], [], .94);
  const first = sounds.get(sound[0]), second = sounds.get(sound.at(-1));
  if (!first || !second) return null;
  const before = first.shape ? [first.shape] : [];
  if (sound.length > 1 && first.shape !== 'sh') {
    if (/[ャュョ]/u.test(sound.at(-1)) && first.shape !== 'i') before.push('i');
    else if (/^[クグウ]/u.test(sound)) before.push('jaU');
    else if (sound === 'イェ') before.push('i');
  }
  return unit(second.core, before);
}

const letterShapes = {
  a:'e i', b:'mbp i', c:'sz i', d:'tdnl i', e:'i', f:'e fv', g:'sh i',
  h:'e i sh', i:'a i', j:'sh e i', k:'kg e i', l:'e tdnl', m:'e mbp',
  n:'e n', o:'o u', p:'mbp i', q:'kg i u', r:'a er', s:'e sz', t:'tdnl i',
  u:'i u', v:'fv i', w:'tdnl a mbp tdnl i u', x:'e kg sz', y:'u a i', z:'sz i',
};
const englishOnset = {
  b:'mbp', p:'mbp', m:'mbp', f:'fv', v:'fv', s:'sz', z:'sz', c:'kg',
  l:'tdnl', n:'tdnl', t:'tdnl', d:'tdnl', th:'tdnl', j:'sh', sh:'sh', ch:'sh',
  g:'kg', h:'kg', k:'kg', q:'kg', r:'er', w:'u', y:'i', ph:'fv',
};
const englishVowels = { a:'a', e:'e', i:'i', o:'o', u:'u', y:'i', ee:'i', ea:'i', ai:'e', oo:'u', ou:'a', ow:'o', ay:'e', ie:'i' };
const common = { i:'a i', my:'mbp a i', me:'mbp i', you:'i u', we:'u i', love:'tdnl a fv', to:'tdnl u', the:'tdnl eh', fly:'fv a i', sky:'sz kg a i', bye:'mbp a i', go:'kg o u', hi:'kg a i', oh:'o', ah:'a', hey:'kg e i' };
function approximate(word) {
  const parts = word.split(' ');
  let center = parts.findIndex(s => /^[aiuoe]$|^eh$|^er$/u.test(s));
  if (center < 0) center = 0;
  return unit(parts[center], parts.slice(0, center), parts.slice(center + 1));
}

// Fallback for occasional English phrases/acronyms in mixed lyrics and chat.
// This is deliberately not used for kanji, kana or explicitly marked pinyin.
export function latin(text) {
  const key = text.toLowerCase();
  if (Object.hasOwn(common, key)) return [approximate(common[key])];
  if (/^[A-Z]{1,7}$/u.test(text) || key.length === 1) return [...key].map(c => approximate(letterShapes[c]));
  const out = [];
  let start = 0;
  const pronounced = key.length > 3 ? key.replace(/([^aeiou])e$/u, '$1') : key;
  for (const match of pronounced.matchAll(/ee|ea|ai|oo|ou|ow|ay|ie|[aeiouy]/gu)) {
    const head = pronounced.slice(start, match.index);
    const onset = englishOnset[head.slice(-2)] || englishOnset[head.at(-1)];
    out.push(unit(englishVowels[match[0]], onset ? [onset] : []));
    start = match.index + match[0].length;
  }
  if (!out.length) return [...key].map(c => approximate(letterShapes[c]));
  const last = pronounced.slice(start).at(-1);
  if (last === 'n') out.at(-1).after.push('n');
  else if (last && englishOnset[last]) out.at(-1).after.push(englishOnset[last]);
  return out;
}
