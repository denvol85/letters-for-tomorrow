import { copyFileSync, cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

// Only Wrangler publishes this copy. Capacitor continues to use the original www/.
const assets = new URL('./www/', import.meta.url);
const output = new URL('./.wrangler/public-site/', import.meta.url);
rmSync(output, { recursive: true, force: true });
cpSync(assets, output, { recursive: true });

// The current web release is separate from the Android build and its packaged www/.
const webapp = new URL('./webapp/', import.meta.url);
cpSync(webapp, output, { recursive: true });
// Workers Builds can override --assets to ./www in its disposable checkout.
if (process.env.WORKERS_CI === '1') cpSync(webapp, assets, { recursive: true });

const verification = '<meta name="google-site-verification" content="GwnyXqT_qpj60nalN3oPkshZ8mM_38Nb7yrZSTIyJUE" />';
const homepage = 'https://letters-for-tomorrow.denise-vollaro1.workers.dev/home';

// Verification must work on the original HTTP response, before any HTML parser repairs it.
// Search Console checks the page at the exact URL prefix, which can be / or /home.
function addMetadata(filename, tags) {
  const page = new URL(filename, output);
  let html = readFileSync(page, 'utf8');

  // The original journal omits optional head and body tags. Make both explicit
  // in Cloudflare's copy so a verifier reading raw HTML sees the same structure.
  if (filename === 'index.html' && !/<head\b/i.test(html)) {
    html = html.replace(/(<html\b[^>]*>)(?=\s*<meta\b)/i, '$1<head>')
      .replace(/<\/style>(?=\s*<main\b)/i, '$&</head><body>')
      .replace(/<\/html>\s*$/i, '</body>$&');
  }
  const charset = '<meta charset="utf-8">';
  if (!html.includes(verification)) {
    html = html.replace(charset, [charset, ...tags].join('\n'));
  }

  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>\s*<body\b/i)?.[1];
  if (!head?.includes(verification) || (html.match(/name="google-site-verification"/g) || []).length !== 1) {
    throw new Error('Expected exactly one verification tag in the explicit head of ' + filename);
  }
  writeFileSync(page, html);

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

// These public pages live outside Capacitor's www directory in the repository.
for (const filename of ['tester.html', 'tester-share.png']) {
  const page = new URL(filename, output);
  copyFileSync(new URL('./site/' + filename, import.meta.url), page);
  if (process.env.WORKERS_CI === '1') {
    copyFileSync(page, new URL(filename, assets));
  }
}
