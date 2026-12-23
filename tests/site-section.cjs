// Opens a section of the site: by its button in the bar, or from the "More" menu when the bar has no room for it.
module.exports = async function siteSection(page, id) {
  const button = page.locator('.v1-nav [data-section=' + id + ']:visible').first();
  if (!await button.count()) await page.locator('[data-v1-more]:visible').first().click();
  await button.click();
};
