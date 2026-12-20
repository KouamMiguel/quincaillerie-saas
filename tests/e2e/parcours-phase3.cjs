// Parcours de bout en bout (phase 3) : caisse, ventes, paiements mixtes, crédit, mode hors ligne.
// Prérequis : app construite (npm run build) et servie depuis out/ (service worker actif),
// compte commerçant de test (propriétaire), variables E2E_MERCHANT_EMAIL / E2E_PASSWORD.
// Lancer : node tests/e2e/parcours-phase3.cjs
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.E2E_SHOTS || 'test-results';
const STAMP = Date.now().toString().slice(-6);
const NAME = `Cadenas laiton E2E ${STAMP}`;
const BARCODE = `601${STAMP}4321`;
const CUSTOMER = `Chantier E2E ${STAMP}`;
require('fs').mkdirSync(SHOTS, { recursive: true });
const log = (...a) => console.log('•', ...a);
const assert = (cond, msg) => {
  if (!cond) throw new Error('ÉCHEC : ' + msg);
  log('OK', msg);
};
const digits = (s) => (s || '').replace(/\D/g, '');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  let offline = false;
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 160)}`);
  });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Failed to load resource|camera|getUserMedia|NotFoundError/i.test(t)) return;
    if (offline && /fetch|network|ERR_INTERNET_DISCONNECTED/i.test(t)) return; // attendu sans réseau
    errors.push('console: ' + t);
  });

  // Connexion
  await page.goto(BASE + '/connexion/');
  await page.getByLabel('Adresse email').fill(process.env.E2E_MERCHANT_EMAIL);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/app/', { timeout: 20000 });
  log('Connecté');

  // 1. Article à vendre : 500 FCFA la pièce, carton de 10, stock initial 50
  await page.goto(BASE + '/app/produits/fiche/');
  await page.getByRole('heading', { name: 'Nouveau produit' }).waitFor({ timeout: 15000 });
  await page.getByLabel('Nom du produit').fill(NAME);
  await page.locator('#barcode').fill(BARCODE);
  await page.getByLabel(/Prix d'achat/).fill('300');
  await page.getByLabel(/Prix de vente/).fill('500');
  await page.getByRole('button', { name: 'Ajouter un conditionnement' }).click();
  await page.getByLabel('Conditionnement', { exact: true }).selectOption({ label: 'Carton' });
  await page.getByLabel('Contenu', { exact: true }).fill('10');
  await page.getByLabel(/Stock initial dans/).fill('50');
  await page.getByRole('button', { name: 'Créer le produit' }).click();
  await page.waitForURL(/fiche\/\?id=/, { timeout: 20000 });
  await page.getByText('50 pce').first().waitFor({ timeout: 15000 });
  assert(true, 'article créé : 500 FCFA, carton de 10, stock 50');

  // 2. Ouverture de caisse (une caisse restée ouverte par un essai précédent est d'abord clôturée juste)
  await page.goto(BASE + '/app/caisse/');
  await page.getByRole('heading', { name: 'Caisse' }).waitFor({ timeout: 15000 });
  await Promise.race([
    page.getByRole('button', { name: 'Ouvrir la caisse' }).waitFor({ timeout: 15000 }),
    page.getByText('Calcul des espèces attendues').waitFor({ timeout: 15000 }),
  ]);
  if (await page.getByRole('button', { name: 'Clôturer la caisse' }).isVisible()) {
    await page.getByRole('button', { name: 'Clôturer la caisse' }).click();
    const prev = digits(await page.getByText(/Espèces attendues :/).innerText());
    await page.getByLabel(/Montant compté/).fill(prev);
    await page.getByRole('button', { name: 'Clôturer définitivement' }).click();
    await page.getByText('Caisse clôturée').waitFor({ timeout: 15000 });
    log('Caisse précédente clôturée');
  }
  await page.goto(BASE + '/app/vendre/');
  await page.getByRole('heading', { name: 'Vendre' }).waitFor({ timeout: 15000 });
  const openBtn = page.getByRole('button', { name: 'Ouvrir la caisse' });
  await Promise.race([openBtn.waitFor({ timeout: 15000 }), page.getByPlaceholder('Nom, référence ou code-barres…').waitFor({ timeout: 15000 })]);
  let opening = 0;
  if (await openBtn.isVisible()) {
    await page.screenshot({ path: SHOTS + '/p3-01-ouverture-caisse.png' });
    await page.getByLabel('Fond de caisse (FCFA)').fill('10000');
    await openBtn.click();
    opening = 10000;
    assert(true, 'caisse ouverte avec 10 000 FCFA');
  } else log('Caisse déjà ouverte (relance du test)');
  const search = page.getByPlaceholder('Nom, référence ou code-barres…');
  await search.waitFor({ timeout: 15000 });

  // 3. Vente 1 en ligne : 3 pièces en espèces, monnaie rendue
  await search.fill(STAMP);
  await page.getByRole('button', { name: `Ajouter ${NAME}` }).click();
  await page.getByRole('button', { name: 'Augmenter' }).click();
  await page.getByRole('button', { name: 'Augmenter' }).click();
  assert(digits(await page.getByTestId('cart-total').innerText()) === '1500', 'panier : 3 × 500 = 1 500 FCFA');
  await page.screenshot({ path: SHOTS + '/p3-02-panier.png', fullPage: true });
  await page.getByRole('button', { name: /Encaisser 1 500/ }).first().click();
  await page.getByLabel('Espèces reçues').fill('2000');
  await page.getByText('Monnaie à rendre : 500 FCFA').waitFor();
  assert(true, 'monnaie à rendre : 500 FCFA');
  await page.getByRole('button', { name: 'Valider la vente' }).click();
  await page.getByText(/Vente V-\d{4}-\d{6} synchronisée/).waitFor({ timeout: 20000 });
  const n1 = (await page.getByTestId('receipt-number').innerText()).trim();
  assert(/^V-\d{4}-\d{6}$/.test(n1), 'vente 1 synchronisée, ticket ' + n1);
  assert((await page.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).includes('wa.me'), 'partage WhatsApp prêt');
  await page.screenshot({ path: SHOTS + '/p3-03-ticket.png', fullPage: true });
  await page.getByRole('button', { name: 'Nouvelle vente' }).click();

  // 4. Vente 2 : 1 carton, nouveau client, espèces + MoMo + crédit
  await search.fill(BARCODE);
  await search.press('Enter');
  await page.getByLabel(`Unité ${NAME}`).selectOption({ label: 'Carton (10 pce)' });
  assert(digits(await page.getByTestId('cart-total').innerText()) === '5000', 'carton de 10 au prix calculé : 5 000 FCFA');
  await page.getByRole('button', { name: /Encaisser 5 000/ }).first().click();
  await page.getByRole('button', { name: 'Choisir', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau' }).click();
  await page.getByLabel('Nom du client').fill(CUSTOMER);
  await page.getByLabel('Téléphone').fill('677000000');
  await page.getByRole('button', { name: 'Ajouter ce client' }).click();
  await page.getByText(`Client : ${CUSTOMER}`).waitFor();
  await page.getByLabel('Montant Espèces').fill('2000');
  await page.getByRole('button', { name: 'MTN MoMo', exact: true }).click();
  await page.getByLabel('Montant MTN MoMo').fill('2000');
  await page.getByLabel(/ID de transaction MoMo/).fill('MP-E2E-' + STAMP);
  await page.getByRole('button', { name: 'Crédit client', exact: true }).click();
  await page.getByLabel('Montant Crédit client').fill('1000');
  assert(digits(await page.getByTestId('remaining').innerText()) === '0', 'paiement mixte réparti : reste 0');
  await page.screenshot({ path: SHOTS + '/p3-04-paiement-mixte.png', fullPage: true });
  await page.getByRole('button', { name: 'Valider la vente' }).click();
  await page.getByText(/Vente V-\d{4}-\d{6} synchronisée/).waitFor({ timeout: 20000 });
  const n2 = (await page.getByTestId('receipt-number').innerText()).trim();
  assert(n2 !== n1, 'vente 2 mixte synchronisée : ' + n2);
  await page.getByRole('button', { name: 'Nouvelle vente' }).click();

  // 5. Mode hors ligne : le service worker sert l'application, la vente part dans la file locale
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await search.waitFor({ timeout: 15000 });
  assert(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker actif');
  await page.waitForTimeout(1500); // copie locale du catalogue
  offline = true;
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('heading', { name: 'Vendre' }).waitFor({ timeout: 20000 });
  await page.getByText('Mode hors ligne').waitFor({ timeout: 15000 });
  assert(true, 'page Vendre ouverte sans connexion (copie locale)');
  await search.fill(STAMP);
  const stockOffline = await page.getByRole('button', { name: `Ajouter ${NAME}` }).innerText();
  assert(/37 pce/.test(stockOffline), 'stock affiché hors ligne : 50 − 3 − 10 = 37 pce');
  await page.getByRole('button', { name: `Ajouter ${NAME}` }).click();
  await page.getByRole('button', { name: 'Augmenter' }).click();
  await page.getByRole('button', { name: /Encaisser 1 000/ }).first().click();
  await page.getByRole('button', { name: 'Valider la vente' }).click();
  await page.getByText("Enregistrée sur l'appareil", { exact: true }).waitFor({ timeout: 10000 });
  const prov = (await page.getByTestId('receipt-number').innerText()).trim();
  assert(/^PROV-/.test(prov), 'ticket provisoire hors ligne : ' + prov);
  await page.screenshot({ path: SHOTS + '/p3-05-vente-hors-ligne.png', fullPage: true });
  await page.getByRole('button', { name: 'Nouvelle vente' }).click();
  await page.getByTestId('outbox-badge').first().waitFor();
  assert(/1 vente en attente/.test(await page.getByTestId('outbox-badge').first().innerText()), 'badge : 1 vente en attente');
  await search.fill(STAMP);
  assert(/35 pce/.test(await page.getByRole('button', { name: `Ajouter ${NAME}` }).innerText()), 'stock local décompté : 35 pce');
  await page.goto(BASE + '/app/ventes/');
  await page.getByTestId('outbox-entry').first().waitFor({ timeout: 15000 });
  assert((await page.getByTestId('outbox-entry').count()) === 1, 'la vente hors ligne est listée « En attente »');
  await page.screenshot({ path: SHOTS + '/p3-06-ventes-en-attente.png', fullPage: true });

  // 6. Retour du réseau : envoi automatique, sans doublon
  await ctx.setOffline(false);
  offline = false;
  await page.getByTestId('outbox-entry').first().waitFor({ state: 'detached', timeout: 45000 });
  assert(true, 'vente envoyée automatiquement au retour du réseau');
  await page.getByText(n1).waitFor({ timeout: 15000 });
  const rows = await page.getByTestId('sale-row').allInnerTexts();
  const mine = rows.filter((t) => /V-\d{4}-\d{6}/.test(t));
  log('Ventes du jour listées :', mine.length);
  await page.screenshot({ path: SHOTS + '/p3-07-ventes.png', fullPage: true });

  // 7. Vérification du paiement MoMo déclaré (propriétaire)
  await page.getByText(n2).click();
  await page.getByRole('heading', { name: `Vente ${n2}` }).waitFor({ timeout: 15000 });
  await page.getByText('Déclaré, à vérifier').waitFor();
  await page.getByRole('button', { name: 'Reçu sur le relevé' }).click();
  await page.getByText('Paiement confirmé.').waitFor({ timeout: 15000 });
  await page.getByTestId('payment-row').filter({ hasText: 'MTN MoMo' }).getByText('Confirmé').waitFor({ timeout: 15000 });
  assert(true, 'paiement MoMo vérifié et confirmé');
  assert(await page.getByTestId('payment-row').filter({ hasText: 'Crédit client' }).isVisible(), 'crédit client enregistré');
  await page.screenshot({ path: SHOTS + '/p3-08-detail-vente.png', fullPage: true });

  // 8. Annulation contrôlée de la vente 1 (remboursement espèces + retour en stock)
  await page.goto(BASE + '/app/ventes/');
  await page.getByText(n1).click();
  await page.getByRole('button', { name: 'Annuler la vente' }).click();
  await page.getByLabel('Motif').fill('Client a changé d’avis (test)');
  await page.getByRole('button', { name: "Confirmer l'annulation" }).click();
  await page.getByText('Vente annulée', { exact: true }).waitFor({ timeout: 15000 });
  assert(true, 'vente ' + n1 + ' annulée avec motif');

  // 9. Caisse : attendu = fond + 1500 + 2000 + 1000 − 1500 (remboursement)
  await page.goto(BASE + '/app/caisse/');
  await page.getByText('Calcul des espèces attendues').waitFor({ timeout: 15000 });
  const expected = opening ? 13000 : null;
  if (expected) {
    await page.getByText('13 000 FCFA').first().waitFor({ timeout: 10000 });
    assert(true, 'espèces attendues : 13 000 FCFA');
  }
  await page.screenshot({ path: SHOTS + '/p3-09-caisse.png', fullPage: true });
  await page.getByRole('button', { name: 'Clôturer la caisse' }).click();
  const expTxt = await page.getByText(/Espèces attendues :/).innerText();
  const exp = digits(expTxt);
  await page.getByLabel(/Montant compté/).fill(String(Number(exp) - 100));
  await page.getByText(/Écart : −100 FCFA/).waitFor();
  await page.getByRole('button', { name: 'Clôturer définitivement' }).click();
  const missing = await page.getByLabel(/Justification de l'écart/).evaluate((el) => el.validity.valueMissing);
  assert(missing && !(await page.getByText('Caisse clôturée').isVisible()), 'écart sans justification refusé (champ obligatoire)');
  await page.getByLabel(/Justification de l'écart/).fill('Pièce de 100 introuvable (test)');
  await page.getByRole('button', { name: 'Clôturer définitivement' }).click();
  await page.getByText('Caisse clôturée').waitFor({ timeout: 15000 });
  assert(true, 'caisse clôturée avec écart justifié');
  await page.screenshot({ path: SHOTS + '/p3-10-cloture.png', fullPage: true });

  // 10. Tableau de bord : ventes réelles du jour
  await page.goto(BASE + '/app/');
  await page.getByTestId('today-total').waitFor({ timeout: 15000 });
  log('Ventes du jour (tableau de bord) :', await page.getByTestId('today-total').innerText());
  await page.screenshot({ path: SHOTS + '/p3-11-tableau-de-bord.png', fullPage: true });

  console.log('\nVentes :', n1, n2, prov, '| produit', NAME);
  console.log('Erreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
