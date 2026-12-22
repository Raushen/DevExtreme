import { toHtml, toSteps, createStore, assistant, user } from './common.js';

export const createChat = (element) => {
  const store = createStore();
  const message = { id: 'answer', author: assistant, text: '', reasoning: '' };

  $(element).dxChat({
    user,
    dataSource: { store, paginate: false },
    reloadOnChange: false,
    messageTemplate: ({ message: { text, reasoning } }, container) => {
      if (reasoning) {
        const $steps = $('<div>').addClass('steps').hide();
        toSteps(reasoning).forEach(({ title, body }) => $steps.append($('<b>').text(title), $('<p>').text(body)));
        $('<button>')
          .addClass('toggle')
          .text(text ? 'Reasoning' : 'Thinking...')
          .on('click', () => $steps.toggle())
          .appendTo(container);
        $steps.appendTo(container);
      }
      $('<div>').html(toHtml(text)).appendTo(container);
    },
  });

  const update = (data) => {
    Object.assign(message, data);
    store.push([{ type: 'update', key: message.id, data }]);
  };

  return {
    start: () => store.push([{ type: 'insert', data: { ...message } }]),
    addReasoning: (delta) => update({ reasoning: message.reasoning + delta }),
    addText: (delta) => update({ text: message.text + delta }),
    stop: () => {},
  };
};
