import { characterCapabilities } from './builtin-characters.mjs';

const portrait = (id, name, sourceId, builtinView = 'half') => {
  const builtin = characterCapabilities({ sourceId, builtinView });
  return Object.freeze({ id, name, label: name, sourceId, builtinView, renderer: 'mesh',
    expressions: Object.freeze([...builtin.expressions]), accessories: Object.freeze([...(builtin.accessories || [])]),
    description: '原画纹理 · 动态表情' });
};

export const AVATAR_CATALOG = Object.freeze([
  portrait('green', '奶绿', 'default'),
  portrait('white', '奶白', 'builtin-milky-white'),
  portrait('black', '奶黑', 'builtin-milky-black'),
  portrait('swim', '泳装奶绿', 'builtin-swimsuit'),
  portrait('lil', '奶小绿', 'builtin-lil'),
  portrait('lil-maid', '奶小绿女仆装', 'builtin-lil-maid'),
  portrait('lil-casual', '奶小绿常服', 'builtin-lil-casual'),
]);

// The studio outfits share the existing white portrait slot. Keep the original renderer addressable.
const whiteStage = Object.freeze({
  ...AVATAR_CATALOG.find(item => item.id === 'white'),
  id: 'white-stage', portraitId: 'white', renderer: 'studio',
  expressions: Object.freeze(['normal', 'tsun', 'jito', 'shy', 'wink', 'surprised', 'sleep']),
});
export const getAvatar = id => id === 'white-stage' ? whiteStage : AVATAR_CATALOG.find(item => item.id === id) || null;
export function expressionIntent(key, base = 'neutral', now = Date.now()) {
  if (key === 'winkLeft' || key === 'winkRight') return { expression: base, action: 'wink',
    side: key === 'winkLeft' ? 'left' : 'right', actionId: `wink-${now}-${key}`, actionStarted: now, actionUntil: now + 1320 };
  if (key === 'surprise') return { expression: base, action: 'surprise', actionId: `surprise-${now}`,
    actionStarted: now, actionUntil: now + 900 };
  return { expression: key, action: null, mouthOverride: null };
}
