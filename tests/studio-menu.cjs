// A file command of the 3D editor: from the window menu, or by its button on a narrow screen, where there is no menu.
const places = { export: ['file', '[data-sp-export]'], new: ['file', '[data-sp-new]'], open: ['file', '[data-sp-projects]'], projectSettings: ['project', '[data-sp-rename]'] };
module.exports = async function studioMenu(where, command) {
  const page = typeof where.page === 'function' ? where.page() : where, [menu, button] = places[command];
  await page.locator('[data-sp-studio]').waitFor();
  const opener = page.locator('[data-studio-menu=' + menu + ']');
  if (!await opener.count()) return page.locator(button).click();
  await opener.click();
  await page.locator('[data-studio-command=' + command + ']').click();
};
