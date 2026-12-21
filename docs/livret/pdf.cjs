const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + process.argv[2]);
  // détecte les débordements de page
  const over = await p.$$eval('.page', (els) => els.map((e, i) => (e.scrollHeight > e.clientHeight + 2 ? i + 1 : 0)).filter(Boolean));
  console.log('pages qui débordent :', over.length ? over : 'aucune');
  await p.pdf({ path: process.argv[3], format: 'A5', printBackground: true, preferCSSPageSize: true });
  await b.close();
})();
