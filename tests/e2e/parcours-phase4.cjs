// Parcours phase 4 : vente à crédit, encaissement de la dette, dépense depuis le tiroir, fournisseur, caisse.
// Prérequis : build servi depuis out/, compte commerçant de test ayant déjà un article « Cadenas laiton E2E » (phase 3).
// Lancer : node tests/e2e/parcours-phase4.cjs
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.E2E_SHOTS || 'test-results';
const STAMP = Date.now().toString().slice(-6);
const CUSTOMER = `Client crédit E2E ${STAMP}`;
const SUPPLIER = `Grossiste E2E ${STAMP}`;
const log = (...a) => console.log('•', ...a);
const assert = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); log('OK', m); };
const digits = (s) => (s || '').replace(/\D/g, '');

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

  // Caisse neuve : fond 5 000
  await page.goto(BASE + '/app/caisse/');
  await Promise.race([
    page.getByRole('button', { name: 'Ouvrir la caisse' }).waitFor({ timeout: 15000 }),
    page.getByText('Calcul des espèces attendues').waitFor({ timeout: 15000 }),
  ]);
  if (await page.getByRole('button', { name: 'Clôturer la caisse' }).isVisible()) {
    await page.getByRole('button', { name: 'Clôturer la caisse' }).click();
    await page.getByLabel(/Montant compté/).fill(digits(await page.getByText(/Espèces attendues :/).innerText()));
    await page.getByRole('button', { name: 'Clôturer définitivement' }).click();
    await page.getByText('Caisse clôturée').waitFor({ timeout: 15000 });
  }
  await page.getByLabel('Fond de caisse (FCFA)').fill('5000');
  await page.getByRole('button', { name: 'Ouvrir la caisse' }).click();
  await page.getByText('Calcul des espèces attendues').waitFor({ timeout: 15000 });

  // Vente de 500 FCFA entièrement à crédit, nouveau client
  await page.goto(BASE + '/app/vendre/');
  const search = page.getByPlaceholder('Nom, référence ou code-barres…');
  await search.fill('Cadenas laiton E2E');
  await page.getByRole('button', { name: /^Ajouter Cadenas laiton E2E/ }).first().click();
  await page.getByRole('button', { name: /Encaisser 500/ }).first().click();
  await page.getByRole('button', { name: 'Choisir', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau' }).click();
  await page.getByLabel('Nom du client').fill(CUSTOMER);
  await page.getByRole('button', { name: 'Ajouter ce client' }).click();
  await page.getByRole('button', { name: 'Crédit client', exact: true }).click();
  await page.getByRole('button', { name: 'Retirer Espèces' }).click();
  await page.getByLabel('Montant Crédit client').fill('500');
  await page.getByRole('button', { name: 'Valider la vente' }).click();
  await page.getByText(/Vente V-\d{4}-\d{6} synchronisée/).waitFor({ timeout: 20000 });
  assert(true, 'vente à crédit de 500 FCFA synchronisée');
  await page.getByRole('button', { name: 'Nouvelle vente' }).click();

  // Créance : le client doit 500, il rembourse 200 en espèces
  await page.goto(BASE + '/app/clients/');
  await page.getByText(CUSTOMER).click();
  assert(digits(await page.getByTestId('customer-balance').innerText()) === '500', 'reste dû : 500 FCFA');
  await page.getByLabel(/Montant \(max/).fill('200');
  await page.getByRole('button', { name: 'Encaisser', exact: true }).click();
  await page.getByText(/Remboursement encaissé/).waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('[data-testid=customer-balance]')?.textContent?.replace(/\D/g, '') === '300', null, { timeout: 15000 });
  assert(true, 'après remboursement : reste dû 300 FCFA');
  await page.screenshot({ path: SHOTS + '/p4-01-client.png', fullPage: true });
  await page.keyboard.press('Escape');

  // Fournisseur puis dépense de 1 000 depuis le tiroir
  await page.goto(BASE + '/app/fournisseurs/');
  await page.getByRole('button', { name: 'Nouveau fournisseur' }).click();
  await page.getByLabel('Nom').fill(SUPPLIER);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByText(SUPPLIER).waitFor({ timeout: 15000 });
  assert(true, 'fournisseur créé');
  await page.goto(BASE + '/app/depenses/');
  await page.getByRole('button', { name: 'Nouvelle dépense' }).click();
  await page.getByLabel('Catégorie').selectOption('transport');
  await page.getByLabel('Description').fill('Livraison E2E ' + STAMP);
  await page.getByLabel('Montant (FCFA)').fill('1000');
  await page.getByLabel('Fournisseur (facultatif)').selectOption({ label: SUPPLIER });
  await page.getByRole('button', { name: 'Enregistrer la dépense' }).click();
  await page.getByText('Livraison E2E ' + STAMP).waitFor({ timeout: 15000 });
  assert(true, 'dépense enregistrée (transport, tiroir-caisse)');
  await page.screenshot({ path: SHOTS + '/p4-02-depenses.png', fullPage: true });

  // Caisse : 5 000 + 200 − 1 000 = 4 200
  await page.goto(BASE + '/app/caisse/');
  await page.getByText('Dépenses payées depuis le tiroir').waitFor({ timeout: 15000 });
  await page.getByText('4 200 FCFA').first().waitFor({ timeout: 10000 });
  assert(true, 'espèces attendues : 4 200 FCFA (dette encaissée et dépense comptées)');
  await page.screenshot({ path: SHOTS + '/p4-03-caisse.png', fullPage: true });
  await page.getByRole('button', { name: 'Clôturer la caisse' }).click();
  await page.getByLabel(/Montant compté/).fill('4200');
  await page.getByRole('button', { name: 'Clôturer définitivement' }).click();
  await page.getByText('Caisse clôturée').waitFor({ timeout: 15000 });
  assert(true, 'caisse clôturée juste');

  console.log('Erreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
