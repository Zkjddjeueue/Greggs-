const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

const names = [
  ['James', 'Mitchell'],
  ['Sophie', 'Clarke'],
  ['Daniel', 'Patel'],
  ['Emma', 'Robinson'],
  ['Ryan', 'Thompson'],
  ['Charlotte', 'Hughes'],
  ['Oliver', 'Bennett'],
  ['Priya', 'Sharma'],
];

const complaints = {
  marg: [
    `I am a very loyal Greggs customer and I was extremely disappointed with my recent visit. The Margherita pizza was completely soggy and cold — not even close to the standard I expect. I spend good money here regularly and this simply was not good enough. Please look into this urgently.`,
    `I've been a loyal Greggs customer for years and today was genuinely upsetting. The Margherita pizza I ordered was cold and the base was completely soggy — inedible. I really hope this gets taken seriously because I love Greggs but this visit let me down badly.`,
    `As a regular Greggs customer I feel let down. My Margherita pizza was cold with a soggy base throughout. I'm not someone who complains often but this was well below the standard I expect from Greggs.`,
  ],
  sau: [
    `I am a very loyal Greggs customer and I was extremely disappointed with my recent visit. The sausage roll I purchased was visibly undercooked and raw inside — this is a food safety concern. I expect far better from a brand I trust. Please investigate immediately.`,
    `I've been coming to Greggs for years and today let me down. The sausage roll was raw in the middle, cold throughout, and not up to the usual standard at all. I hope this feedback reaches the right people.`,
    `As a loyal Greggs customer I expect consistency. The sausage roll I received today was undercooked — raw inside — and cold. This is not acceptable and I hope it's taken seriously.`,
  ],
};

const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));

const findEl = async (page, selectors, timeout = 15000) => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const sel of selectors) {
      try {
        const el = await page.$(sel);
        if (el) {
          const visible = await page.evaluate(e => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          }, el);
          if (visible) return el;
        }
      } catch (_) {}
    }
    await sleep(400);
  }
  throw new Error(`selectors not found: ${selectors.join(', ')}`);
};

