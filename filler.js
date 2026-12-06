const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

const names = [
  ['James', 'Mitchell'], ['Sophie', 'Clarke'], ['Daniel', 'Patel'],
  ['Emma', 'Robinson'], ['Ryan', 'Thompson'], ['Charlotte', 'Hughes'],
  ['Oliver', 'Bennett'], ['Priya', 'Sharma'],
];

const complaints = {
  marg: [
    `I am a very loyal Greggs customer and I was extremely disappointed with my recent visit. The Margherita pizza was completely soggy and cold — not even close to the standard I expect. I spend good money here regularly and this simply was not good enough. Please look into this urgently.`,
    `I've been a loyal Greggs customer for years and today was genuinely upsetting. The Margherita pizza I ordered was cold and the base was completely soggy — inedible. I really hope this gets taken seriously because I love Greggs but this visit let me down badly.`,
  ],
  sau: [
    `I am a very loyal Greggs customer and I was extremely disappointed with my recent visit. The sausage roll I purchased was visibly undercooked and raw inside — this is a food safety concern. I expect far better from a brand I trust. Please investigate immediately.`,
    `I've been coming to Greggs for years and today let me down. The sausage roll was raw in the middle, cold throughout, and not up to the usual standard at all. I hope this feedback reaches the right people.`,
  ],
};

const pick = arr => arr[Math.floor(Math.random() * arr.length)];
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
      '--proxy-server=http://p.webshare.io:80', 
    ],
  });

  const page = await browser.newPage();
  
  await page.authenticate({
    username: 'mgxjkfqj-gb-rotate',
    password: '0wdrf9bmi91r'
  });

  await page.setViewport({ width: 1280, height: 900 });
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36');

  try {
    await page.goto('https://www.greggs.com/contact', { waitUntil: 'networkidle2', timeout: 45000 });
    await randomSleep(2000, 3000);
    
    // Accept cookies
    await page.evaluate(() => {
      const acceptBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Accept all cookies'));
      if (acceptBtn) acceptBtn.click();
    });
    await randomSleep(1000, 2000);

    // ... (Fill First Name, Last Name, Email, Radio, Product, Textarea, Checkbox as normal) ...
    const fnEl = await findInput(page, ['input[placeholder="Enter first name"]']);
    await fnEl.type(firstName, { delay: 150 });
    const lnEl = await findInput(page, ['input[placeholder="Enter last name"]']);
    await lnEl.type(lastName, { delay: 150 });
    const emailEl = await findInput(page, ['input[type="email"]']);
    await emailEl.type(email, { delay: 120 });
    
    await page.evaluate(() => {
      const noLabel = Array.from(document.querySelectorAll('label, span, div')).find(l => l.textContent.trim() === 'No');
      if (noLabel) noLabel.click();
    });
    await sleep(800);

    const prodEl = await findInput(page, ['input[placeholder="Enter product name"]']);
    await prodEl.type(product, { delay: 200 });
    await sleep(3000); 
    await page.evaluate(() => {
      const selectors = ['[role="option"]', 'ul[role="listbox"] li'];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) { el.click(); return; }
      }
    });

    const taEl = await findInput(page, ['textarea']);
    await taEl.type(complaint, { delay: 50 });
    await page.evaluate(() => {
      const privacyLabel = Array.from(document.querySelectorAll('label')).find(l => l.textContent.includes('I agree to the'));
      if (privacyLabel) privacyLabel.click();
    });
    await sleep(2000); 

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(2000); 

    // Submit
    const submitBtn = await page.evaluateHandle(() => {
      return Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Send message'));
    });
    if (submitBtn) await submitBtn.click();
    else await taEl.press('Enter');

    // Wait for the server to respond
    console.log('Waiting for server response...');
    await sleep(8000); 

    // CHECK FOR SUCCESS
    const pageText = await page.evaluate(() => document.body.innerText);
    
    // If the page contains "Oops" or "went wrong", it failed.
    const hasError = pageText.includes('Oops!') || pageText.includes('went wrong');
    // If the page contains "Thank you" or "received", it worked.
    const hasSuccess = pageText.includes('Thank you') || pageText.includes('received') || pageText.includes('reference number');
    
    let submitted = false;
    if (hasSuccess && !hasError) {
      submitted = true;
      console.log('SUCCESS: Form submitted!');
    } else {
      console.log('FAILED: Hit the Oops error again.');
    }

    const screenshot = await page.screenshot({ encoding: 'base64', fullPage: false });
    await browser.close();
    
    return { success: true, submitted, name: `${firstName} ${lastName}`, product, screenshot };
  } catch (err) {
    await browser.close();
    throw err;
  }
}

module.exports = { fillGreggs };
