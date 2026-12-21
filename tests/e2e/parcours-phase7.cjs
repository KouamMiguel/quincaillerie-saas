// Phase 7 : paiement en ligne SasPay.
// 1. Sans configuration, la page Abonnement n'affiche pas le paiement en ligne.
// 2. Le Super Admin enregistre une FAUSSE clé de test : la boutique voit le bouton en mode test.
// 3. Clic sur « Payer » : la fonction serveur appelle réellement l'API sandbox SasPay, qui refuse la fausse clé ;
//    l'erreur est affichée et aucun abonnement n'est prolongé.
// 4. Le Super Admin supprime les clés : rien ne reste en place.
const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const log = (...a) => console.log('•', ...a);
const assert = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); log('OK', m); };

async function login(browser, email) {
  const page = await (await browser.newContext()).newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(BASE + '/connexion/');
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL(/\/(app|admin)\//, { timeout: 20000 });
  return page;
}

(async () => {
  const browser = await chromium.launch();
  const admin = await login(browser, process.env.E2E_ADMIN_EMAIL);
  await admin.goto(BASE + '/admin/parametres/');
  const status = admin.getByTestId('saspay-status');
  await status.getByText(/Clé secrète/).waitFor({ timeout: 20000 });
  if (!/non configurée/.test(await status.innerText())) {
    log('Une vraie clé SasPay est configurée : test ignoré pour ne pas la remplacer.');
    await browser.close();
    return;
  }
  assert((await admin.getByTestId('saspay-webhook-url').innerText()).includes('/functions/v1/saspay-webhook'), 'URL du webhook affichée');

  const shop = await login(browser, process.env.E2E_MERCHANT_EMAIL);
  await shop.goto(BASE + '/app/abonnement/');
  await shop.getByText('Payer ou renouveler').waitFor({ timeout: 20000 });
  await shop.waitForTimeout(1500);
  assert((await shop.getByTestId('saspay-card').count()) === 0, 'paiement en ligne masqué tant que SasPay n’est pas configuré');

  await admin.getByLabel('Clé secrète SasPay').fill('sk_test_E2EFAUSSECLE0000WXYZ');
  await admin.getByLabel('Secret de signature du webhook').fill('whsec_e2e_faux_secret_0000');
  await admin.getByRole('button', { name: 'Enregistrer SasPay' }).click();
  await status.getByText('…WXYZ').waitFor({ timeout: 15000 });
  assert(/Secret de signature webhook : configuré/.test(await status.innerText()), 'clé et secret enregistrés (4 derniers caractères seulement)');

  await shop.reload();
  const card = shop.getByTestId('saspay-card');
  await card.waitFor({ timeout: 20000 });
  assert(await card.getByText('Mode test', { exact: true }).isVisible(), 'carte de paiement visible, en mode test');
  const payButtons = card.getByRole('button', { name: /^Payer/ });
  assert((await payButtons.count()) > 0, 'un bouton de paiement par offre payante');
  const endBefore = await shop.getByText(/Échéance|Fin de l'essai/).locator('..').innerText();
  await payButtons.first().click();
  const err = card.getByTestId('saspay-error');
  await err.first().waitFor({ timeout: 30000 });
  log('réponse affichée :', (await err.first().innerText()).replace(/\s+/g, ' '));
  assert(shop.url().startsWith(BASE), 'pas de redirection : la fausse clé est refusée par SasPay');
  await shop.reload();
  await shop.getByText('Payer ou renouveler').waitFor({ timeout: 20000 });
  const endAfter = await shop.getByText(/Échéance|Fin de l'essai/).locator('..').innerText();
  assert(endAfter === endBefore, 'abonnement non prolongé');

  await admin.getByRole('button', { name: 'Supprimer les clés' }).click();
  await status.getByText(/Clé secrète : non configurée/).waitFor({ timeout: 15000 });
  assert(true, 'clés de test supprimées');

  const errors = [...admin.errors, ...shop.errors];
  console.log('Erreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
