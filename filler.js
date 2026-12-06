const puppeteer = require('puppeteer');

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

async function fillGreggs(email, product = 'marg') {
  const [firstName, lastName] = pick(names);
  const complaint = pick(complaints[product] || complaints.marg);
  const productFullName = product === 'marg' ? 'Margherita Pizza' : 'Sausage Breakfast Roll';

  const browser = await puppeteer.launch({
    headless: true,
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
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'
  );

  try {
    await page.goto('https://www.greggs.com/contact', {
      waitUntil: 'networkidle2',
      timeout: 45000,
    });

    await sleep(2500);

    // ── dismiss cookie banner ──────────────────────────────────
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const accept = btns.find(b =>
        b.textContent.toLowerCase().includes('accept all') ||
        b.textContent.toLowerCase().includes('accept cookies') ||
        b.id === 'onetrust-accept-btn-handler'
      );
      if (accept) accept.click();
    });
    await sleep(1000);

    await page.evaluate(() => window.scrollBy(0, 400));
    await sleep(800);

    // ── first name ─────────────────────────────────────────────
    await page.waitForSelector('input[placeholder="Enter first name"]', { timeout: 15000 });
    await page.click('input[placeholder="Enter first name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter first name"]', firstName, { delay: 60 });
    await sleep(300);

    // ── last name ──────────────────────────────────────────────
    await page.click('input[placeholder="Enter last name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter last name"]', lastName, { delay: 60 });
    await sleep(300);

    // ── email ──────────────────────────────────────────────────
    await page.waitForSelector('input[type="email"]', { timeout: 10000 });
    await page.click('input[type="email"]', { clickCount: 3 });
    await page.type('input[type="email"]', email, { delay: 50 });
    await sleep(300);

    // ── radio: No ──────────────────────────────────────────────
    await page.evaluate(() => {
      const radios = [...document.querySelectorAll('input[type="radio"]')];
      for (const r of radios) {
        const lbl = document.querySelector(`label[for="${r.id}"]`);
        if (lbl && lbl.textContent.trim() === 'No') { r.click(); return; }
      }
      const labels = [...document.querySelectorAll('label')];
      const noLbl = labels.find(l => l.textContent.trim() === 'No');
      if (noLbl) noLbl.click();
    });
    await sleep(500);

    // ── product — type, wait for list, click matching item ─────
    await page.waitForSelector('input[placeholder="Enter product name"]', { timeout: 10000 });
    await page.click('input[placeholder="Enter product name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter product name"]', product === 'marg' ? 'marg' : 'sau', { delay: 80 });
    await sleep(2500);

    // click the correct option by text match
    const productClicked = await page.evaluate((fullName) => {
      const selectors = [
        '[role="option"]',
        '[class*="suggestion"]',
        '[class*="autocomplete"] li',
        '[class*="dropdown"] li',
        'ul[role="listbox"] li',
        'ul li',
      ];
      for (const sel of selectors) {
        const items = [...document.querySelectorAll(sel)];
        // try exact match first
        const exact = items.find(i => i.textContent.trim() === fullName);
        if (exact) { exact.click(); return fullName; }
        // fallback: first visible item
        if (items.length > 0) { items[0].click(); return items[0].textContent.trim(); }
      }
      return null;
    }, productFullName);

    // if dropdown didn't work, type full name directly
    if (!productClicked) {
      await page.click('input[placeholder="Enter product name"]', { clickCount: 3 });
      await page.keyboard.press('Control+a');
      await page.type('input[placeholder="Enter product name"]', productFullName, { delay: 60 });
    }
    await sleep(600);

    // ── complaint textarea ─────────────────────────────────────
    await page.waitForSelector('textarea', { timeout: 10000 });
    await page.click('textarea', { clickCount: 3 });
    await page.type('textarea', complaint, { delay: 20 });
    await sleep(300);

    // ── privacy checkbox ───────────────────────────────────────
    await page.evaluate(() => {
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
    });
    await sleep(400);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(800);

    // ── submit — broad selector sweep ──────────────────────────
    const submitted = await page.evaluate(() => {
      const candidates = [
        'button[type="submit"]',
        'input[type="submit"]',
        'button.send-message',
        'button[class*="submit"]',
        'button[class*="send"]',
      ];
      for (const sel of candidates) {
        const el = document.querySelector(sel);
        if (el) { el.click(); return sel; }
      }
      // text match fallback
      const btns = [...document.querySelectorAll('button')];
      const send = btns.find(b =>
        b.textContent.toLowerCase().includes('send') ||
        b.textContent.toLowerCase().includes('submit')
      );
      if (send) { send.click(); return send.textContent.trim(); }
      return null;
    });

    await sleep(2500);
    const screenshot = await page.screenshot({ encoding: 'base64', fullPage: false });
    await browser.close();

    return {
      success: true,
      name: `${firstName} ${lastName}`,
      product,
      submitted: submitted || 'button not found',
      screenshot,
    };
  } catch (err) {
    const shot = await page.screenshot({ encoding: 'base64', fullPage: true }).catch(() => null);
    await browser.close();
    err.debugShot = shot;
    throw err;
  }
}

module.exports = { fillGreggs };
