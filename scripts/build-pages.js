/* Build step for GitHub Pages (run by .github/workflows/deploy.yml, or `node scripts/build-pages.js` locally).
   Webly is one page app, but every public URL gets its own HTML file so Google sees the right title,
   description, canonical and structured data for each page:
     site/tools/index.html, site/tools/<tool>/index.html, site/sites/index.html  (indexable)
     site/dashboard/index.html                                                     (noindex)
   It also rewrites site/sitemap.xml from the same page list (site/pages.js). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SITE = path.join(__dirname, '..', 'site'), HOST = 'https://webly.codelove.in';
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SITE, 'pages.js'), 'utf8'), ctx);
const { ROUTES, byId } = ctx.PAGES;
const base = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const escA = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const today = new Date().toISOString().slice(0, 10);

function page(r, { noindex } = {}) {
  const url = HOST + r.path, t = escA(r.title), d = escA(r.desc);
  let h = base
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${d}">`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${t}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${d}">`)
    .replace(/<meta name="twitter:url" content="[^"]*">/, `<meta name="twitter:url" content="${url}">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${t}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${d}">`);
  if (noindex) h = h.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, nofollow">');
  // Sub pages get their own structured data (the home page's FAQ only belongs on the home page).
  if (r.path !== '/') {
    const crumbs = [{ n: 'Webly', u: HOST + '/' }];
    if (r.tool) crumbs.push({ n: 'Free SEO tools', u: HOST + '/tools/' });
    crumbs.push({ n: r.tool ? byId(r.tool).name : r.title.split(':')[0].split('|')[0].trim(), u: url });
    const graph = [
      { '@type': 'WebPage', '@id': url + '#page', url, name: r.title, description: r.desc, isPartOf: { '@id': HOST + '/#website' }, inLanguage: 'en' },
      { '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.n, item: c.u })) },
    ];
    if (r.tool) {
      const t2 = byId(r.tool);
      graph.push({ '@type': 'WebApplication', name: `${t2.name} by Webly`, url, description: r.desc, applicationCategory: 'BusinessApplication', operatingSystem: 'Any (web browser)', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, featureList: t2.points, publisher: { '@id': 'https://codelove.in/#organization' } });
      graph.push({ '@type': 'FAQPage', mainEntity: faq(t2).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
    }
    if (r.path === '/tools/') graph.push({ '@type': 'ItemList', itemListElement: ROUTES.filter((x) => x.tool).map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: HOST + x.path, name: byId(x.tool).name })) });
    h = h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">\n${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 1)}\n</script>`);
    // Real content in the HTML (crawlers that don't run JavaScript, and AI search, read this); app.js replaces it.
    if (!noindex) h = h.replace('<div id="app"></div>', `<div id="app">${staticBody(r)}</div>`);
  }
  return h;
}

const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function faq(t) {
  return [
    [`Is the ${t.name} free?`, `Yes. The ${t.name} on Webly is completely free. Sign in with your Google account; no credit card and nothing to install.`],
    [`What does the ${t.name} check?`, t.points.join('. ') + '.'],
    [`How do I use the ${t.name}?`, t.steps.map(([a, b], i) => `${i + 1}. ${a}: ${b}`).join(' ')],
    ['Does Webly change anything on my website?', 'No. Webly only reads your pages and, if you connect them, your Google Analytics, Search Console and AdSense data, with read-only access. You can disconnect any time.'],
  ];
}
function staticBody(r) {
  const others = ROUTES.filter((x) => x.tool && x.path !== r.path).map((x) => `<li><a href="${x.path}">${escH(byId(x.tool).name)}</a>: ${escH(x.desc)}</li>`).join('');
  const nav = `<nav class="seo-nav"><a href="/">Webly</a> · <a href="/tools/">Free SEO tools</a> · <a href="/dashboard">Open dashboard</a></nav>`;
  if (r.tool) {
    const t = byId(r.tool);
    return `<article class="seo-pre">${nav}<h1>${escH(t.h1)}</h1><p>${escH(t.intro)}</p>
<h2>What the ${escH(t.name)} checks</h2><ul>${t.points.map((p) => `<li>${escH(p)}</li>`).join('')}</ul>
<h2>How to use it</h2><ol>${t.steps.map(([a, b]) => `<li><b>${escH(a)}</b>: ${escH(b)}</li>`).join('')}</ol>
<h2>Questions</h2>${faq(t).map(([q, a]) => `<h3>${escH(q)}</h3><p>${escH(a)}</p>`).join('')}
<h2>More free tools on Webly</h2><ul>${others}</ul></article>`;
  }
  if (r.path === '/tools/') return `<article class="seo-pre">${nav}<h1>Free SEO tools</h1><p>${escH(r.desc)}</p><ul>${ROUTES.filter((x) => x.tool).map((x) => `<li><a href="${x.path}">${escH(byId(x.tool).name)}</a>: ${escH(x.desc)}</li>`).join('')}</ul></article>`;
  return `<article class="seo-pre">${nav}<h1>${escH(r.title.split('|')[0].trim())}</h1><p>${escH(r.desc)}</p><h2>Free tools</h2><ul>${others}</ul></article>`;
}
const write = (rel, html) => { const f = path.join(SITE, rel, 'index.html'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };

let n = 0;
for (const r of ROUTES) { if (r.path === '/') continue; write(r.path, page(r)); n++; }
write('/dashboard/', page({ path: '/dashboard', title: 'Dashboard · Webly', desc: ROUTES[0].desc }, { noindex: true })); n++;

const urls = [...ROUTES.map((r) => ({ loc: HOST + r.path, p: r.priority, f: r.path === '/' || r.path === '/sites/' ? 'daily' : 'weekly' })), { loc: HOST + '/privacy.html', p: '0.4', f: 'monthly' }, { loc: HOST + '/terms.html', p: '0.4', f: 'monthly' }];
fs.writeFileSync(path.join(SITE, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.f}</changefreq>\n    <priority>${u.p}</priority>\n  </url>`).join('\n')}\n</urlset>\n`);
// llms.txt: a short plain-text map of the site for AI search engines and assistants (llmstxt.org)
fs.writeFileSync(path.join(SITE, 'llms.txt'), `# Webly\n\n> ${ROUTES[0].desc} Made by CodeLove (https://codelove.in). Free, read-only, works in the browser.\n\n## Main pages\n\n${ROUTES.filter((r) => !r.tool).map((r) => `- [${r.title.split('|')[0].trim()}](${HOST}${r.path}): ${r.desc}`).join('\n')}\n\n## Free SEO tools\n\n${ROUTES.filter((r) => r.tool).map((r) => `- [${byId(r.tool).name}](${HOST}${r.path}): ${r.desc}`).join('\n')}\n\n## Optional\n\n- [Privacy](${HOST}/privacy.html)\n- [Terms](${HOST}/terms.html)\n`);
console.log(`build-pages: ${n} pages written, sitemap has ${urls.length} URLs, llms.txt written`);
