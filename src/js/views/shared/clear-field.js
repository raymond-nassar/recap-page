// A small clear button inside a search field. It shows only while the field holds text, empties
// the field through the same input event typing sends, so every page's own listener reacts as it
// would to the reader deleting the text, and puts focus back in the field. iOS 18 WebKit exposed
// the hidden button to VoiceOver anyway, as a 10-point target on the empty Search field, so
// aria-hidden moves with hidden.
export function attachClearButton({ el, input, label = 'Clear search' }) {
  const button = el('button', {
    type: 'button',
    class: 'field-clear',
    'aria-label': label,
  }, [el('span', { 'aria-hidden': 'true', text: '\u00d7' })]);
  const wrap = el('span', { class: 'field-clear-wrap' });
  input.before(wrap);
  wrap.append(input, button);

  const sync = () => {
    button.hidden = !input.value;
    if (button.hidden) button.setAttribute('aria-hidden', 'true');
    else button.removeAttribute('aria-hidden');
  };
  sync();
  input.addEventListener('input', sync);
  button.addEventListener('click', () => {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    sync();
    input.focus();
  });
  return { button, wrap, sync };
}
