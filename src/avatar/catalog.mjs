import { getBuiltinCharacter } from './builtin-characters.mjs';

const portrait = (id, name, sourceId) => {
  const builtin = getBuiltinCharacter(sourceId);
  return Object.freeze({ id, name, label: name, sourceId, renderer: builtin.mode === 'mesh' ? 'mesh' : 'svg',
    expressions: Object.freeze([...builtin.expressions]), accessories: Object.freeze([...(builtin.accessories || [])]),
    description: builtin.mode === 'mesh' ? '原画纹理 · 动态表情' : 'R15.7 · 动态表情' });
};

export const AVATAR_CATALOG = Object.freeze([
  portrait('green', '奶绿', 'default'),
  portrait('white', '奶白', 'builtin-milky-white'),
  portrait('black', '奶黑', 'builtin-milky-black'),
  portrait('swim', '泳装奶绿', 'builtin-swimsuit'),
  Object.freeze({ id: 'classic', name: '初代奶绿', label: '初代奶绿', renderer: 'image', expressions: [], accessories: [],
    src: './assets/sway/milky-green-v1.1-animated.svg' }),
  portrait('lil', '奶小绿', 'builtin-lil'),
  Object.freeze({ id: 'off', name: '方向立绘', label: '方向立绘', renderer: 'direction', expressions: [], accessories: [] }),
]);

export const getAvatar = id => AVATAR_CATALOG.find(item => item.id === id) || null;
export function expressionIntent(key, base = 'neutral', now = Date.now()) {
  if (key === 'winkLeft' || key === 'winkRight') return { expression: base, action: 'wink',
    side: key === 'winkLeft' ? 'left' : 'right', actionId: `wink-${now}-${key}`, actionStarted: now, actionUntil: now + 1320 };
  if (key === 'surprise') return { expression: base, action: 'surprise', actionId: `surprise-${now}`,
    actionStarted: now, actionUntil: now + 900 };
  return { expression: key, action: null, mouthOverride: null };
}
