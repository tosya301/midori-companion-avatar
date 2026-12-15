// Capture firstVisit in <head>, before normal startup can save default preferences.
// Loading this module never opens the console, selects an avatar or starts audio.
const key = 'midori.first-run.v1';

export function allowFirstRun(firstVisit, { search, hash }, capture = false) {
  if (!firstVisit || capture || hash) return false;
  const params = [...new URLSearchParams(search)];
  return !params.length || (params.length === 1 && params[0][0] === 'design' && /^[ab]$/.test(params[0][1]));
}

export function initFirstRun({ firstVisit = document.documentElement.dataset.firstVisit === '1' } = {}) {
  const card = document.querySelector('#controlCard');
  const deck = card?.querySelector('#deck');
  const scroll = deck?.querySelector('.deck-scroll');
  const settings = deck?.querySelector('[data-sheet="options"] .shelf-shortcuts');
  if (!scroll || !settings || deck.querySelector('#firstRunGuide')) return;
  const steps = [
    ['portrait', '选择立绘', deck.querySelector('#pickerButton')
      ? '点顶部名字展开立绘列表。'
      : '点下方头像换立绘，也可以保留当前这张。', '用这张'],
    ['options', '接入 Agent', '点「连接设置」接入 Agent。想记住设置，可打开「下次自动连接」。', '下一步'],
    ['sound', '试听声音', '选好声音来源后点「试听」，再决定是否开启自动朗读回复。', '完成'],
  ];
  const guide = document.createElement('aside');
  guide.id = 'firstRunGuide';
  guide.hidden = true;
  guide.setAttribute('aria-label', '新手引导');
  guide.innerHTML = `<strong aria-live="polite"><span></span><b></b></strong>
    <div class="first-run-actions">
      <button type="button" data-first-skip aria-label="跳过这步">跳过</button>
      <button type="button" data-first-next></button>
    </div>
    <button type="button" data-first-close aria-label="结束新手引导" title="结束新手引导">×</button>
    <p></p>`;
  scroll.prepend(guide);
  const restart = document.createElement('button');
  restart.id = 'firstRunRestart';
  restart.type = 'button';
  restart.textContent = '新手引导';
  settings.after(restart);

  let index = -1;
  let choices = [];
  const next = guide.querySelector('[data-first-next]');
  function sync() {
    const page = deck.querySelector('#deckNav [aria-pressed="true"]')?.dataset.page;
    guide.hidden = index < 0 || steps[index][0] !== page || card.inert || card.getAttribute('aria-hidden') === 'true';
    restart.hidden = !guide.hidden && page === 'options';
  }
  function show(step, navigate) {
    index = step;
    const [page, title, hint, action] = steps[step];
    guide.dataset.step = page;
    guide.querySelector('span').textContent = (index + 1) + ' / ' + steps.length;
    guide.querySelector('b').textContent = title;
    guide.querySelector('p').textContent = hint;
    next.textContent = action;
    // Only an explicit guide action switches tabs. The real picker, connection
    // dialog and audition button retain their original behavior and consent UI.
    if (navigate) deck.querySelector('#deckNav [data-page="' + page + '"]')?.click();
    sync();
  }
  function finish(state) {
    while (choices.length < steps.length) choices.push('skipped');
    try { localStorage.setItem(key, JSON.stringify({state, steps: choices})); } catch {}
    index = -1;
    sync();
  }
  function advance(choice) {
    choices.push(choice);
    if (index + 1 < steps.length) return show(index + 1, true);
    finish(choices.every(value => value === 'skipped') ? 'skipped' : 'done');
  }

  restart.addEventListener('click', () => { choices = []; show(0, true); });
  guide.querySelector('[data-first-close]').addEventListener('click', () => finish('skipped'));
  guide.querySelector('[data-first-skip]').addEventListener('click', () => advance('skipped'));
  next.addEventListener('click', () => advance('done'));
  deck.addEventListener('click', event => {
    if (event.target.closest('#deckNav [data-page]')) sync();
  });
  new MutationObserver(sync).observe(card, {attributes:true, attributeFilter:['aria-hidden', 'inert']});

  if (window.top !== window || !allowFirstRun(firstVisit, location, document.documentElement.hasAttribute('data-bg'))) return;
  try { if (localStorage.getItem(key) !== null) return; } catch { return; }
  show(0, false);
}
