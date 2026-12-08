// A small clear button inside a search field. It shows only while the field holds text, empties
// the field through the same input event typing sends, so every page's own listener reacts as it
// would to the reader deleting the text, and puts focus back in the field.
export function attachClearButton({ el, input, label = 'Clear search' }) {
  const button = el('button', {
    type: 'button',
    class: 'field-clear',
    'aria-label': label,
    hidden: !input.value,
  }, [el('span', { 'aria-hidden': 'true', text: '\u00d7' })]);
  const wrap = el('span', { class: 'field-clear-wrap' });
  input.before(wrap);
  wrap.append(input, button);

  const sync = () => { button.hidden = !input.value; };
  input.addEventListener('input', sync);
  button.addEventListener('click', () => {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    sync();
    input.focus();
  });
  return { button, wrap, sync };
}
