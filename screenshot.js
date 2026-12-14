const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 2000 });
  await page.goto('http://localhost:3001/locations/florida.html');
  // Wait a bit for images to load
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'current_florida.png', fullPage: true });
  await browser.close();
})();
