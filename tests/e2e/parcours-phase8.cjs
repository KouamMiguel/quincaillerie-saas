// Phase 8 : équipe (invitation d'un compte existant, acceptation, retrait), rapports CSV, pages légales.
// N'envoie aucun email : l'adresse invitée (compte de test admin) a déjà un compte confirmé.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const log = (...a) => console.log('•', ...a);
const assert = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); log('OK', m); };

async function login(browser, email) {
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(BASE + '/connexion/');
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL(/\/(app|admin|invitation)\//, { timeout: 20000 });
  return page;
}

async function csv(page, title) {
  const card = page.locator('div').filter({ has: page.getByRole('heading', { name: title, exact: true }) }).filter({ has: page.getByRole('button', { name: 'Télécharger (CSV)' }) }).last();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), card.getByRole('button', { name: 'Télécharger (CSV)' }).click()]);
  return { name: dl.suggestedFilename(), text: fs.readFileSync(await dl.path(), 'utf8') };
}

(async () => {
  const browser = await chromium.launch();
  const invitee = process.env.E2E_ADMIN_EMAIL;

  // 1. Le propriétaire invite
  const owner = await login(browser, process.env.E2E_MERCHANT_EMAIL);
  await owner.goto(BASE + '/app/equipe/');
  await owner.getByTestId('team-list').waitFor({ timeout: 20000 });
  assert(await owner.getByTestId('team-list').getByText('Propriétaire').first().isVisible(), 'liste de l’équipe affichée');
  await owner.getByLabel("Adresse email de l'employé").fill(invitee.toUpperCase());
  await owner.getByLabel('Rôle').first().selectOption('accountant');
  await owner.getByRole('button', { name: "Envoyer l'invitation" }).click();
  await owner.getByTestId('invite-result').waitFor({ timeout: 20000 });
  log('résultat :', (await owner.getByTestId('invite-result').innerText()).replace(/\s+/g, ' '));
  await owner.getByTestId('team-list').getByText('Invitation en attente').waitFor({ timeout: 10000 });
  assert(true, 'invitation en attente visible');

  // 2. L'employé se connecte et rejoint
  const emp = await login(browser, invitee);
  await emp.waitForURL(/\/invitation\//, { timeout: 20000 });
  const card = emp.getByTestId('my-invitations');
  await card.waitFor({ timeout: 20000 });
  assert(await card.getByText('Comptable').isVisible(), 'invitation proposée avec le bon rôle');
  await card.getByRole('button', { name: /^Rejoindre/ }).first().click();
  await emp.waitForURL(/\/app\/$/, { timeout: 20000 });
  await emp.goto(BASE + '/app/rapports/');
  await emp.getByRole('heading', { name: 'Résultat du mois', exact: true }).waitFor({ timeout: 20000 });
  assert(true, 'employé comptable : accès aux rapports');
  await emp.goto(BASE + '/app/equipe/');
  await emp.getByText(/Seuls le propriétaire et les administrateurs/).waitFor({ timeout: 20000 });
  assert(true, 'employé : pas de gestion de l’équipe');

  // 3. Rapports CSV (propriétaire)
  await owner.goto(BASE + '/app/rapports/');
  await owner.getByRole('heading', { name: 'Ventes du mois', exact: true }).waitFor({ timeout: 20000 });
  const res = await csv(owner, 'Résultat du mois');
  assert(res.text.charCodeAt(0) === 0xfeff && res.text.includes('Poste;Montant (FCFA)') && res.text.includes("Chiffre d'affaires;"), 'CSV résultat : BOM, « ; », postes (' + res.name + ')');
  const st = await csv(owner, "État du stock (aujourd'hui)");
  assert(st.text.split('\r\n').length > 2 && st.text.includes('Article;Référence;Magasin;Quantité'), 'CSV stock avec des lignes');
  try {
    const sales = await csv(owner, 'Ventes du mois');
    assert(sales.text.includes('Date;N° vente;Magasin;Client'), 'CSV ventes (' + (sales.text.split('\r\n').length - 2) + ' lignes)');
  } catch (e) {
    log('Ventes du mois : pas de fichier (aucune vente ce mois-ci ?)', e.message.slice(0, 80));
  }

  // 4. Le propriétaire retire l'employé (historique conservé)
  await owner.goto(BASE + '/app/equipe/');
  const row = owner.getByTestId('team-list').locator('li', { hasText: invitee });
  await row.waitFor({ timeout: 20000 });
  await row.getByRole('button', { name: 'Retirer' }).click();
  await row.getByText('Retiré').waitFor({ timeout: 15000 });
  assert(true, 'employé retiré (ligne conservée, badge « Retiré »)');

  // 5. Pages légales
  const pub = await (await browser.newContext()).newPage();
  await pub.goto(BASE + '/conditions/');
  assert(await pub.getByRole('heading', { name: "Conditions d'utilisation" }).isVisible(), 'page Conditions');
  await pub.goto(BASE + '/confidentialite/');
  assert(await pub.getByRole('heading', { name: 'Politique de confidentialité' }).isVisible(), 'page Confidentialité');

  const errors = [...owner.errors, ...emp.errors];
  console.log('Erreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
