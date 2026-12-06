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

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const page = await browser.newPage();
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'
  );

  try {
    await page.goto('https://www.greggs.com/contact', {
      waitUntil: 'networkidle2',
      timeout: 30000,
    });

    await page.evaluate(() => window.scrollBy(0, 400));
    await sleep(800);

    await page.waitForSelector('input[placeholder="Enter first name"]', { timeout: 10000 });
    await page.click('input[placeholder="Enter first name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter first name"]', firstName, { delay: 60 });

    await page.click('input[placeholder="Enter last name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter last name"]', lastName, { delay: 60 });

    await page.waitForSelector('input[type="email"]', { timeout: 8000 });
    await page.click('input[type="email"]', { clickCount: 3 });
    await page.type('input[type="email"]', email, { delay: 50 });

    await page.evaluate(() => {
      const labels = [...document.querySelectorAll('label')];
      const noLabel = labels.find(l => l.textContent.trim() === 'No');
      if (noLabel) noLabel.click();
    });
    await sleep(400);

    await page.waitForSelector('input[placeholder="Enter product name"]', { timeout: 8000 });
    await page.click('input[placeholder="Enter product name"]', { clickCount: 3 });
    await page.type('input[placeholder="Enter product name"]', product, { delay: 80 });
    await sleep(1500);

    const clicked = await page.evaluate(() => {
      const selectors = [
        '[role="option"]',
        '[class*="suggestion"]',
        '[class*="autocomplete"] li',
        '[class*="option"]',
        'ul li',
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) { el.click(); return true; }
      }
      return false;
    });

    if (!clicked) {
      await page.click('input[placeholder="Enter product name"]', { clickCount: 3 });
      await page.type(
        'input[placeholder="Enter product name"]',
        product === 'marg' ? 'Margherita Pizza' : 'Sausage Roll',
        { delay: 60 }
      );
    }
    await sleep(400);

    await page.waitForSelector('textarea', { timeout: 8000 });
    await page.click('textarea', { clickCount: 3 });
    await page.type('textarea', complaint, { delay: 20 });

    await page.evaluate(() => {
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
    });
    await sleep(300);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(600);

    const screenshot = await page.screenshot({ encoding: 'base64', fullPage: false });

    // auto-submit off — uncomment to enable:
    // await page.click('button[type="submit"]');
    // await sleep(2000);

    await browser.close();
    return { success: true, name: `${firstName} ${lastName}`, product, screenshot };
  } catch (err) {
    await browser.close();
    throw err;
  }
}

module.exports = { fillGreggs };
