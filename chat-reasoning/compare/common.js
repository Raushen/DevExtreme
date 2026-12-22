import {
  unified, remarkParse, remarkRehype, rehypeStringify,
} from '../markdown.js';

export const user = { id: 'user' };
export const assistant = { id: 'assistant', name: 'AI Assistant' };

export const toHtml = (markdown) => unified()
  .use(remarkParse).use(remarkRehype).use(rehypeStringify).processSync(markdown).toString();

export const toSteps = (reasoning) => reasoning.split(/\n\n(?=\*\*)/).map((step) => {
  const [first, ...rest] = step.split('\n\n');
  const title = /^\*\*(.+)\*\*$/.exec(first)?.[1];
  return title ? { title, body: rest.join('\n\n') } : { title: '', body: step };
});

const QUESTIONS = {
  'jugs-medium': 'What is the fewest number of steps to measure exactly 4 liters with a 3-liter jug, a 5-liter jug and a tap?',
  'balls-low': 'A bag has 3 red and 5 blue balls. I draw two. How likely are they to match?',
  'knights-high': 'A says: B and C are of the same type. B says: A is a knight or C is a knave. C says: exactly one of us is a knight. Knights always tell the truth, knaves always lie. Who is who?',
};

export const createStore = () => new DevExpress.data.ArrayStore({
  key: 'id',
  data: [{ id: 'question', author: user, text: QUESTIONS[document.querySelector('#recording').value] }],
});
