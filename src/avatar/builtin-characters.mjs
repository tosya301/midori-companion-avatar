// Trusted local identities and supported controls. Runtime asset paths are
// derived from this catalog, never from imported SVG metadata or IPC paths.
const motions = ['breath', 'sway', 'head', 'gaze', 'tap', 'strength'];
const states = ['listening', 'thinking', 'speaking', 'daze', 'grin'];
export const BUILTIN_CHARACTERS = Object.freeze([
  { sourceId: 'default', name: '奶绿v4-常服（默认）', mode: 'builtin', views: ['half', 'full'],
    expressions: ['neutral', 'softSmile', 'smile', 'winkLeft', 'winkRight', 'sleepy', 'thoughtful', 'surprise'],
    states, motions, labels: {} },
  { sourceId: 'builtin-milky-white', name: '奶绿v3-白', mode: 'mesh', modelId: 'milky-white', views: ['half'],
    expressions: ['neutral', 'softSmile', 'smile', 'winkLeft', 'winkRight', 'sleepy', 'thoughtful', 'surprise'], states, motions,
    expressionMap: { neutral: 'natural', natural: 'natural', softSmile: 'softSmile', smile: 'happy', happy: 'happy', sleepy: 'sleepy', thoughtful: 'thoughtful', surprise: 'surprised', surprised: 'surprised', grin: 'smile', daze: 'daze' },
    labels: {} },
  { sourceId: 'builtin-swimsuit', name: '奶绿v2-泳装', mode: 'mesh', modelId: 'swimsuit', views: ['half'],
    expressions: ['neutral', 'softSmile', 'smile', 'winkLeft', 'winkRight', 'sleepy'], states, motions,
    expressionMap: { neutral: 'natural', natural: 'natural', softSmile: 'closedSmile', closedSmile: 'closedSmile', smile: 'happy', happy: 'happy', sleepy: 'sleepy', grin: 'smile', daze: 'daze' },
    labels: { states: { daze: '圆口' } } },
  { sourceId: 'builtin-milky-black', name: '奶绿v2-亚空间', mode: 'mesh', modelId: 'milky-black', views: ['half'],
    expressions: ['neutral', 'softSmile', 'smile', 'winkLeft', 'winkRight', 'sleepy', 'thoughtful', 'surprise'], states, motions,
    expressionMap: { neutral: 'natural', natural: 'natural', softSmile: 'softSmile', smile: 'happy', happy: 'happy', sleepy: 'sleepy', thoughtful: 'thoughtful', surprise: 'surprised', surprised: 'surprised', grin: 'smile', daze: 'daze' },
    labels: { states: { grin: '微笑' } } },
  { sourceId: 'builtin-lil', name: '奶小绿v1', mode: 'mesh', modelId: 'lil', views: ['half'],
    idleExpressions: [
      { intent: { expression: 'cat', mouthOverride: null }, durationMs: 16000 },
      { intent: { expression: 'neutral', mouthOverride: 'round' }, durationMs: 16000 },
      { intent: { expression: 'thoughtful', mouthOverride: null }, durationMs: 16000 },
      { intent: { expression: 'thoughtfulCat', mouthOverride: null }, durationMs: 16000 },
    ],
    expressions: ['neutral', 'softSmile', 'smile', 'winkLeft', 'winkRight', 'cat', 'surprise', 'thoughtful', 'thoughtfulCat'], states, motions,
    expressionMap: { neutral: 'natural', natural: 'natural', softSmile: 'softSmile', smile: 'happy', happy: 'happy', cat: 'cat', surprise: 'surprised', surprised: 'surprised', grin: 'smile', daze: 'daze', thoughtful: 'angry', thoughtfulCat: 'thoughtfulCat' },
    labels: { expressions: { cat: '猫嘴' }, states: { daze: '嘟嘴' } } },
].map(item => Object.freeze(item)));

export const getBuiltinCharacter = sourceId => BUILTIN_CHARACTERS.find(item => item.sourceId === sourceId);
export function meshEngineDirectory(modelId) {
  if (!BUILTIN_CHARACTERS.some(item => item.mode === 'mesh' && item.modelId === modelId)) throw new Error('未知的内置 Mesh 角色');
  if (modelId === 'milky-white' || modelId === 'milky-black') return 'sisters-engine';
  if (modelId === 'lil') return 'lil-engine';
  return 'engine';
}
export const isMeshCharacter = descriptor => getBuiltinCharacter(descriptor?.sourceId)?.mode === 'mesh';
export function characterCapabilities(descriptor = {}) {
  const item = getBuiltinCharacter(descriptor.sourceId || (descriptor.mode === 'static' ? '' : 'default'));
  if (item) return item;
  return { expressions: [], states: [], motions: descriptor.sway ? ['sway', 'strength'] : [], views: [], labels: {} };
}
export function supportsVisual(descriptor, category, key) {
  if (!['expressions', 'states'].includes(category)) return false;
  return characterCapabilities(descriptor)[category].includes(key);
}
export function visualLabel(descriptor, category, key, fallback) {
  return characterCapabilities(descriptor).labels?.[category]?.[key] || fallback;
}
