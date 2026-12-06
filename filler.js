const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

async function fillGreggs() {
  const browser = await puppeteer.launch({
    headless: true, 
    ignoreHTTPSErrors: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--window-size=1280,900',
      '--proxy-server=http://p.webshare.io:80',
      '--disable-webrtc',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'
    ],
  });

  const page = await browser.newPage();
  
  // Using your exact Webshare credentials
  await page.authenticate({
    username: 'mgxjkfqj-gb-rotate',
    password: '0wdrf9bmi91r'
  });

  await page.setViewport({ width: 1280, height: 900 });
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36');

  try {
    console.log('Navigating to Greggs...');
    await page.goto('https://www.greggs.com/contact', { waitUntil: 'domcontentloaded', timeout: 60000 });
    
    console.log('Page loaded. Waiting 10 seconds for security checks...');
    await new Promise(r => setTimeout(r, 10000)); 

    console.log('Taking screenshot...');
    const screenshot = await page.screenshot({ encoding: 'base64', fullPage: false });
    
    // Dump the page title and URL
    const pageUrl = page.url();
    const pageTitle = await page.title();
    console.log(`URL: ${pageUrl} | Title: ${pageTitle}`);

    await browser.close();
    
    return { success: true, submitted: false, name: 'Test', product: 'Test', screenshot };
  } catch (err) {
    await browser.close();
    throw err;
  }
}

module.exports = { fillGreggs };
