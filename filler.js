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
// Helper for random wait times to look human
const randomSleep = (min, max) => new Promise(r => setTimeout(r, Math.floor(Math.random() * (max - min + 1) + min)));
const sleep = ms => new Promise(r => setTimeout(r, ms));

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

    // Initial wait
    await sleep(2000);
    
    // Accept Cookies
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const acceptBtn = buttons.find(b => 
        b.textContent.includes('Accept all cookies') || 
        b.textContent.includes('Accept All')
      );
      if (acceptBtn) acceptBtn.click();
    });
    await randomSleep(1000, 2000);

    await page.evaluate(() => window.scrollBy(0, 400));
    await sleep(1000);

    // First name (slower typing)
    const fnEl = await findInput(page, ['input[placeholder="Enter first name"]', 'input[name*="first"]']);
    await fnEl.click({ clickCount: 3 });
    await fnEl.type(firstName, { delay: 150 });
    await randomSleep(800, 1500);

    // Last name
    const lnEl = await findInput(page, ['input[placeholder="Enter last name"]', 'input[name*="last"]']);
    await lnEl.click({ clickCount: 3 });
    await lnEl.type(lastName, { delay: 120 });
    await randomSleep(800, 1500);

    // Email
    const emailEl = await findInput(page, ['input[type="email"]', 'input[name*="email"]']);
    await emailEl.click({ clickCount: 3 });
    await emailEl.type(email, { delay: 100 });
    await randomSleep(1000, 2000);

    // Radio No
    await page.evaluate(() => {
      const labels = [...document.querySelectorAll('label, span, div')];
      const noLabel = labels.find(l => l.textContent.trim() === 'No');
      if (noLabel) noLabel.click();
    });
    await sleep(1000);

    // Product Dropdown
    const prodEl = await findInput(page, ['input[placeholder="Enter product name"]', 'input[name*="product"]']);
    await prodEl.click({ clickCount: 3 });
    await prodEl.type(product, { delay: 200 });
    
    // Wait a long time for the dropdown to search and load
    await sleep(3000); 

    await page.evaluate(() => {
      const selectors = ['[role="option"]', 'ul[role="listbox"] li', 'ul li'];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) { el.click(); return; }
      }
    });
    await randomSleep(1000, 2000);

    // Textarea (Type out the complaint slowly)
    const taEl = await findInput(page, ['textarea[placeholder="Enter your query"]', 'textarea']);
    await taEl.click({ clickCount: 3 });
    await taEl.type(complaint, { delay: 50 }); // 50ms per character
    await randomSleep(1500, 2500);

    // Privacy Checkbox
    await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll('label'));
      const privacyLabel = labels.find(l => l.textContent.includes('I agree to the'));
      if (privacyLabel) {
        privacyLabel.click();
      } else {
        const cb = document.querySelector('input[type="checkbox"]');
        if (cb) cb.click();
      }
    });
    
    // Wait for button to become active
    await sleep(2000); 

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    
    // ── THE BIG WAIT ─────────────────────────────────────────────
    // Wait 15 seconds before clicking submit so reCAPTCHA can generate a valid token
    console.log('Waiting 15 seconds for reCAPTCHA and validation...');
    await sleep(15000); 

    // Auto-Submit
    const submitBtn = await page.evaluateHandle(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      return buttons.find(b => 
        b.textContent.includes('Send message') || 
        b.textContent.includes('Submit') || 
        b.textContent.includes('Send')
      );
    });

    let submitted = false;
    if (submitBtn) {
      await submitBtn.click();
      submitted = true;
      console.log('Clicked submit button... waiting 10s for response');
      // Wait 10 seconds after clicking to let the server respond
      await sleep(10000); 
    } else {
      await taEl.press('Enter');
      submitted = true;
      await sleep(10000);
    }

    // Take screenshot
    const screenshot = await page.screenshot({ encoding: 'base64', fullPage: false });
    await browser.close();
    
    return { success: true, submitted, name: `${firstName} ${lastName}`, product, screenshot };
  } catch (err) {
    await browser.close();
    throw err;
  }
}

module.exports = { fillGreggs };
