import { toHtml, createStore, assistant, user } from './common.js';

export const createChat = (element) => {
  const store = createStore();
  const id = 'answer';
  let text = '';
  let reasoning = '';

  $(element).dxChat({
    user,
    dataSource: { store, paginate: false },
    reloadOnChange: false,
    reasoningOptions: { showInMessageTemplate: true },
    messageTemplate: ({ message }, container) => {
      $('<div>').html(toHtml(message.text)).appendTo(container);
    },
  });

  const update = (data) => store.push([{ type: 'update', key: id, data }]);

  return {
    start: () => store.push([{ type: 'insert', data: { id, author: assistant, text, reasoning: {} } }]),
    addReasoning: (delta) => {
      reasoning += delta;
      update({ reasoning: { text: reasoning } });
    },
    addText: (delta) => {
      text += delta;
      update({ text });
    },
    stop: () => update({ reasoning: { isCompleted: true } }),
  };
};
