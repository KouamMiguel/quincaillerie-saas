// Parcours phase 6 : carte « Analyse IA du mois » sur la page Résultat du mois.
// E2E_AI_EXPECT=error  → la clé API n'est pas configurée : un message clair doit s'afficher (aucun crash).
// E2E_AI_EXPECT=ok     → une analyse complète doit s'afficher (consomme 1 analyse du quota et des crédits API).
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.E2E_SHOTS || 'test-results';
const EXPECT = process.env.E2E_AI_EXPECT || 'error';
const log = (...a) => console.log('•', ...a);
const assert = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); log('OK', m); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

  await page.goto(BASE + '/connexion/');
  await page.getByLabel('Adresse email').fill(process.env.E2E_MERCHANT_EMAIL);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/app/', { timeout: 20000 });
  await page.goto(BASE + '/app/finances/');
  await page.getByText(/analyses utilisées ce mois-ci/).waitFor({ timeout: 20000 });
  assert(true, 'quota affiché : ' + (await page.getByText(/analyses utilisées ce mois-ci/).innerText()));
  await page.getByTestId('ai-analyse').click();
  if (EXPECT === 'error') {
    await page.getByTestId('ai-error').waitFor({ timeout: 60000 });
    const msg = await page.getByTestId('ai-error').innerText();
    log('message :', msg);
    assert(/pas encore configurée/.test(msg), 'message clair quand la clé API manque');
  } else {
    await page.getByTestId('ai-summary').waitFor({ timeout: 150000 }).catch(async (e) => { if (await page.getByTestId('ai-error').isVisible()) throw new Error('ÉCHEC : ' + await page.getByTestId('ai-error').innerText()); throw e; });
    assert((await page.getByTestId('ai-summary').innerText()).length > 20, 'résumé IA affiché');
  }
  await page.getByTestId('ai-panel').screenshot({ path: SHOTS + '/p6-01-ia.png' });
  console.log('Erreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
