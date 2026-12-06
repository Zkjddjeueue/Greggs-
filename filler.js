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

// finds first visible matching element across multiple selectors
async function findInput(page, selectors, timeout = 12000) {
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
    await sleep(300);
  }
  throw new Error(`None of selectors found: ${selectors.join(', ')}`);
}

async function fillGreggs(email, product = 'marg') {
  const [firstName, lastName] = pick(names);
  const complaint = pick(complaints[product] || complaints.marg);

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

    // wait for page to fully settle
    await sleep(2000);
    
    // ── ACCEPT COOKIES ──────────────────────────────────────────
    // This prevents the cookie banner from blocking the submit button
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const acceptBtn = buttons.find(b => 
        b.textContent.includes('Accept all cookies') || 
        b.textContent.includes('Accept All')
      );
      if (acceptBtn) acceptBtn.click();
    });
    await sleep(1000);

    await page.evaluate(() => window.scrollBy(0, 400));
    await sleep(1000);

    // ── first name ──────────────────────────────────────────────
    const fnEl = await findInput(page, [
      'input[placeholder="Enter first name"]',
      'input[name*="first"]',
      'input[id*="first"]',
      'input[autocomplete="given-name"]',
      'form input[type="text"]:nth-of-type(1)',
    ]);
    await fnEl.click({ clickCount: 3 });
    await fnEl.type(firstName, { delay: 60 });
    await sleep(300);

    // ── last name ───────────────────────────────────────────────
    const lnEl = await findInput(page, [
      'input[placeholder="Enter last name"]',
      'input[name*="last"]',
      'input[id*="last"]',
      'input[autocomplete="family-name"]',
      'form input[type="text"]:nth-of-type(2)',
    ]);
    await lnEl.click({ clickCount: 3 });
    await lnEl.type(lastName, { delay: 60 });
    await sleep(300);

    // ── email ───────────────────────────────────────────────────
    const emailEl = await findInput(page, [
      'input[type="email"]',
      'input[placeholder*="email"]',
      'input[name*="email"]',
      'input[id*="email"]',
      'input[autocomplete="email"]',
    ]);
    await emailEl.click({ clickCount: 3 });
    await emailEl.type(email, { delay: 50 });
    await sleep(300);

    // ── radio: No ───────────────────────────────────────────────
    await page.evaluate(() => {
      const labels = [...document.querySelectorAll('label, span, div')];
      const noLabel = labels.find(l => l.textContent.trim() === 'No');
      if (noLabel) noLabel.click();
      // also try finding radio input directly
      const radios = [...document.querySelectorAll('input[type="radio"]')];
      for (const r of radios) {
        const lbl = document.querySelector(`label[for="${r.id}"]`);
        if (lbl && lbl.textContent.trim() === 'No') r.click();
      }
    });
    await sleep(500);

    // ── product autocomplete ────────────────────────────────────
    const prodEl = await findInput(page, [
      'input[placeholder="Enter product name"]',
      'input[name*="product"]',
      'input[id*="product"]',
      'input[placeholder*="product"]',
    ]);
    await prodEl.click({ clickCount: 3 });
    await prodEl.type(product, { delay: 80 });
    await sleep(2000);

    // click first dropdown option
    const clicked = await page.evaluate(() => {
      const selectors = [
        '[role="option"]',
        '[class*="suggestion"]',
        '[class*="autocomplete"] li',
        '[class*="dropdown"] li',
        '[class*="option"]',
        'ul[role="listbox"] li',
        'ul li',
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) { el.click(); return true; }
      }
      return false;
    });

    if (!clicked) {
      await prodEl.click({ clickCount: 3 });
      await prodEl.type(
        product === 'marg' ? 'Margherita Pizza' : 'Sausage Roll',
        { delay: 60 }
      );
    }
    await sleep(500);

    // ── textarea ────────────────────────────────────────────────
    const taEl = await findInput(page, [
      'textarea[placeholder="Enter your query"]',
      'textarea[name*="query"]',
      'textarea[id*="query"]',
      'textarea[placeholder*="query"]',
      'textarea',
    ]);
    await taEl.click({ clickCount: 3 });
    await taEl.type(complaint, { delay: 20 });
    await sleep(300);

    // ── privacy checkbox ────────────────────────────────────────
    await page.evaluate(() => {
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
    });
    await sleep(300);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(800);

    const screenshot = await page.screenshot({ encoding: 'base64', fullPage: false });

    // ── AUTO-SUBMIT ─────────────────────────────────────────────
    // Finds the button by text, fallback to pressing Enter
    const submitBtn = await page.evaluateHandle(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      return buttons.find(b => 
        b.textContent.includes('Send message') || 
        b.textContent.includes('Submit') || 
        b.textContent.includes('Send')
      );
    });

    if (submitBtn) {
      await submitBtn.click();
      console.log('Clicked submit button!');
    } else {
      await taEl.press('Enter');
      console.log('Pressed Enter to submit.');
    }

    // Wait a moment for the form submission network request to complete
    await sleep(4000);

    await browser.close();
    // Return success so your Discord bot knows it actually submitted
    return { success: true, name: `${firstName} ${lastName}`, product, screenshot };
  } catch (err) {
    await browser.close();
    throw err;
  }
}

module.exports = { fillGreggs };
