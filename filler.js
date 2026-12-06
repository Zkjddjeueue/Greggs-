const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

const names = [['James', 'Mitchell'], ['Sophie', 'Clarke'], ['Daniel', 'Patel']];
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fillGreggs(email, product = 'marg') {
  const [firstName, lastName] = pick(names);
  const productTyped = product === 'marg' ? 'Margherita' : 'Sausage';
  const productFull = product === 'marg' ? 'Margherita Pizza' : 'Sausage Breakfast Roll';
  const complaint = 'Test complaint for API interception.';

  const browser = await puppeteer.launch({
    headless: 'new',
    ignoreHTTPSErrors: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--window-size=1280,900',
      '--disable-blink-features=AutomationControlled',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
  );

  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
    Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', 'en'] });
    window.chrome = { runtime: {} };
  });

  // intercept all requests and log POST ones
  const interceptedRequests = [];
  await page.setRequestInterception(true);
  page.on('request', req => {
    if (req.method() === 'POST') {
      interceptedRequests.push({
        url: req.url(),
        headers: req.headers(),
        postData: req.postData(),
      });
      console.log('[INTERCEPT POST]', req.url());
      console.log('[INTERCEPT BODY]', req.postData());
    }
    req.continue();
  });

  try {
    await page.goto('https://www.greggs.com/contact', {
      waitUntil: 'networkidle2',
      timeout: 60000,
    });

    await sleep(3000);
    await page.keyboard.press('Escape');
    await sleep(500);

    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const accept = btns.find(b => b.textContent.includes('Accept all cookies'));
      if (accept) accept.click();
    });
    await sleep(1500);
    await page.keyboard.press('Escape');
    await sleep(500);

    await page.waitForSelector('input[placeholder="Enter first name"]', { timeout: 20000 });
    await page.evaluate(() => {
      const el = document.querySelector('input[placeholder="Enter first name"]');
      if (el) el.scrollIntoView({ block: 'center' });
    });
    await sleep(800);

    await page.click('input[placeholder="Enter first name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter first name"]', firstName, { delay: 80 });
    await sleep(200);

    await page.click('input[placeholder="Enter last name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter last name"]', lastName, { delay: 80 });
    await sleep(200);

    const emailEl = await page.$('input[type="email"]');
    await emailEl.click({ clickCount: 3 });
    await emailEl.type(email, { delay: 80 });
    await sleep(200);

    await page.evaluate(() => {
      const radios = [...document.querySelectorAll('input[type="radio"]')];
      for (const r of radios) {
        const lbl = document.querySelector(`label[for="${r.id}"]`);
        if (lbl && lbl.textContent.trim() === 'No') { r.click(); return; }
      }
    });
    await sleep(400);

    await page.click('input[placeholder="Enter product name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter product name"]', productTyped, { delay: 120 });
    await sleep(2500);

    await page.evaluate((full) => {
      const sels = ['[role="option"]', 'ul[role="listbox"] li', 'ul li'];
      for (const sel of sels) {
        const items = [...document.querySelectorAll(sel)].filter(i => {
          const r = i.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        if (!items.length) continue;
        const match = items.find(i => i.textContent.toLowerCase().includes(full.toLowerCase()));
        const target = match || items[0];
        target.click();
        return;
      }
    }, productFull);
    await sleep(500);

    const taEl = await page.$('textarea');
    await taEl.click({ clickCount: 3 });
    await taEl.type(complaint, { delay: 25 });
    await sleep(300);

    await page.evaluate(() => {
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
    });
    await sleep(400);

    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const send = btns.find(b => b.textContent.trim().includes('Send message'));
      if (send) send.scrollIntoView({ block: 'center' });
    });
    await sleep(600);

    try { await page.click('button[type="submit"]'); } catch (_) {}
    await sleep(5000);

    const shot = await page.screenshot({ encoding: 'base64', fullPage: false });
    await browser.close();

    // return intercepted requests so we can see the API
    return {
      success: true,
      submitted: false,
      name: `${firstName} ${lastName}`,
      product: productFull,
      screenshot: shot,
      afterShot: shot,
      intercepted: interceptedRequests,
    };
  } catch (err) {
    const shot = await page.screenshot({ encoding: 'base64', fullPage: true }).catch(() => null);
    await browser.close();
    err.debugShot = shot;
    throw err;
  }
}

module.exports = { fillGreggs };
