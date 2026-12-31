import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('./nav.js', import.meta.url), 'utf8');

function setup({ keyboardFocusInside }) {
  const listeners = { trigger: {}, li: {} };
  const attrs = { 'aria-expanded': 'false' };
  const timers = [];
  let nextId = 1;

  const trigger = {
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    setAttribute: (k, v) => { attrs[k] = String(v); },
    addEventListener: (t, fn) => { listeners.trigger[t] = fn; },
    focus() {},
  };
  const li = {
    classList: { toggle() {}, remove() {}, add() {} },
    querySelector: (sel) => {
      if (sel === '.mm-trigger') return trigger;
      if (sel === ':focus-visible') return keyboardFocusInside() ? {} : null;
      return null;
    },
    contains: () => false,
    addEventListener: (t, fn) => { listeners.li[t] = fn; },
  };
  const header = {
    classList: { add() {}, remove() {}, toggle() {} },
    style: { setProperty() {} },
    querySelector: (sel) => (sel === '.site-nav' ? {} : null),
    querySelectorAll: (sel) => (sel === '.mm-item' ? [li] : []),
    contains: () => false,
    addEventListener() {},
  };
  const media = { matches: true, addEventListener() {} };

  runInNewContext(source, {
    window: { matchMedia: () => media, requestAnimationFrame() {}, addEventListener() {}, removeEventListener() {} },
    document: {
      querySelector: (sel) => (sel === '.site-header' ? header : null),
      addEventListener() {},
      activeElement: null,
    },
    setTimeout: (fn, ms) => { const id = nextId++; timers.push({ id, fn, ms }); return id; },
    clearTimeout: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
  });

  const mouse = { pointerType: 'mouse' };
  return {
    expanded: () => attrs['aria-expanded'],
    open: () => listeners.trigger.click(),
    enter: () => listeners.li.pointerenter(mouse),
    leave: () => listeners.li.pointerleave(mouse),
    focusOut: () => listeners.li.focusout({ relatedTarget: null }),
    runTimers: () => { while (timers.length) timers.shift().fn(); },
  };
}

test('a pointer leaving a group keeps it open while keyboard focus is inside', () => {
  const nav = setup({ keyboardFocusInside: () => true });
  nav.open();
  assert.equal(nav.expanded(), 'true');
  nav.enter();
  nav.leave();
  nav.runTimers();
  assert.equal(nav.expanded(), 'true');
});

test('keyboard focus leaving the group still closes it', () => {
  const nav = setup({ keyboardFocusInside: () => true });
  nav.open();
  nav.enter();
  nav.leave();
  nav.runTimers();
  nav.focusOut();
  assert.equal(nav.expanded(), 'false');
});

test('a pointer leaving a hover-opened group closes it when no keyboard focus is inside', () => {
  const nav = setup({ keyboardFocusInside: () => false });
  nav.enter();
  nav.runTimers();
  assert.equal(nav.expanded(), 'true');
  nav.leave();
  nav.runTimers();
  assert.equal(nav.expanded(), 'false');
});
