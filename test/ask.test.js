import test from 'node:test';
import assert from 'node:assert/strict';

// `src/js/ask.js` replaced `prompt()` and `confirm()` and had no test at all. Its comments name
// four separate ways it can go wrong, and every one of them is a path that only runs when
// something has already happened out of order: a question answered twice, a question answered
// while another is outstanding, a dialog that refuses to open, and a return value left behind by
// the previous question. The repository's instructions say that is where the risk is, and until
// now none of it was covered.
//
// The module keeps one `pending` at module scope, so each test imports its own copy through a
// cache-busting query rather than sharing one and inheriting the last test's half-answered state.
let freshCount = 0;
async function freshAsk() {
  freshCount += 1;
  return import(`../src/js/ask.js?case=${freshCount}`);
}

function makeElement(extra = {}) {
  const listeners = new Map();
  const classes = new Set();
  return {
    textContent: '',
    hidden: false,
    value: '',
    required: false,
    selected: 0,
    isConnected: true,
    disabled: false,
    inert: false,
    focusCalls: 0,
    attributes: {},
    classList: {
      contains: (name) => classes.has(name),
      toggle: (name, force = !classes.has(name)) => {
        if (force) classes.add(name);
        else classes.delete(name);
        return force;
      },
    },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    focus() {
      this.focusCalls += 1;
      globalThis.document.activeElement = this;
    },
    select() {
      this.selected += 1;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    fire(type, event) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
    ...extra,
  };
}

// A <dialog> closed by the Cancel button carries a return value; one closed with Escape does not
// touch `returnValue` in the browsers the module's comment is written against. Keeping those two
// distinct is the whole point of the double, because it is the difference the stale-value bug
// turns on.
function makeDialog() {
  const dlg = makeElement({
    returnValue: '',
    isOpen: false,
    showModalCalls: 0,
    showModal() {
      this.showModalCalls += 1;
      if (this.isOpen) throw new Error('dialog is already open');
      this.isOpen = true;
      globalThis.document.activeElement = this;
    },
    close(value) {
      if (value !== undefined) this.returnValue = value;
      this.isOpen = false;
      this.fire('close');
    },
    pressEscape() {
      this.isOpen = false;
      this.fire('close');
    },
  });
  return dlg;
}

function installDom({ withDialog = true, withChoice = true } = {}) {
  const parts = {
    ask: withDialog ? makeDialog() : null,
    'ask-form': makeElement(),
    'ask-title': makeElement(),
    'ask-body': makeElement(),
    'ask-field': makeElement(),
    'ask-label': makeElement(),
    'ask-input': makeElement(),
    'ask-error': makeElement(),
    'ask-ok': makeElement(),
    'ask-cancel': makeElement(),
    'ask-alternate': makeElement({ hidden: true }),
    ...(withChoice ? { 'ask-choice-field': makeElement({ hidden: true }), 'ask-choice-label': makeElement(), 'ask-choice': makeElement({ checked: false }) } : {}),
  };
  globalThis.document = { activeElement: null, getElementById: (id) => parts[id] ?? null };
  return parts;
}

function clearDom() {
  delete globalThis.document;
}

// A question that is never settled is the failure mode most of these tests are hunting: drop the
// line that clears `pending` on a failed open, or the one that clears it before settling, and a
// question's promise stays unsettled forever. Awaited directly that hangs the run rather than
// failing it, and `node --test` applies no per-test timeout of its own, so the job would be killed
// hours later having reported nothing. Every question promise is awaited through here instead.
function within(promise, label, ms = 2000) {
  let timer;
  const capped = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms waiting for ${label}`)), ms);
  });
  return Promise.race([Promise.resolve(promise).finally(() => clearTimeout(timer)), capped]);
}

async function wired(opts) {
  const parts = installDom(opts);
  const ask = await freshAsk();
  ask.wireAsk();
  return { ...ask, parts, dlg: parts.ask, input: parts['ask-input'] };
}

test('a confirmed question resolves yes and a cancelled one resolves no', async () => {
  try {
    const { askConfirm, dlg } = await wired();

    const yes = askConfirm({ title: 'Delete this list?', confirmLabel: 'Delete' });
    dlg.close('ok');
    assert.equal(await within(yes, 'yes to settle'), true);

    const no = askConfirm({ title: 'Delete this list?', confirmLabel: 'Delete' });
    dlg.close('');
    assert.equal(await within(no, 'no to settle'), false);
  } finally {
    clearDom();
  }
});

test('a cloud choice offers Keep, Load and Cancel without stacking another question', async () => {
  try {
    const { askSyncChoice, askConfirm, withdrawSyncChoice, dlg, parts } = await wired();
    const choice = askSyncChoice({
      title: 'Your progress differs between devices', body: 'Choose which progress to keep using.',
      keepLabel: "Keep this device's progress", loadLabel: "Load the other device's progress", focusKeep: true,
    });
    assert.equal(parts['ask-alternate'].hidden, false);
    assert.equal(globalThis.document.activeElement, parts['ask-alternate'], 'the safe Keep choice has focus');
    assert.equal(await askConfirm({ title: 'Another question' }), false, 'questions never stack');
    parts['ask-alternate'].fire('click');
    assert.equal(await within(choice, 'Keep to settle'), 'keep');

    const load = askSyncChoice({ title: 'Newer progress found', keepLabel: 'Keep', loadLabel: 'Load' });
    assert.equal(globalThis.document.activeElement, parts['ask-ok']);
    dlg.close('ok');
    assert.equal(await within(load, 'Load to settle'), 'load');

    const cancelled = askSyncChoice({ title: 'Newer progress found', keepLabel: 'Keep', loadLabel: 'Load' });
    withdrawSyncChoice();
    assert.equal(await within(cancelled, 'withdrawn offer to settle'), null);
    const ordinary = askConfirm({ title: 'Ordinary question' });
    assert.equal(parts['ask-alternate'].hidden, true, 'the extra answer does not leak into later questions');
    dlg.close('');
    assert.equal(await within(ordinary, 'ordinary question to settle'), false);
  } finally {
    clearDom();
  }
});

test('an unchecked cloud recovery copy disables Load and does not disable later questions', async () => {
  try {
    const { askSyncChoice, askConfirm, dlg, parts } = await wired();
    const choice = askSyncChoice({
      title: 'Newer progress found', keepLabel: 'Keep', loadLabel: 'Load', loadDisabled: true,
    });
    assert.equal(parts['ask-ok'].disabled, true);
    assert.equal(globalThis.document.activeElement, parts['ask-alternate']);
    parts['ask-alternate'].fire('click');
    assert.equal(await within(choice, 'Keep to settle'), 'keep');
    const ordinary = askConfirm({ title: 'Ordinary question' });
    assert.equal(parts['ask-ok'].disabled, false);
    dlg.close('ok');
    assert.equal(await within(ordinary, 'ordinary question to settle'), true);
  } finally {
    clearDom();
  }
});

test('the Cancel button backs out without the caller wiring anything per question', async () => {
  try {
    const { askConfirm, dlg, parts } = await wired();
    const answer = askConfirm({ title: 'Start fresh?', confirmLabel: 'Start fresh' });
    parts['ask-cancel'].fire('click');
    assert.equal(dlg.isOpen, false);
    assert.equal(await within(answer, 'answer to settle'), false);
  } finally {
    clearDom();
  }
});

test('Escape returns focus to the opener', async () => {
  try {
    const { askConfirm, dlg } = await wired();
    const opener = makeElement();
    globalThis.document.activeElement = opener;

    const answer = askConfirm({ title: 'Start fresh?', confirmLabel: 'Start fresh' });
    assert.equal(globalThis.document.activeElement, dlg, 'the double did not move focus when the dialog opened');
    dlg.pressEscape();

    assert.equal(await within(answer, 'answer to settle'), false);
    assert.equal(opener.focusCalls, 1);
    assert.equal(globalThis.document.activeElement, opener);
  } finally {
    clearDom();
  }
});

test('Cancel returns focus to the opener', async () => {
  try {
    const { askConfirm, parts } = await wired();
    const opener = makeElement();
    globalThis.document.activeElement = opener;

    const answer = askConfirm({ title: 'Start fresh?', confirmLabel: 'Start fresh' });
    parts['ask-cancel'].fire('click');

    assert.equal(await within(answer, 'answer to settle'), false);
    assert.equal(opener.focusCalls, 1);
    assert.equal(globalThis.document.activeElement, opener);
  } finally {
    clearDom();
  }
});

// #849: Cancel takes focus, as a destructive question needs, and in Edge that scrolled a long
// confirmation past its own title at 200% text on a phone. This double's showModal does the same:
// it focuses Cancel and scrolls the dialog down to it.
test('a confirmation opens at its title with Cancel focused, and a text question keeps its own scroll', async () => {
  try {
    const { askConfirm, askText, dlg, parts, input } = await wired();
    dlg.showModal = function showModal() {
      this.showModalCalls += 1;
      if (this.isOpen) throw new Error('dialog is already open');
      this.isOpen = true;
      globalThis.document.activeElement = parts['ask-cancel'];
      this.scrollTop = 454;
    };
    const confirm = askConfirm({
      title: 'Replace reading data with this backup?', body: 'This replaces all reading data.',
      confirmLabel: 'Restore reading data',
    });
    assert.equal(dlg.attributes['data-question'], 'confirm');
    assert.equal(dlg.scrollTop, 0, 'the question starts at its title');
    assert.equal(globalThis.document.activeElement, parts['ask-cancel'], 'Cancel keeps focus');
    dlg.close('');
    assert.equal(await within(confirm, 'the confirmation to settle'), false);

    const name = askText({ title: 'Rename list', label: 'List name', value: 'Fixture' });
    assert.equal(dlg.attributes['data-question'], 'text');
    assert.equal(dlg.scrollTop, 454, 'a text question keeps the scroll its field asked for');
    assert.equal(input.selected, 1);
    dlg.close('');
    assert.equal(await within(name, 'the text question to settle'), null);
  } finally {
    clearDom();
  }
});

// UX-31 (#830): an answer that cannot be taken back wears the danger appearance, and the shared answer
// button is set on every question, so a question asked after one cannot inherit the look.
test('only a danger question wears the danger answer, and the next question does not inherit it', async () => {
  try {
    const { askConfirm, askText, dlg, parts } = await wired();
    const ok = parts['ask-ok'];
    const erase = askConfirm({ title: 'Erase every list?', confirmLabel: 'Erase everything', danger: true });
    assert.equal(ok.classList.contains('btn-danger'), true);
    dlg.close('');
    assert.equal(await within(erase, 'the danger question to settle'), false);

    const remove = askConfirm({ title: 'Remove from library?', confirmLabel: 'Remove' });
    assert.equal(ok.classList.contains('btn-danger'), false, 'a question with an Undo looks like any other');
    dlg.close('');
    await within(remove, 'the plain question to settle');

    askConfirm({ title: 'Erase every list?', confirmLabel: 'Erase everything', danger: true });
    dlg.close('');
    const name = askText({ title: 'Rename list', label: 'List name', value: 'Fixture' });
    assert.equal(ok.classList.contains('btn-danger'), false, 'a text question after a danger one is plain');
    dlg.close('');
    await within(name, 'the text question to settle');
  } finally {
    clearDom();
  }
});

// The ten answers with no way back, by their own copy: Erase everything, the completion-history restore
// ("There is no automatic Undo"), discarding an import source, removing a salvage copy ("nothing else
// to recover it from"), and the complete restore's three: restoring a complete backup and finishing an
// interrupted one ("cannot be undone as a whole"), and keeping current data, which deletes the recovery
// copy. Cloud backup adds three (#810): restoring a backup from the account, as a complete backup file's
// restore does, deleting this device's cloud backups, which the app cannot bring back, and disconnecting
// with that deletion chosen. A question with a choice wears the danger look only on its chosen answer,
// so both of its answers are read. Every other question has an Undo, keeps a copy or changes nothing,
// so it stays plain.
test('exactly the ten irreversible answers ask with danger', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const root = new URL('../src/js/', import.meta.url);
  const files = (await readdir(root, { recursive: true })).filter((file) => file.endsWith('.js'));
  const asked = [];
  for (const file of files) {
    const source = await readFile(new URL(file.replaceAll('\\', '/'), root), 'utf8');
    for (const [, choice, call] of source.matchAll(/askConfirm(Choice)?\(\{([\s\S]*?)\n\s*\}\);/g)) {
      if (choice) {
        asked.push({ label: call.match(/\bconfirmLabel: ('[^']*')/)?.[1], danger: false });
        asked.push({ label: call.match(/\bchoiceConfirmLabel: ('[^']*')/)?.[1], danger: true });
      } else asked.push({ label: call.match(/confirmLabel: ([^\n]+),/)?.[1], danger: /\n\s*danger: true,/.test(call) });
    }
  }
  assert.ok(asked.length >= 14, `found the confirmations (${asked.length})`);
  assert.deepEqual(asked.filter((entry) => entry.danger).map((entry) => entry.label).sort(), [
    "'Delete and disconnect'", "'Delete cloud backups'", "'Discard draft'", "'Erase local reading data'", "'Finish restore'",
    "'Keep current data'", "'Remove copy'", "'Restore complete backup'", "'Restore completion history'", "'Restore this backup'",
  ]);
});

test('an opener removed before close leaves focus untouched by this code', async () => {
  try {
    const { askConfirm, dlg } = await wired();
    const usable = makeElement();
    globalThis.document.activeElement = usable;
    const first = askConfirm({ title: 'First', confirmLabel: 'Continue' });
    dlg.close('');
    await within(first, 'first to settle');
    assert.equal(usable.focusCalls, 1, 'the focus spy cannot observe a usable opener');

    const removed = makeElement();
    globalThis.document.activeElement = removed;
    const answer = askConfirm({ title: 'Second', confirmLabel: 'Continue' });
    removed.isConnected = false;
    dlg.close('');

    assert.equal(await within(answer, 'answer to settle'), false);
    assert.equal(removed.focusCalls, 0);
    assert.equal(globalThis.document.activeElement, dlg);
  } finally {
    clearDom();
  }
});

test('an opener disabled before close leaves focus untouched by this code', async () => {
  try {
    const { askConfirm, dlg } = await wired();
    const usable = makeElement();
    globalThis.document.activeElement = usable;
    const first = askConfirm({ title: 'First', confirmLabel: 'Continue' });
    dlg.close('');
    await within(first, 'first to settle');
    assert.equal(usable.focusCalls, 1, 'the focus spy cannot observe a usable opener');

    const disabled = makeElement();
    globalThis.document.activeElement = disabled;
    const answer = askConfirm({ title: 'Second', confirmLabel: 'Continue' });
    disabled.disabled = true;
    dlg.close('');

    assert.equal(await within(answer, 'answer to settle'), false);
    assert.equal(disabled.focusCalls, 0);
    assert.equal(globalThis.document.activeElement, dlg);
  } finally {
    clearDom();
  }
});

test('questions in sequence return focus to their own openers', async () => {
  try {
    const { askConfirm, dlg } = await wired();
    const firstOpener = makeElement();
    const secondOpener = makeElement();

    globalThis.document.activeElement = firstOpener;
    const first = askConfirm({ title: 'First', confirmLabel: 'Continue' });
    dlg.close('');
    await within(first, 'first to settle');

    globalThis.document.activeElement = secondOpener;
    const second = askConfirm({ title: 'Second', confirmLabel: 'Continue' });
    dlg.close('');
    await within(second, 'second to settle');

    assert.equal(firstOpener.focusCalls, 1);
    assert.equal(secondOpener.focusCalls, 1);
    assert.equal(globalThis.document.activeElement, secondOpener);
  } finally {
    clearDom();
  }
});

test('a failed open does not change where the next close sends focus', async () => {
  try {
    const { askConfirm, dlg } = await wired();
    const failedOpener = makeElement();
    dlg.isOpen = true;
    globalThis.document.activeElement = failedOpener;

    assert.equal(
      await within(askConfirm({ title: 'Cannot open', confirmLabel: 'Continue' }), 'failed open to settle'),
      false,
    );
    dlg.close('');
    assert.equal(failedOpener.focusCalls, 0, 'the failed question left its opener behind');

    const nextOpener = makeElement();
    globalThis.document.activeElement = nextOpener;
    const next = askConfirm({ title: 'Next', confirmLabel: 'Continue' });
    dlg.close('');

    assert.equal(await within(next, 'next to settle'), false);
    assert.equal(nextOpener.focusCalls, 1);
    assert.equal(globalThis.document.activeElement, nextOpener);
  } finally {
    clearDom();
  }
});

// This is the failure the `dlg.returnValue = ''` line exists to stop, and it is the one with
// teeth: the destructive question is the one people answer with Escape, so inheriting "ok" from
// the last confirmed question turns a cancelled deletion into a deletion.
test('Escape after a confirmed question does not inherit the previous yes', async () => {
  try {
    const { askConfirm, dlg } = await wired();

    const first = askConfirm({ title: 'Rename', confirmLabel: 'Save' });
    dlg.close('ok');
    assert.equal(await within(first, 'first to settle'), true);
    assert.equal(dlg.returnValue, 'ok', 'the double is not reproducing a sticky returnValue');

    const second = askConfirm({ title: 'Delete everything', confirmLabel: 'Delete' });
    dlg.pressEscape();
    assert.equal(await within(second, 'second to settle'), false, 'Escape was read as a confirmation');
  } finally {
    clearDom();
  }
});

// The close listener is added once in `wireAsk` rather than per question, so that a question
// answered by submitting as Escape arrives cannot settle its promise twice.
test('a question closed twice settles once and leaves the next one answerable', async () => {
  try {
    const { askConfirm, dlg } = await wired();

    let settled = 0;
    const answer = askConfirm({ title: 'Delete this list?', confirmLabel: 'Delete' });
    answer.then(() => { settled += 1; });

    dlg.close('ok');
    dlg.close('');
    await within(answer, 'answer to settle');
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(settled, 1);
    assert.equal(await within(answer, 'answer to settle'), true, 'the second close changed an answer already given');

    const next = askConfirm({ title: 'Another', confirmLabel: 'Yes' });
    dlg.close('ok');
    assert.equal(await within(next, 'next to settle'), true, 'the dialog was wedged by the double close');
  } finally {
    clearDom();
  }
});

// One field serves every question, so the typed value is read while the dialog closes rather than
// by the caller after it has awaited. Overwriting the field before the caller reads it must not
// change the answer already given.
test('an answer already given cannot be overwritten by the next question', async () => {
  try {
    const { askText, dlg, input } = await wired();

    const first = askText({ title: 'Rename', label: 'Name', value: 'Old' });
    input.value = 'Typed by the reader';
    dlg.close('ok');

    // The next question resets the shared field before anyone reads the first answer.
    const second = askText({ title: 'Rename again', label: 'Name', value: 'Something else' });
    assert.equal(await within(first, 'first to settle'), 'Typed by the reader');

    dlg.close('');
    assert.equal(await within(second, 'second to settle'), null);
  } finally {
    clearDom();
  }
});

// `open()` refuses to run while a question is outstanding, so if a dialog that fails to open left
// `pending` set, every later question in the session would resolve no without ever being asked.
test('a dialog that refuses to open backs out without wedging every later question', async () => {
  try {
    const { askConfirm, dlg } = await wired();
    dlg.isOpen = true;

    assert.equal(await within(askConfirm({ title: 'Delete', confirmLabel: 'Delete' }), 'the question to settle'), false);
    assert.equal(dlg.showModalCalls, 1);

    dlg.isOpen = false;
    const next = askConfirm({ title: 'Delete', confirmLabel: 'Delete' });
    dlg.close('ok');
    assert.equal(await within(next, 'next to settle'), true, 'the failed open wedged the next question');
  } finally {
    clearDom();
  }
});

test('a second question asked while one is outstanding backs out rather than replacing it', async () => {
  try {
    const { askConfirm, dlg } = await wired();

    const first = askConfirm({ title: 'First', confirmLabel: 'Yes' });
    assert.equal(await within(askConfirm({ title: 'Second', confirmLabel: 'Yes' }), 'the question to settle'), false);
    assert.equal(dlg.showModalCalls, 1, 'the second question opened the dialog over the first');

    dlg.close('ok');
    assert.equal(await within(first, 'first to settle'), true, 'the first question lost its answer to the second');
  } finally {
    clearDom();
  }
});

test('asking on a page with no dialog resolves no rather than throwing', async () => {
  try {
    const { askConfirm, askText, wireAsk } = await wired({ withDialog: false });
    assert.doesNotThrow(() => wireAsk());
    assert.equal(await within(askConfirm({ title: 'Delete', confirmLabel: 'Delete' }), 'the question to settle'), false);
    assert.equal(await within(askText({ title: 'Rename', label: 'Name' }), 'the question to settle'), null);
  } finally {
    clearDom();
  }
});

test('a name is trimmed, and whitespace stays open for a focused associated correction', async () => {
  try {
    const { askText, dlg, input, parts } = await wired();

    const trimmed = askText({ title: 'Rename', label: 'Name', value: 'Old' });
    input.value = '  Uncanny X-Men  ';
    dlg.close('ok');
    assert.equal(await within(trimmed, 'trimmed to settle'), 'Uncanny X-Men');

    const blank = askText({ title: 'Rename', label: 'Name', value: 'Old' });
    input.value = '   ';
    let prevented = false;
    parts['ask-form'].fire('submit', { preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(dlg.isOpen, true);
    assert.equal(globalThis.document.activeElement, input);
    assert.equal(input.attributes['aria-invalid'], 'true');
    assert.match(parts['ask-error'].textContent, /name/);
    input.value = 'Corrected';
    input.fire('input');
    assert.equal(input.attributes['aria-invalid'], undefined);
    assert.equal(parts['ask-error'].textContent, '');
    dlg.close('');
    assert.equal(await within(blank, 'blank to settle'), null);
  } finally {
    clearDom();
  }
});

test('backing out of a name question discards whatever was typed', async () => {
  try {
    const { askText, dlg, input } = await wired();
    const answer = askText({ title: 'Rename', label: 'Name', value: 'Old' });
    input.value = 'Typed then abandoned';
    dlg.pressEscape();
    assert.equal(await within(answer, 'answer to settle'), null);
  } finally {
    clearDom();
  }
});

// A confirmation and a name question use the same dialog, so the field has to be shown, required
// and selected for one and hidden and not required for the other. Left required while hidden, the
// form would refuse to submit with nothing on screen explaining why.
test('the field is shown and selected for a name, and hidden and optional for a confirmation', async () => {
  try {
    const { askConfirm, askText, dlg, parts, input } = await wired();

    const named = askText({ title: 'Rename', body: 'Pick a name', label: 'Name', value: 'Old' });
    assert.equal(parts['ask-field'].hidden, false);
    assert.equal(input.required, true);
    assert.equal(input.value, 'Old');
    assert.equal(input.selected, 1, 'the prefilled name was not selected for overtyping');
    assert.equal(parts['ask-label'].textContent, 'Name');
    assert.equal(parts['ask-body'].hidden, false);
    dlg.close('');
    await within(named, 'named to settle');

    const confirmed = askConfirm({ title: 'Delete this list?', confirmLabel: 'Delete' });
    assert.equal(parts['ask-field'].hidden, true);
    assert.equal(input.required, false);
    assert.equal(input.value, '');
    assert.equal(parts['ask-title'].textContent, 'Delete this list?');
    assert.equal(parts['ask-ok'].textContent, 'Delete');
    assert.equal(parts['ask-body'].hidden, true, 'an empty body left an empty paragraph on screen');
    dlg.close('');
    await within(confirmed, 'confirmed to settle');
  } finally {
    clearDom();
  }
});

// Disconnecting cloud backup can also delete this device's backups (#810, P02-T05). Only that answer has
// no way back, so the choice starts unchecked on every question, and the answer's label and danger
// appearance follow it rather than the question.
const DISCONNECT = {
  title: 'Disconnect cloud backup?', body: 'Backups already made stay in OneDrive.', confirmLabel: 'Disconnect',
  choiceLabel: 'Also delete this device\'s cloud backups', choiceConfirmLabel: 'Disconnect and delete',
};

test('a choice starts unchecked every time, and only while it is checked is the answer the danger one', async () => {
  try {
    const { askConfirm, askConfirmChoice, dlg, parts } = await wired();
    const [field, box, ok, cancel] = [parts['ask-choice-field'], parts['ask-choice'], parts['ask-ok'], parts['ask-cancel']];
    const tick = (checked) => { box.checked = checked; box.fire('change'); };

    const chosen = askConfirmChoice(DISCONNECT);
    assert.deepEqual([field.hidden, parts['ask-choice-label'].textContent, box.checked], [false, DISCONNECT.choiceLabel, false]);
    assert.deepEqual([ok.textContent, ok.classList.contains('btn-danger')], ['Disconnect', false]);
    assert.equal(globalThis.document.activeElement, cancel, 'Cancel has focus, not the choice the dialog would focus first');
    assert.equal(dlg.attributes['data-question'], 'confirm');
    tick(true);
    assert.deepEqual([ok.textContent, ok.classList.contains('btn-danger')], ['Disconnect and delete', true]);
    tick(false);
    assert.deepEqual([ok.textContent, ok.classList.contains('btn-danger')], ['Disconnect', false]);
    tick(true);
    dlg.close('ok');
    assert.deepEqual(await within(chosen, 'the chosen answer to settle'), { choice: true });

    const again = askConfirmChoice(DISCONNECT);
    assert.equal(box.checked, false, 'the last answer\'s choice is not carried into this one');
    assert.deepEqual([ok.textContent, ok.classList.contains('btn-danger')], ['Disconnect', false]);
    dlg.close('ok');
    assert.deepEqual(await within(again, 'the plain answer to settle'), { choice: false });

    for (const backOut of [() => { tick(true); dlg.pressEscape(); }, () => { tick(true); cancel.fire('click'); }]) {
      const answer = askConfirmChoice(DISCONNECT);
      backOut();
      assert.equal(await within(answer, 'backing out to settle'), null, 'a checked choice is nothing without the answer');
    }

    const plain = askConfirm({ title: 'Delete this list?', confirmLabel: 'Delete' });
    assert.deepEqual([field.hidden, parts['ask-choice-label'].textContent, box.checked], [true, '', false]);
    tick(true);
    assert.deepEqual([ok.textContent, ok.classList.contains('btn-danger')], ['Delete', false], 'a question without a choice ignores the box');
    dlg.close('ok');
    assert.equal(await within(plain, 'the plain question to settle'), true);
  } finally {
    clearDom();
  }
});

test('a question that needs a choice backs out where it cannot be asked, and wedges nothing after it', async () => {
  try {
    const { askConfirm, askConfirmChoice, dlg, parts } = await wired();
    dlg.isOpen = true;
    assert.equal(await within(askConfirmChoice(DISCONNECT), 'the refused question to settle'), null);
    dlg.isOpen = false;
    const next = askConfirm({ title: 'Delete this list?', confirmLabel: 'Delete' });
    parts['ask-choice'].checked = true;
    parts['ask-choice'].fire('change');
    assert.equal(parts['ask-ok'].textContent, 'Delete', 'the failed choice question left nothing behind');
    dlg.close('ok');
    assert.equal(await within(next, 'the next question to settle'), true);
  } finally {
    clearDom();
  }
  try {
    const { askConfirm, askConfirmChoice, dlg } = await wired({ withChoice: false });
    assert.equal(await within(askConfirmChoice(DISCONNECT), 'the question to settle'), null);
    assert.equal(dlg.showModalCalls, 0, 'nothing was asked without the choice it needed');
    const next = askConfirm({ title: 'Delete this list?', confirmLabel: 'Delete' });
    dlg.close('ok');
    assert.equal(await within(next, 'the next question to settle'), true);
  } finally {
    clearDom();
  }
});

test('withdrawing a stale confirmation does not close a later question', async () => {
  try {
    const { askConfirm, dlg } = await wired();
    const controller = new AbortController();
    const first = askConfirm({ title: 'Review update', signal: controller.signal });
    controller.abort();
    assert.equal(await within(first, 'withdrawn update'), false);
    const second = askConfirm({ title: 'Another question' });
    controller.abort();
    assert.equal(dlg.isOpen, true);
    dlg.close('ok');
    assert.equal(await within(second, 'later question'), true);
    const alreadyAborted = new AbortController();
    alreadyAborted.abort();
    assert.equal(await askConfirm({ title: 'Stale update', signal: alreadyAborted.signal }), false);
    assert.equal(dlg.isOpen, false);
  } finally {
    clearDom();
  }
});
