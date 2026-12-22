import {
  unified, remarkParse, remarkRehype, rehypeStringify,
} from './markdown.js';

const { data, ui } = DevExpress;
const user = { id: 'user' };
const assistant = { id: 'assistant', name: 'AI Assistant' };
const QUESTIONS = [
  {
    text: 'Два кувшина',
    recording: 'jugs-medium',
    prompt: 'What is the fewest number of steps to measure exactly 4 liters with a 3-liter jug, a 5-liter jug and a tap?',
  },
  {
    text: 'Шары в мешке',
    recording: 'balls-low',
    prompt: 'A bag has 3 red and 5 blue balls. I draw two. How likely are they to match?',
  },
  {
    text: 'Без рассуждений',
    recording: 'knights-high',
    prompt: 'A says: B and C are of the same type. B says: A is a knight or C is a knave. C says: exactly one of us is a knight. Knights always tell the truth, knaves always lie. Who is who?',
  },
];
const HISTORY = [
  { id: 1, author: user, text: 'Is 91 a prime number?' },
  {
    id: 2,
    author: assistant,
    text: 'No. 91 = 7 × 13.',
    reasoning: { text: '**Checking small divisors**\n\n91 is not divisible by 2, 3 or 5. Dividing by 7 gives exactly 13.', duration: 2 },
  },
];

document.querySelector('#code').textContent = `store.push([{ type: 'insert', data: {
  id, author: assistant, text: '', reasoning: {},
} }]);

for await (const event of stream) {
  if (event.type === 'response.reasoning_summary_text.delta') {
    reasoning += event.delta;
    store.push([{ type: 'update', key: id,
      data: { reasoning: { text: reasoning } } }]);
  }
  if (event.type === 'response.output_text.delta') {
    text += event.delta;
    store.push([{ type: 'update', key: id,
      data: { text } }]);
  }
}`;

const toHtml = (markdown) => unified()
  .use(remarkParse).use(remarkRehype).use(rehypeStringify).processSync(markdown).toString();
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const stopButton = document.querySelector('#stop');
const speed = Number(new URLSearchParams(location.search).get('speed') || 1);
const store = new data.ArrayStore({ key: 'id', data: HISTORY });
let nextId = 3;
let currentRun = 0;
let answer = null;

const insert = (message) => {
  const id = nextId;
  nextId += 1;
  store.push([{ type: 'insert', data: { id, ...message } }]);
  return id;
};
const update = (key, changes) => store.push([{ type: 'update', key, data: changes }]);
const getChat = () => $('#chat').dxChat('instance');

const finish = () => {
  if (!answer) return;
  const isEmpty = !answer.text && !answer.reasoning;
  update(answer.id, { reasoning: { isCompleted: true }, ...(isEmpty && { text: 'Ответ остановлен.' }) });
  answer = null;
  currentRun += 1;
  stopButton.disabled = true;
  getChat().option('suggestions.disabled', false);
};

const ask = async ({ prompt, recording }) => {
  finish();
  const run = currentRun;
  insert({ author: user, text: prompt });
  answer = { id: insert({ author: assistant, text: '', reasoning: {} }), text: '', reasoning: '' };
  stopButton.disabled = false;
  getChat().option('suggestions.disabled', true);

  const events = await (await fetch(`data/${recording}.json`)).json();
  const startTime = performance.now();

  for (const { t, type, delta } of events) {
    const delay = startTime + t / speed - performance.now();
    if (delay > 0) await wait(delay);
    if (run !== currentRun) return;
    if (type === 'response.reasoning_summary_part.added' && answer.reasoning) answer.reasoning += '\n\n';
    if (type === 'response.reasoning_summary_text.delta') {
      answer.reasoning += delta;
      update(answer.id, { reasoning: { text: answer.reasoning } });
    }
    if (type === 'response.output_text.delta') {
      answer.text += delta;
      update(answer.id, { text: answer.text });
    }
  }
  finish();
};

const createChat = () => {
  $('#chat').dxChat({
    user,
    dataSource: new data.DataSource({ store, paginate: false }),
    reloadOnChange: false,
    showAvatar: false,
    showDayHeaders: false,
    suggestions: {
      items: QUESTIONS.map((question) => ({ text: question.text, onClick: () => { ask(question); } })),
    },
    reasoningOptions: { showInMessageTemplate: true },
    messageTemplate: ({ message }, container) => {
      $(container).attr('dir', 'auto').html(toHtml(message.text ?? ''));
    },
    onMessageEntered: ({ message }) => {
      finish();
      insert(message);
      insert({ author: assistant, text: 'Здесь показаны записанные ответы. Выберите один из готовых вопросов.' });
    },
  });
};

document.querySelector('#theme').addEventListener('change', ({ target }) => {
  ui.themes.current(target.value);
});
document.querySelector('#rtl').addEventListener('change', ({ target }) => {
  getChat().option('rtlEnabled', target.checked);
});
stopButton.addEventListener('click', finish);
createChat();
