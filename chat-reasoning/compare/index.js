const KINDS = ['naive', 'careful', 'builtin'];

const modules = Object.fromEntries(await Promise.all(KINDS.map(async (kind) => [kind, await import(`./${kind}.js`)])));
const sections = Object.fromEntries(KINDS.map((kind) => [kind, document.querySelector(`[data-kind="${kind}"]`)]));
const runButton = document.querySelector('#run');
const stopButton = document.querySelector('#stop');
const speed = Number(new URLSearchParams(location.search).get('speed') || 1);
let currentRun = 0;
let chats = [];

await Promise.all(KINDS.map(async (kind) => {
  const source = (await (await fetch(`./${kind}.js`)).text()).trim();
  sections[kind].querySelector('pre').textContent = source;
  sections[kind].querySelector('summary').textContent = `Код приложения, строк: ${source.split('\n').filter(Boolean).length}`;
}));

const createElement = (kind) => {
  const previous = sections[kind].querySelector('.chat');
  if ($(previous).data('dxChat')) $(previous).dxChat('dispose');
  const element = Object.assign(document.createElement('div'), { className: 'chat' });
  previous.replaceWith(element);
  return element;
};

const finish = () => { currentRun += 1; stopButton.disabled = true; chats.forEach((chat) => chat.stop()); };

const run = async (recording) => {
  finish();
  const id = currentRun;
  chats = KINDS.map((kind) => modules[kind].createChat(createElement(kind)));
  const events = await (await fetch(`../data/${recording}.json`)).json();
  stopButton.disabled = false;
  chats.forEach((chat) => chat.start());

  const startTime = performance.now();
  let partsCount = 0;
  for (const { t, type, delta } of events) {
    const delay = startTime + t / speed - performance.now();
    if (delay > 0) await new Promise((resolve) => { setTimeout(resolve, delay); });
    if (id !== currentRun) return;
    if (type === 'response.reasoning_summary_part.added') {
      partsCount += 1;
      if (partsCount > 1) chats.forEach((chat) => chat.addReasoning('\n\n'));
    }
    if (type === 'response.reasoning_summary_text.delta') chats.forEach((chat) => chat.addReasoning(delta));
    if (type === 'response.output_text.delta') chats.forEach((chat) => chat.addText(delta));
  }
  finish();
};

runButton.addEventListener('click', () => run(document.querySelector('#recording').value));
stopButton.addEventListener('click', finish);
KINDS.forEach((kind) => modules[kind].createChat(createElement(kind)));
window.compare = { run, isRunning: () => !stopButton.disabled, getChat: (kind) => $(sections[kind].querySelector('.chat')).dxChat('instance') };
