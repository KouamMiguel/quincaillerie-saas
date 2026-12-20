// Parcours de bout en bout (phase 2) : catalogue et stock, sur téléphone.
// Prérequis : app servie (npm run build puis serveur statique sur out/), compte commerçant
// de test confirmé avec sa boutique (créée par parcours-phase1), variables E2E_MERCHANT_EMAIL / E2E_PASSWORD.
// Scénario du cahier des charges : 100 reçus, 12 sortis, 50 reçus, 2 retournés, inventaire.
// Lancer : node tests/e2e/parcours-phase2.cjs
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.E2E_SHOTS || 'test-results';
const STAMP = Date.now().toString().slice(-6);
const NAME = `Vis à bois 4x40 E2E ${STAMP}`;
const BARCODE = `600${STAMP}1234`;
require('fs').mkdirSync(SHOTS, { recursive: true });
const log = (...a) => console.log('•', ...a);
const assert = (cond, msg) => {
  if (!cond) throw new Error('ÉCHEC : ' + msg);
  log('OK', msg);
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  let expectRefusal = false; // refus volontaires testés (stock insuffisant)
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && !(expectRefusal && r.url().includes('/rpc/record_stock_movement'))) errors.push(`HTTP ${r.status()} ${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 160)}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text()) && !/camera|getUserMedia|NotFoundError|Requested device not found/i.test(m.text())) errors.push('console: ' + m.text());
  });

  // Connexion
  await page.goto(BASE + '/connexion/');
  await page.getByLabel('Adresse email').fill(process.env.E2E_MERCHANT_EMAIL);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/app/', { timeout: 20000 });
  log('Connecté');

  // 1. Création d'un produit avec photo, conditionnement, stock initial 100
  await page.goto(BASE + '/app/produits/');
  await page.getByRole('heading', { name: 'Produits' }).waitFor();
  await page.screenshot({ path: SHOTS + '/p2-01-produits-vide.png' });
  await page.goto(BASE + '/app/produits/fiche/');
  await page.getByRole('heading', { name: 'Nouveau produit' }).waitFor({ timeout: 15000 });
  await page.getByLabel('Nom du produit').fill(NAME);
  await page.getByLabel('Marque').fill('Tolma');
  await page.locator('#barcode').fill(BARCODE);
  await page.getByLabel(/Prix d'achat/).fill('15');
  await page.getByLabel(/Prix de vente/).fill('25');
  await page.getByText('Marge unitaire').waitFor();
  assert(await page.getByText('10 FCFA').isVisible(), 'marge calculée (10 FCFA)');
  await page.locator('input[type=file]').nth(1).setInputFiles('public/images/articles.webp');
  await page.locator('img[alt="' + NAME + '"]').waitFor({ timeout: 15000 });
  log('Photo choisie dans la galerie, aperçu affiché');
  await page.getByRole('button', { name: 'Ajouter un conditionnement' }).click();
  await page.getByLabel('Conditionnement', { exact: true }).selectOption({ label: 'Carton' });
  await page.getByLabel('Contenu', { exact: true }).fill('12');
  await page.getByLabel("Seuil d'alerte").fill('20');
  await page.getByLabel(/Stock initial dans/).fill('100');
  await page.screenshot({ path: SHOTS + '/p2-02-nouveau-produit.png', fullPage: true });
  await page.getByRole('button', { name: 'Créer le produit' }).click();
  await page.waitForURL(/fiche\/\?id=/, { timeout: 20000 });
  const productId = new URL(page.url()).searchParams.get('id');
  await page.getByText('100 pce').first().waitFor({ timeout: 15000 });
  assert(true, 'produit créé avec stock initial 100 pce');
  assert(await page.getByText('soit 8 carton + 4 pce').isVisible(), 'détail en cartons (8 cartons + 4)');
  await page.screenshot({ path: SHOTS + '/p2-03-fiche.png', fullPage: true });

  // Mouvement : helper
  async function move(type, qty, opts = {}) {
    await page.goto(`${BASE}/app/stock/mouvement/?type=${type}&product=${productId}`);
    await page.getByText(/Stock actuel dans/).waitFor({ timeout: 15000 });
    await page.getByText(/Stock actuel dans .*: \d/).waitFor({ timeout: 15000 });
    if (opts.unit) await page.getByLabel('Unité', { exact: true }).selectOption({ label: opts.unit });
    await page.getByLabel(/^Quantité/).fill(String(qty));
    if (opts.cost) await page.getByLabel(/Coût d'achat/).fill(String(opts.cost));
    if (opts.ref) await page.getByLabel(/N° de bon/).fill(opts.ref);
    if (opts.reason) await page.getByLabel(/Motif|Commentaire/).fill(opts.reason);
    if (opts.shot) await page.screenshot({ path: SHOTS + '/' + opts.shot, fullPage: true });
    await page.getByRole('button', { name: 'Enregistrer le mouvement' }).click();
    const ok = page.getByText(/Nouveau stock : /);
    const ko = page.locator('div[role="alert"].rounded-xl');
    await Promise.race([ok.waitFor({ timeout: 15000 }), ko.waitFor({ timeout: 15000 })]);
    if (await ko.isVisible()) return { error: await ko.innerText() };
    const txt = await ok.innerText();
    return { after: txt.replace(/[^\d,]/g, '') };
  }

  // 2. Scénario : -12, +50 (coût 18), +2 retour client
  let r = await move('exit', 12, { reason: 'Usage atelier' });
  assert(r.after === '88', 'sortie de 12 -> 88 (obtenu ' + (r.after ?? r.error) + ')');
  r = await move('purchase', 50, { cost: 18, ref: 'BL-E2E-1', shot: 'p2-04-entree.png' });
  assert(r.after === '138', 'réception de 50 -> 138 (obtenu ' + (r.after ?? r.error) + ')');
  r = await move('customer_return', 2);
  assert(r.after === '140', 'retour client de 2 -> 140 (obtenu ' + (r.after ?? r.error) + ')');

  // Contrôles : stock initial en double refusé, stock insuffisant refusé, conversion carton
  await page.goto(`${BASE}/app/stock/mouvement/?type=initial&product=${productId}`);
  await page.getByText('Stock initial déjà saisi').waitFor({ timeout: 15000 });
  assert(await page.getByRole('button', { name: 'Enregistrer le mouvement' }).isDisabled(), 'second stock initial bloqué');
  expectRefusal = true;
  r = await move('damaged', 1000, { reason: 'test' });
  expectRefusal = false;
  assert(r.error && /Stock insuffisant/.test(r.error), 'sortie supérieure au stock refusée');
  r = await move('purchase', 1, { unit: 'Carton de 12 pce' });
  assert(r.after === '152', '1 carton = 12 pièces -> 152 (obtenu ' + (r.after ?? r.error) + ')');

  // 3. Correction tracée du dernier mouvement (carton)
  await page.goto(`${BASE}/app/produits/fiche/?id=${productId}`);
  await page.getByRole('button', { name: 'Corriger' }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Corriger' }).first().click();
  await page.getByLabel('Motif de la correction').fill('Carton compté deux fois');
  await page.getByRole('button', { name: 'Enregistrer la correction' }).click();
  await page.getByText('140 pce').first().waitFor({ timeout: 15000 });
  assert(true, 'correction : retour à 140, mouvement d’origine marqué « Corrigé »');
  assert(await page.getByText('Corrigé', { exact: true }).isVisible(), 'badge « Corrigé » visible');

  // 4. Inventaire : on compte 139 (1 vis manquante)
  await page.goto(BASE + '/app/stock/inventaires/');
  const cont = page.getByRole('button', { name: 'Continuer' });
  if (await cont.isVisible().catch(() => false)) {
    await cont.click();
    await page.waitForURL(/inventaire\/\?id=/);
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Annuler' }).click();
    await page.waitForURL('**/inventaires/');
  }
  await page.getByLabel('Nom', { exact: true }).fill('Inventaire E2E ' + STAMP);
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await page.waitForURL(/inventaire\/\?id=/, { timeout: 15000 });
  await page.getByPlaceholder('Rechercher…').fill(NAME);
  const input = page.getByLabel(`Quantité comptée pour ${NAME}`);
  await input.fill('139');
  await input.press('Enter');
  await page.getByText('compté', { exact: true }).waitFor({ timeout: 10000 });
  await page.screenshot({ path: SHOTS + '/p2-05-inventaire.png', fullPage: true });
  await page.getByRole('button', { name: /Valider l'inventaire/ }).click();
  await page.getByText('Écarts constatés').waitFor();
  assert(await page.getByText('140 → 139').isVisible(), 'écart affiché avant validation : 140 → 139');
  await page.getByRole('button', { name: /Valider \(1 écart\)/ }).click();
  await page.getByText('Validé', { exact: true }).waitFor({ timeout: 15000 });
  assert(true, 'inventaire validé');

  // 5. Stock final, valeur, journal
  await page.goto(BASE + '/app/stock/');
  await page.getByText('Registre des mouvements').waitFor({ timeout: 15000 });
  await page.locator('li').getByText("Écart d'inventaire").first().waitFor({ timeout: 15000 });
  await page.goto(`${BASE}/app/produits/fiche/?id=${productId}`);
  await page.getByText('139 pce').first().waitFor({ timeout: 15000 });
  assert(true, 'stock final après inventaire : 139 pce');
  await page.getByRole('button', { name: 'Modifications de la fiche' }).click();
  await page.getByText(/Prix d'achat : 15 FCFA → /).waitFor({ timeout: 10000 });
  assert(true, 'historique : prix d’achat 15 → 18 FCFA (réception avec coût)');
  await page.screenshot({ path: SHOTS + '/p2-06-fiche-historique.png', fullPage: true });

  // 6. Recherche par code-barres (saisie manuelle dans le lecteur, la caméra n'existe pas en test)
  await page.goto(BASE + '/app/produits/');
  await page.getByRole('button', { name: 'Scanner' }).click();
  await page.getByLabel('Ou saisir / scanner avec un lecteur').fill(BARCODE);
  await page.getByRole('button', { name: 'Valider' }).click();
  await page.waitForURL(new RegExp('id=' + productId), { timeout: 15000 });
  assert(true, 'code-barres ' + BARCODE + ' -> fiche du produit');

  // 7. Liste des produits avec photo et badge de stock
  await page.goto(BASE + '/app/produits/');
  await page.getByText(NAME).waitFor({ timeout: 15000 });
  await page.screenshot({ path: SHOTS + '/p2-07-liste.png', fullPage: true });
  await page.goto(BASE + '/app/stock/');
  await page.getByText('Valeur du stock').waitFor();
  await page.screenshot({ path: SHOTS + '/p2-08-stock.png', fullPage: true });

  console.log('\nErreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
