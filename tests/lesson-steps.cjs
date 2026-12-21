// A lesson shows one step at a time. Browser scenarios that work with a control
// inside another step first open that step, the way a learner does: by its button.
const wrapped = new WeakSet();
const actions = ['click','fill','check','uncheck','press','focus','selectOption','tap','innerText','waitFor','screenshot','scrollIntoViewIfNeeded'];

// Runs in the page: is the element inside a step or a disclosure that is not open?
const covered = el => {
  if (el.closest('.lesson-everything:not([open])') && !el.closest('.lesson-everything > summary')) return 'everything';
  const lesson = el.closest('.bagyt-learning__lesson');
  if (!lesson) return null;
  if (el.closest('.bagyt-learning__lesson [hidden]')) return 'step';
  const more = el.closest('.lesson-course-more:not([open])');
  return more && !el.closest('.lesson-course-more > summary') ? 'more' : null;
};

module.exports = function openLessonSteps(page) {
  const proto = Object.getPrototypeOf(page.locator('html'));
  if (wrapped.has(proto)) return page;
  wrapped.add(proto);
  const plain = Object.fromEntries(actions.map(name => [name, proto[name]]));
  async function reveal(locator) {
    const one = locator.first(), owner = locator.page();
    const state = () => one.evaluate(covered, undefined, { timeout: 1500 }).catch(() => null);
    const found = await state();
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
    if (wanted === 'visible') {
      if (name === 'waitFor') await plain.waitFor.call(this, { ...args[0], state: 'attached' });
      await reveal(this);
    }
    return plain[name].apply(this, args);
  };
  return page;
};
