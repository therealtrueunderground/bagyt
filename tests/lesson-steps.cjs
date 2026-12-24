// A lesson shows one step at a time. Browser scenarios that work with a control
// inside another step first open that step, the way a learner does: by its button.
// The same goes for the "More" menu and for closed disclosures anywhere on the page.
const wrapped = new WeakSet();
const actions = ['click','fill','check','uncheck','press','focus','selectOption','tap','innerText','waitFor','screenshot','scrollIntoViewIfNeeded'];

// Runs in the page: is the element inside a step or a disclosure that is not open?
const covered = el => {
  if (el.closest('.lesson-everything:not([open])') && !el.closest('.lesson-everything > summary')) return 'everything';
  if (el.closest('#v1-more-dialog:not([open])')) return 'menu';
  const panel = el.closest('[role=tabpanel][hidden]'), tab = panel && document.getElementById(panel.getAttribute('aria-labelledby'));
  if (tab) {
    document.querySelectorAll('[data-test-tab]').forEach(t => t.removeAttribute('data-test-tab'));
    tab.setAttribute('data-test-tab', '');
    return 'tab';
  }
  const lesson = el.closest('.bagyt-learning__lesson');
  if (!lesson) return folded(el);
  if (el.closest('.bagyt-learning__lesson [hidden]')) return 'step';
  const more = el.closest('.lesson-course-more:not([open])');
  return more && !el.closest('.lesson-course-more > summary') ? 'more' : folded(el);

  // The outermost closed disclosure hides everything below it, so it is opened first.
  function folded(node) {
    let found = null;
    for (let d = node.closest('details'); d; d = d.parentElement?.closest('details'))
      if (!d.open && d !== node && node.closest('summary')?.parentElement !== d) found = d;
    if (!found) return null;
    document.querySelectorAll('[data-test-folded]').forEach(d => d.removeAttribute('data-test-folded'));
    found.setAttribute('data-test-folded', '');
    return 'folded';
  }
};

module.exports = function openLessonSteps(page) {
  const proto = Object.getPrototypeOf(page.locator('html'));
  if (wrapped.has(proto)) return page;
  wrapped.add(proto);
  const plain = Object.fromEntries(actions.map(name => [name, proto[name]]));
  async function reveal(locator) {
    const one = locator.first(), owner = locator.page();
    const state = () => one.evaluate(covered, undefined, { timeout: 5000 }).catch(() => null);
    let found = await state();
    if (found === 'menu') await plain.click.call(owner.locator('[data-v1-more]'));
    if (found === 'tab') { await plain.click.call(owner.locator('[data-test-tab]')); found = await state(); }
    for (let i = 0; found === 'folded' && i < 4; i++) {
      await plain.click.call(owner.locator('[data-test-folded] > summary').first(), { timeout: 20000 });
      found = await state();
    }
    if (found === 'everything') await plain.click.call(owner.locator('.lesson-everything > summary'));
    if (found === 'more') await plain.click.call(owner.locator('.lesson-course-more > summary'));
    if (found !== 'step') return;
    const steps = owner.locator('[data-learning-step]');
    for (let i = 0, n = await steps.count(); i < n; i++) {
      await plain.click.call(steps.nth(i));
      if (await state() !== 'step') return;
    }
  }
  for (const name of actions) proto[name] = async function (...args) {
    const wanted = name === 'waitFor' ? args[0]?.state ?? 'visible' : 'visible';
    try {
      if (wanted === 'visible') {
        // On a busy computer the control may come later than the page: it can only be uncovered once it is there.
        const limit = args.findLast(value => value && typeof value === 'object' && 'timeout' in value)?.timeout;
        await plain.waitFor.call(name === 'waitFor' ? this : this.first(), { ...(limit !== undefined && { timeout: limit }), state: 'attached' });
        await reveal(this);
      }
      return await plain[name].apply(this, args);
    } catch (error) {
      // What the page looked like is usually the whole explanation.
      const shot = process.env.BAGYT_EVIDENCE && require('node:path').join(process.env.BAGYT_EVIDENCE, 'failure.png');
      if (shot && name !== 'screenshot') await this.page().screenshot({ path: shot, timeout: 4000 }).catch(() => {});
      throw error;
    }
  };
  return page;
};
