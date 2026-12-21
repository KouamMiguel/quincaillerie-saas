// Super Admin : enregistrer puis supprimer une clé API IA (fausse clé de test, rien ne reste en place).
const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const log = (...a) => console.log('•', ...a);
const assert = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); log('OK', m); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/connexion/');
  await page.getByLabel('Adresse email').fill(process.env.E2E_ADMIN_EMAIL);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL(/\/(app|admin)\//, { timeout: 20000 });
  await page.goto(BASE + '/admin/parametres/');
  const status = page.getByTestId('ai-key-status');
  await status.getByText(/configurée/).waitFor({ timeout: 20000 });
  const before = await status.innerText();
  log('avant :', before);
  if (/non configurée/.test(before)) {
    await page.getByLabel('Clé API Anthropic').fill('sk-ant-E2ETESTabcdefghijklmnopqrsWXYZ');
    await page.getByRole('button', { name: 'Enregistrer la clé' }).click();
    await status.getByText('…WXYZ').waitFor({ timeout: 15000 });
    assert(true, 'clé enregistrée, seuls les 4 derniers caractères affichés');
    await page.reload();
    await status.getByText('…WXYZ').waitFor({ timeout: 15000 });
    assert(true, 'statut relu depuis le serveur');
    await page.getByRole('button', { name: 'Supprimer la clé' }).click();
    await status.getByText(/non configurée/).waitFor({ timeout: 15000 });
    assert(true, 'clé de test supprimée');
  } else {
    log('Une vraie clé est déjà configurée : test d’écriture ignoré pour ne pas la remplacer.');
  }
  console.log('Erreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
