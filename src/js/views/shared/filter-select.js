// One labelled native select for narrowing a page, used where a row of pressed buttons once was.
// A native select keeps keyboard, screen reader and phone pickers consistent without custom code,
// and the same node is kept across repaints so focus and the reader's choice are not lost.
export function createFilterSelect({ el, id, label, onChange }) {
  const select = el('select', { id, onchange: () => onChange(select.value) });
  const root = el('div', { class: 'rated-field filter-select' }, [
    el('label', { for: id, text: label }),
    select,
  ]);
  let painted = '';

  function setOptions(options, value = '') {
    const key = JSON.stringify(options);
    if (key !== painted) {
      select.replaceChildren(...options.map((option) => el('option', { value: option.value, text: option.text })));
      painted = key;
    }
    const known = options.some((option) => option.value === value);
    select.value = known ? value : (options[0]?.value ?? '');
    return select.value;
  }

  return { root, select, setOptions, value: () => select.value };
}
