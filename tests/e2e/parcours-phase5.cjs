// Parcours phase 5 : page « Résultat du mois ». Vérifie l'affichage et la cohérence avec la base.
// Les montants attendus sont passés par E2E_EXPECT_REVENUE / E2E_EXPECT_NET (calculés en SQL avant le test).
// Lancer : node tests/e2e/parcours-phase5.cjs
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.E2E_SHOTS || 'test-results';
const log = (...a) => console.log('•', ...a);
const assert = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); log('OK', m); };
const signed = (s) => { const n = Number((s || '').replace(/[^\d]/g, '')); return /[−-]/.test(s) ? -n : n; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url().slice(0, 140)}`); });

  await page.goto(BASE + '/connexion/');
  await page.getByLabel('Adresse email').fill(process.env.E2E_MERCHANT_EMAIL);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/app/', { timeout: 20000 });

  await page.getByRole('link', { name: /marge et le bénéfice du mois/ }).click();
  await page.waitForURL('**/app/finances/', { timeout: 15000 });
  await page.getByTestId('fin-revenue').waitFor({ timeout: 15000 });
  const revenue = signed(await page.getByTestId('fin-revenue').innerText());
  const net = signed(await page.getByTestId('fin-net').innerText());
  const rowNet = signed(await page.getByTestId('fin-row-net').innerText());
  log('CA affiché', revenue, '· résultat net', net);
  assert(revenue === Number(process.env.E2E_EXPECT_REVENUE), `CA = base (${process.env.E2E_EXPECT_REVENUE})`);
  assert(net === Number(process.env.E2E_EXPECT_NET), `résultat net = base (${process.env.E2E_EXPECT_NET})`);
  assert(net === rowNet, 'carte et compte de résultat cohérents');
  await page.screenshot({ path: SHOTS + '/p5-01-resultat.png', fullPage: true });

  // Mois précédent : la page se recharge sans erreur
  const [y, m] = (await page.getByTestId('finance-month').inputValue()).split('-').map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  await page.getByTestId('finance-month').fill(prev);
  await page.getByText(/Compte de résultat/).waitFor({ timeout: 15000 });
  await page.getByTestId('fin-revenue').waitFor({ timeout: 15000 });
  assert(true, 'changement de mois OK');

  console.log('Erreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
