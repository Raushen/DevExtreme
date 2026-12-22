import { toHtml, toSteps, createStore, assistant, user } from './common.js';

const createPanel = () => {
  let reasoning = '';
  let startTime = 0;
  let isActive = false;
  const id = `reasoning-${crypto.randomUUID()}`;
  const $steps = $('<div>').addClass('steps').attr({ id, 'aria-live': 'off' }).hide();
  const $toggle = $('<button>')
    .addClass('toggle')
    .attr({ type: 'button', 'aria-controls': id, 'aria-expanded': 'false' })
    .on('click', () => {
      const isExpanded = $toggle.attr('aria-expanded') !== 'true';
      $toggle.attr('aria-expanded', String(isExpanded));
      $steps.toggle(isExpanded);
    });
  const $element = $('<div>').append($toggle, $steps);

  return {
    element: $element.get(0),
    start: () => {
      isActive = true;
      startTime = Date.now();
      $element.addClass('active');
      $toggle.text('Thinking...').prop('disabled', true);
    },
    add: (delta) => {
      reasoning += delta;
      $toggle.prop('disabled', false);
      toSteps(reasoning).forEach(({ title, body }, index) => {
        if (!$steps.children().eq(index).length) {
          $('<div>').append($('<b>'), $('<p>')).appendTo($steps);
        }
        const $step = $steps.children().eq(index);
        $step.children('b').text(title);
        $step.children('p').text(body);
      });
    },
    stop: () => {
      if (!isActive) return;
      isActive = false;
      const seconds = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      $element.removeClass('active').toggle(!!reasoning);
      $toggle.text(`Thought for ${seconds} sec`);
    },
  };
};

export const createChat = (element) => {
  const store = createStore();
  const views = new Map();
  const panel = createPanel();
  const answer = document.createElement('div');
  let text = '';

  $(element).dxChat({
    user,
    dataSource: { store, paginate: false },
    reloadOnChange: false,
    messageTemplate: ({ message }, container) => {
      const view = views.get(message.id);
      if (view) {
        $(container).append(view.panel.element, view.answer);
      } else {
        $('<div>').html(toHtml(message.text)).appendTo(container);
      }
    },
  });

  return {
    start: () => {
      panel.start();
      views.set('answer', { panel, answer });
      store.push([{ type: 'insert', data: { id: 'answer', author: assistant, text: '' } }]);
    },
    addReasoning: (delta) => panel.add(delta),
    addText: (delta) => {
      panel.stop();
      text += delta;
      answer.innerHTML = toHtml(text);
    },
    stop: () => panel.stop(),
  };
};
