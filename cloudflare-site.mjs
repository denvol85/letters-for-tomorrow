import { copyFileSync, cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

// Only Wrangler publishes this copy. Capacitor continues to use the original www/.
const assets = new URL('./www/', import.meta.url);
const output = new URL('./.wrangler/public-site/', import.meta.url);
rmSync(output, { recursive: true, force: true });
cpSync(assets, output, { recursive: true });

const verification = '<meta name="google-site-verification" content="GwnyXqT_qpj60nalN3oPkshZ8mM_38Nb7yrZSTIyJUE" />';
const homepage = 'https://letters-for-tomorrow.denise-vollaro1.workers.dev/home';

// Both pages declare the charset first in their head (implicit on the journal).
// Search Console checks the page at the exact URL prefix, which can be / or /home.
function addMetadata(filename, tags) {
  const page = new URL(filename, output);
  const html = readFileSync(page, 'utf8');
  if (html.includes(verification)) return;
  const charset = '<meta charset="utf-8">';
  if (!html.includes(charset) || html.includes('name="google-site-verification"')) {
    throw new Error(`Check the verification metadata for ${filename}`);
  }
  writeFileSync(page, html.replace(charset, [charset, ...tags].join('\n')));

  // The dashboard passes --assets=./www, overriding Wrangler's directory.
  // Mirror the metadata only in the disposable Workers Builds checkout.
  if (process.env.WORKERS_CI === '1') {
    copyFileSync(page, new URL(filename, assets));
  }
}

addMetadata('index.html', [verification]);
addMetadata('home.html', [
  verification,
  `<link rel="canonical" href="${homepage}">`,
  '<meta name="description" content="Con Letters for Tomorrow scrivi lettere a mano, aggiungi foto e raccogli i tuoi ricordi in un diario personale da rileggere, regalare o esportare in PDF.">',
]);
