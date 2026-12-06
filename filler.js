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
    headless: true,
    ignoreHTTPSErrors: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--window-size=1280,900',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
  );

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
    await sleep(1500);
    await page.keyboard.press('Escape');
    await sleep(500);

    // wait for form
    await page.waitForSelector('input[placeholder="Enter first name"]', { timeout: 20000 });
    await page.evaluate(() => {
      const el = document.querySelector('input[placeholder="Enter first name"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    await sleep(800);

    // ── first name ─────────────────────────────────────────────
    const fnEl = await findEl(page, ['input[placeholder="Enter first name"]']);
    await fnEl.click({ clickCount: 3 });
    await fnEl.type(firstName, { delay: 80 });
    await sleep(300);

    // ── last name ──────────────────────────────────────────────
    const lnEl = await findEl(page, ['input[placeholder="Enter last name"]']);
    await lnEl.click({ clickCount: 3 });
    await lnEl.type(lastName, { delay: 80 });
    await sleep(300);

    // ── email ──────────────────────────────────────────────────
    const emailEl = await findEl(page, [
      'input[type="email"]',
      'input[name*="email"]',
      'input[placeholder*="email"]',
    ]);
    await emailEl.click({ clickCount: 3 });
    await emailEl.type(email, { delay: 80 });
    await sleep(300);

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

    // ── product — type, wait, click option ────────────────────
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

    // screenshot filled form before submit
    await page.evaluate(() => {
      const ta = document.querySelector('textarea');
      if (ta) ta.scrollIntoView({ block: 'center' });
    });
    await sleep(500);
    const formShot = await page.screenshot({ encoding: 'base64', fullPage: false });

    // scroll to bottom
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(800);

    // ── submit — focus button then press Enter ─────────────────
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const send = btns.find(b => b.textContent.trim().includes('Send message'));
      if (send) {
        send.scrollIntoView({ block: 'center' });
        send.focus();
      }
    });
    await sleep(400);
    await page.keyboard.press('Enter');
    await sleep(500);

    // also fire a mouse click via coordinates as backup
    const btnBox = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const send = btns.find(b => b.textContent.trim().includes('Send message'));
      if (!send) return null;
      const r = send.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (btnBox) {
      await page.mouse.click(btnBox.x, btnBox.y);
    }

    // wait for success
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

    await sleep(1000);
    await browser.close();

    return {
      success: true,
      submitted,
      name: `${firstName} ${lastName}`,
      product: productFull,
      screenshot: formShot,
    };
  } catch (err) {
    const shot = await page.screenshot({ encoding: 'base64', fullPage: true }).catch(() => null);
    await browser.close();
    err.debugShot = shot;
    throw err;
  }
}

module.exports = { fillGreggs };
