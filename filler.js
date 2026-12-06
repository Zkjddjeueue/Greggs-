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
  const productTyped = product === 'marg' ? 'marg' : 'sau';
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

    // kill any overlay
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

    // kill anything that opened
    await page.keyboard.press('Escape');
    await sleep(500);

    // wait for first name input before touching anything
    await page.waitForSelector(
      'input[placeholder="Enter first name"]',
      { timeout: 20000 }
    );

    // scroll form into view
    await page.evaluate(() => {
      const el = document.querySelector('input[placeholder="Enter first name"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    await sleep(800);

    // ── first name ─────────────────────────────────────────────
    const fnEl = await findEl(page, [
      'input[placeholder="Enter first name"]',
      'input[name*="first"]',
      'input[id*="first"]',
      'input[autocomplete="given-name"]',
    ]);
    await fnEl.click({ clickCount: 3 });
    await fnEl.type(firstName, { delay: 80 });
    await sleep(300);

    // ── last name ──────────────────────────────────────────────
    const lnEl = await findEl(page, [
      'input[placeholder="Enter last name"]',
      'input[name*="last"]',
      'input[id*="last"]',
      'input[autocomplete="family-name"]',
    ]);
    await lnEl.click({ clickCount: 3 });
    await lnEl.type(lastName, { delay: 80 });
    await sleep(300);

    // ── email ──────────────────────────────────────────────────
    const emailEl = await findEl(page, [
      'input[type="email"]',
      'input[name*="email"]',
      'input[id*="email"]',
      'input[placeholder*="email"]',
      'input[autocomplete="email"]',
    ]);
    await emailEl.click({ clickCount: 3 });
    await emailEl.type(email, { delay: 80 });
    await sleep(300);

    // ── radio: No ──────────────────────────────────────────────
    await page.evaluate(() => {
      const radios = [...document.querySelectorAll('input[type="radio"]')];
      for (const r of radios) {
        const lbl = document.querySelector(`label[for="${r.id}"]`);
        if (lbl && lbl.textContent.trim() === 'No') {
          r.click();
          return;
        }
      }
      const all = [...document.querySelectorAll('label, span, div')];
      const noEl = all.find(el => el.textContent.trim() === 'No');
      if (noEl) noEl.click();
    });
    await sleep(600);

    // ── product autocomplete ───────────────────────────────────
    const prodEl = await findEl(page, [
      'input[placeholder="Enter product name"]',
      'input[name*="product"]',
      'input[id*="product"]',
    ]);
    await prodEl.click({ clickCount: 3 });
    await prodEl.type(productTyped, { delay: 100 });
    await sleep(2500);

    const optionClicked = await page.evaluate((full) => {
      const sels = [
        '[role="option"]',
        'ul[role="listbox"] li',
        '[class*="suggestion"]',
        '[class*="autocomplete"] li',
        '[class*="dropdown"] li',
        'ul li',
      ];
      for (const sel of sels) {
        const items = [...document.querySelectorAll(sel)];
        if (!items.length) continue;
        const match = items.find(i =>
          i.textContent.trim().toLowerCase().includes(full.toLowerCase())
        );
        if (match) { match.click(); return match.textContent.trim(); }
        items[0].click();
        return items[0].textContent.trim();
      }
      return null;
    }, productFull);

    if (!optionClicked) {
      await prodEl.click({ clickCount: 3 });
      await page.keyboard.down('Control');
      await page.keyboard.press('a');
      await page.keyboard.up('Control');
      await prodEl.type(productFull, { delay: 60 });
    }
    await sleep(500);

    // ── complaint textarea ─────────────────────────────────────
    const taEl = await findEl(page, [
      'textarea[placeholder="Enter your query"]',
      'textarea[name*="query"]',
      'textarea[id*="query"]',
      'textarea',
    ]);
    await taEl.click({ clickCount: 3 });
    await taEl.type(complaint, { delay: 25 });
    await sleep(300);

    // ── privacy checkbox ───────────────────────────────────────
    await page.evaluate(() => {
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) {
        cb.click();
      } else {
        const lbl = [...document.querySelectorAll('label')].find(l =>
          l.textContent.includes('I agree') || l.textContent.includes('Privacy')
        );
        if (lbl) lbl.click();
      }
    });
    await sleep(400);

    // screenshot the filled form BEFORE submitting
    await page.evaluate(() => {
      const ta = document.querySelector('textarea');
      if (ta) ta.scrollIntoView({ block: 'center' });
    });
    await sleep(500);
    const formShot = await page.screenshot({ encoding: 'base64', fullPage: false });

    // scroll to submit button
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(800);

    // ── submit — direct puppeteer click ───────────────────────
    const submitBtn = await page.evaluateHandle(() => {
      const btns = [...document.querySelectorAll('button, input[type="submit"]')];
      return btns.find(b =>
        b.textContent.includes('Send message') ||
        b.textContent.includes('Send') ||
        b.textContent.includes('Submit') ||
        b.type === 'submit'
      ) || null;
    });

    if (submitBtn && submitBtn.asElement()) {
      await submitBtn.asElement().scrollIntoView();
      await sleep(400);
      await submitBtn.asElement().click();
    }

    // wait for success confirmation
    let submitted = false;
    try {
      await page.waitForFunction(
        () =>
          document.body.innerText.includes('Thank you') ||
          document.body.innerText.includes('received') ||
          document.body.innerText.includes('successfully'),
        { timeout: 10000 }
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