async function fillGreggs(email, product = 'marg') {
  const [firstName, lastName] = pick(names);
  const complaint = pick(complaints[product] || complaints.marg);
  const productTyped = product === 'marg' ? 'Margherita' : 'Sausage';
  const productFull = product === 'marg' ? 'Margherita Pizza' : 'Sausage Breakfast Roll';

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
      '--disable-infobars',
      '--disable-extensions',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-default-apps',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
  );

  await page.setExtraHTTPHeaders({
    'Accept-Language': 'en-GB,en;q=0.9',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'sec-ch-ua': '"Google Chrome";v="123", "Not:A-Brand";v="8", "Chromium";v="123"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
  });

  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
    Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', 'en'] });
    window.chrome = { runtime: {} };
  });

  // intercept POST requests to find the API endpoint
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

    // dismiss cookie banner
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const accept = btns.find(b =>
        b.textContent.includes('Accept all cookies') ||
        b.textContent.includes('Accept All') ||
        b.id === 'onetrust-accept-btn-handler'
      );
      if (accept) accept.click();
    });
    await sleep(2000);
    await page.keyboard.press('Escape');
    await sleep(500);

    // wait for form to fully render
    await page.waitForSelector('input[placeholder="Enter first name"]', { timeout: 20000 });
    await sleep(1000);

    // scroll form into view
    await page.evaluate(() => {
      const el = document.querySelector('input[placeholder="Enter first name"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    await sleep(1000);

    // ── first name ─────────────────────────────────────────────
    const fnEl = await findEl(page, ['input[placeholder="Enter first name"]']);
    await fnEl.click({ clickCount: 3 });
    await fnEl.type(firstName, { delay: 80 });
    await sleep(400);

    // ── last name ──────────────────────────────────────────────
    const lnEl = await findEl(page, ['input[placeholder="Enter last name"]']);
    await lnEl.click({ clickCount: 3 });
    await lnEl.type(lastName, { delay: 80 });
    await sleep(400);

    // ── email — wait for it specifically ──────────────────────
    await page.waitForFunction(() => {
      const inputs = [...document.querySelectorAll('input')];
      return inputs.some(i =>
        i.type === 'email' ||
        i.placeholder.toLowerCase().includes('email') ||
        i.name.toLowerCase().includes('email')
      );
    }, { timeout: 10000 });

    const emailEl = await findEl(page, [
      'input[type="email"]',
      'input[placeholder*="email"]',
      'input[name*="email"]',
      'input[id*="email"]',
      'input[autocomplete="email"]',
      'input[placeholder*="@"]',
    ]);
    await emailEl.click({ clickCount: 3 });
    await emailEl.type(email, { delay: 80 });
    await sleep(400);

    // ── radio: No ──────────────────────────────────────────────
    await page.evaluate(() => {
      const radios = [...document.querySelectorAll('input[type="radio"]')];
      for (const r of radios) {
        const lbl = document.querySelector(`label[for="${r.id}"]`);
        if (lbl && lbl.textContent.trim() === 'No') { r.click(); return; }
      }
      const all = [...document.querySelectorAll('label, span, div')];
      const noEl = all.find(el => el.textContent.trim() === 'No');
      if (noEl) noEl.click();
    });
    await sleep(600);

    // ── product ────────────────────────────────────────────────
    const prodEl = await findEl(page, ['input[placeholder="Enter product name"]']);
    await prodEl.click({ clickCount: 3 });
    await prodEl.type(productTyped, { delay: 120 });
    await sleep(3000);

    const optionSel = await page.evaluate((full) => {
      const sels = [
        '[role="option"]',
        'ul[role="listbox"] li',
        '[class*="suggestion"]',
        '[class*="autocomplete"] li',
        '[class*="dropdown"] li',
        'ul li',
      ];
      for (const sel of sels) {
        const items = [...document.querySelectorAll(sel)].filter(i => {
          const r = i.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        if (!items.length) continue;
        const match = items.find(i => i.textContent.toLowerCase().includes(full.toLowerCase()));
        const target = match || items[0];
        target.scrollIntoView();
        target.click();
        return target.textContent.trim();
      }
      return null;
    }, productFull);

    if (!optionSel) {
      await prodEl.press('ArrowDown');
      await sleep(300);
      await prodEl.press('Enter');
    }
    await sleep(600);

    // ── complaint textarea ─────────────────────────────────────
    const taEl = await findEl(page, ['textarea']);
    await taEl.click({ clickCount: 3 });
    await taEl.type(complaint, { delay: 25 });
    await sleep(300);

    // ── privacy checkbox ───────────────────────────────────────
    await page.evaluate(() => {
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
    });
    await sleep(400);

    // screenshot filled form
    await page.evaluate(() => {
      const ta = document.querySelector('textarea');
      if (ta) ta.scrollIntoView({ block: 'center' });
    });
    await sleep(500);
    const formShot = await page.screenshot({ encoding: 'base64', fullPage: false });

    // scroll to send button
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const send = btns.find(b => b.textContent.trim().includes('Send message'));
      if (send) send.scrollIntoView({ block: 'center' });
    });
    await sleep(600);

    // ── submit ─────────────────────────────────────────────────
    try {
      await page.click('button[type="submit"]');
    } catch (_) {
      await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button')];
        const send = btns.find(b => b.textContent.trim().includes('Send message'));
        if (send) {
          send.dispatchEvent(new PointerEvent('click', {
            bubbles: true,
            cancelable: true,
            view: window,
            isPrimary: true,
          }));
        }
      });
    }

    // wait for success or failure
    let submitted = false;
    try {
      await page.waitForFunction(
        () =>
          document.body.innerText.includes('Thank you') ||
          document.body.innerText.includes('received') ||
          document.body.innerText.includes('successfully'),
        { timeout: 12000 }
      );
      submitted = true;
    } catch (_) {
      submitted = false;
    }

    await sleep(1500);
    const afterShot = await page.screenshot({ encoding: 'base64', fullPage: false });

    // log intercepted API calls
    console.log('[TOTAL POST REQUESTS]', interceptedRequests.length);
    interceptedRequests.forEach((r, i) => {
      console.log(`[POST ${i}] URL:`, r.url);
      console.log(`[POST ${i}] BODY:`, r.postData);
    });

    await browser.close();

    return {
      success: true,
      submitted,
      name: `${firstName} ${lastName}`,
      product: productFull,
      screenshot: formShot,
      afterShot,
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
