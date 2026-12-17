// Builds the static fareez.art site from the canvas pages in src/pages.
//
// For each page: rewrite canvas links and image urls, parse the template into a JSON tree, render it
// to HTML with React (so the page works and is readable before any script runs), and write a page
// that hydrates the same tree in the browser with runtime/dc-lite.js.
//
//   npm install && npm run build      → dist/
//   npm run serve                     → http://localhost:4410

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Parser } from 'htmlparser2';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToString } = require('react-dom/server');
const DCLite = require('./runtime/dc-lite.js');

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const ORIGIN = 'https://fareez.art';
const SITE = 'fareez.art';

// Where the Contact and Workshops forms post to: FORM_ENDPOINT if set, else forms/endpoint.txt
// (written by forms/deploy.sh). Without one the forms show an error instead of pretending to send.
const FORM_ENDPOINT = (process.env.FORM_ENDPOINT
  || (fs.existsSync(path.join(ROOT, 'forms/endpoint.txt')) ? fs.readFileSync(path.join(ROOT, 'forms/endpoint.txt'), 'utf8') : '')).trim();

// Canvas file → published file, title and description (descriptions use each page's own intro text).
const PAGES = {
  'Main.dc.html': {
    out: 'index.html', url: '/',
    title: 'Fareez Ahmed — illustrator, author and animator',
    description: "I'm Fareez — an illustrator, author and animator. I make picture books, short films and cartoons that are a little bit silly and a lot warm-hearted.",
  },
  'Work.dc.html': {
    out: 'work.html', url: '/work.html', title: `All the work — ${SITE}`,
    description: 'Illustrations, books, films and cartoons by Fareez Ahmed, newest first.',
  },
  'Books.dc.html': {
    out: 'books.html', url: '/books.html', title: `My books — ${SITE}`,
    description: 'Picture books about kindness, nature and being proud of who you are — plus two books for grown-ups: a memoir about getting healthy and a novel about the worries of modern life.',
  },
  'Book.dc.html': {
    out: 'book.html', url: '/book.html', title: `The Moon Who Couldn't Sleep — ${SITE}`,
    description: 'Every night the Moon watches the whole town fall asleep — everyone except itself. So one night it climbs down to find out how sleeping is done.',
  },
  'Animation.dc.html': {
    out: 'animation.html', url: '/animation.html', title: `Animation — ${SITE}`,
    description: 'Short films, cartoon episodes and book trailers — drawn frame by frame, then brought to life.',
  },
  'Cartoons.dc.html': {
    out: 'cartoons.html', url: '/cartoons.html', title: `Cartoons — ${SITE}`,
    description: 'Reflect Cartoons by Fareez Ahmed: cartoons on news, politics and community, made to get you thinking about the idea inside each one.',
  },
  'Workshops.dc.html': {
    out: 'workshops.html', url: '/workshops.html', title: `Mentoring & workshops — ${SITE}`,
    description: 'One-to-one mentoring for illustrators and first-time authors, and hands-on drawing workshops for schools, libraries, festivals and teams.',
  },
  'Reflections.dc.html': {
    out: 'reflections.html', url: '/reflections.html', title: `Reflections — ${SITE}`,
    description: 'Short reflections on extraordinary people and the films about them: what they did, what it cost, and what you and I could take from it.',
  },
  'About.dc.html': {
    out: 'about.html', url: '/about.html', title: `About Fareez — ${SITE}`,
    description: "Hi, I'm Fareez — an illustrator, author and animator. I've been drawing since I could hold a crayon, and I never stopped.",
  },
  'Contact.dc.html': {
    out: 'contact.html', url: '/contact.html', title: `Contact — ${SITE}`,
    description: 'Got a story that needs pictures? Every project starts with a short chat and a sketch.',
  },
};

// Images uploaded to the canvas, by asset id.
const IMAGES = {
  '83516490756394472e65ab7101820288': 'grandfathers-blessing.jpg',
  'c27367581b15704b9a0315d6cefafe4b': 'im-not-a-koala.jpg',
  'f893330cb4dce6ee8b9e5eff3ac2dab4': 'every-drop-matters.jpg',
  '88a7e52eacddd79d3f80c835fb2d1ade': '30-to-13.jpg',
  '172531b22f352d00598e68a2de2116a6': 'world-of-worries.jpg',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const jsonForScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(new RegExp('\\u2028', 'g'), '\\u2028').replace(new RegExp('\\u2029', 'g'), '\\u2029');

function rewrite(src, file) {
  let s = src;
  // The page-transition loader only runs for links to other pages.
  s = s.split('/\\.dc\\.html$/').join('/(^\\/$|\\.html$)/');
  for (const [name, p] of Object.entries(PAGES)) s = s.split(name).join(p.url);
  s = s.replace(/\/_blob\/([a-f0-9]{32})/g, (m, id) => {
    if (!IMAGES[id]) throw new Error(`${file}: unknown image ${id} — add it to IMAGES and src/images`);
    return `/images/${IMAGES[id]}`;
  });
  const left = s.match(/[A-Za-z]+\.dc\.html/g);
  if (left) throw new Error(`${file}: link to a page that is not built: ${[...new Set(left)].join(', ')}`);
  return s;
}

function parseTemplate(html) {
  const root = { c: [] };
  const stack = [root];
  const parser = new Parser({
    onopentag(name, attrs) {
      const node = { t: name, a: attrs, c: [] };
      stack[stack.length - 1].c.push(node);
      stack.push(node);
    },
    ontext(text) {
      const c = stack[stack.length - 1].c;
      if (typeof c[c.length - 1] === 'string') c[c.length - 1] += text;
      else c.push(text);
    },
    onclosetag() { stack.pop(); },
  }, { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true, decodeEntities: true });
  parser.write(html);
  parser.end();
  const strip = (n) => {
    if (typeof n === 'string') return;
    if (!Object.keys(n.a).length) delete n.a;
    if (!n.c.length) delete n.c; else n.c.forEach(strip);
  };
  root.c.forEach(strip);
  return root.c;
}

function splitPage(src, file) {
  const helmet = src.match(/<helmet>([\s\S]*?)<\/helmet>/);
  const body = src.match(/<\/helmet>([\s\S]*?)<\/x-dc>/);
  const script = src.match(/<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/);
  if (!helmet || !body || !script) throw new Error(`${file}: not a canvas page (helmet, body or script missing)`);
  return { helmet: helmet[1].trim(), body: body[1], script: script[1].trim() };
}

function loadComponent(script, file) {
  try {
    return new Function('DCLogic', `${script}\nreturn Component;`)(DCLite.DCLogic);
  } catch (e) {
    throw new Error(`${file}: page script failed to load: ${e.message}`);
  }
}

function head(meta, helmet) {
  const url = ORIGIN + meta.url;
  return [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(meta.title)}</title>`,
    `<meta name="description" content="${esc(meta.description)}">`,
    `<link rel="canonical" href="${url}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:title" content="${esc(meta.title)}">`,
    `<meta property="og:description" content="${esc(meta.description)}">`,
    `<meta property="og:url" content="${url}">`,
    '<meta name="twitter:card" content="summary">',
    '<meta name="theme-color" content="#FFD43B">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    // Paint the saved colour theme before the page script starts, so dark-mode visitors see no flash.
    `<script>try{var t=localStorage.getItem('fz-theme');if(t&&t!=='bright')document.documentElement.setAttribute('data-fz-theme',t)}catch(e){}</script>`,
    helmet,
    '<link rel="stylesheet" href="/assets/site.css">',
    // Visitor analytics (Umami on analytics.fareez.dev), as on the previous fareez.art.
    '<script defer src="https://analytics.fareez.dev/script.js" data-website-id="95d7e13f-5749-4edc-a724-df39b41f5246"></script>',
  ].join('\n');
}

const THEME_PAINT = `<script>(function(){var t=document.documentElement.getAttribute('data-fz-theme');if(!t)return;var r=document.querySelector('#dc-root > .fz');if(r){r.classList.remove('th-bright');r.classList.add('th-'+t);}})();</script>`;

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) {
    const a = path.join(from, f), b = path.join(to, f);
    if (fs.statSync(a).isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
}

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
  copyDir(path.join(SRC, 'images'), path.join(DIST, 'images'));
  copyDir(path.join(SRC, 'static'), DIST);
  fs.copyFileSync(path.join(ROOT, 'node_modules/react/umd/react.production.min.js'), path.join(DIST, 'assets/react.production.min.js'));
  fs.copyFileSync(path.join(ROOT, 'node_modules/react-dom/umd/react-dom.production.min.js'), path.join(DIST, 'assets/react-dom.production.min.js'));
  fs.copyFileSync(path.join(ROOT, 'runtime/dc-lite.js'), path.join(DIST, 'assets/dc-lite.js'));

  const report = [];
  for (const [file, meta] of Object.entries(PAGES)) {
    const src = rewrite(fs.readFileSync(path.join(SRC, 'pages', file), 'utf8'), file);
    const { helmet, body, script } = splitPage(src, file);
    if (/<script/i.test(body)) throw new Error(`${file}: scripts inside the page body are not supported`);
    const ast = parseTemplate(body);
    const Component = loadComponent(script, file);
    Component.__dcAst = ast;
    let html;
    try {
      html = renderToString(React.createElement(Component, {}));
    } catch (e) {
      throw new Error(`${file}: render failed: ${e.message}`);
    }
    const page = [
      '<!doctype html>',
      '<html lang="en">',
      '<head>', head(meta, helmet), '</head>',
      '<body>',
      `<div id="dc-root">${html}</div>`,
      THEME_PAINT,
      '<script src="/assets/react.production.min.js"></script>',
      '<script src="/assets/react-dom.production.min.js"></script>',
      '<script src="/assets/dc-lite.js"></script>',
      `<script>window.__DC_AST=${jsonForScript(ast)};</script>`,
      '<script src="/assets/site-menu.js"></script>',
      `<script>window.FZ_FORM_ENDPOINT=${jsonForScript(FORM_ENDPOINT)};</script>`,
      '<script src="/assets/site-forms.js"></script>',
      `<script>\nvar DCLogic = DCLite.DCLogic;\n${script}\nDCLite.hydrate(Component, window.__DC_AST, document.getElementById('dc-root'));\n</script>`,
      '</body>',
      '</html>',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(DIST, meta.out), page);
    report.push(`${meta.out.padEnd(16)} ${(page.length / 1024).toFixed(0).padStart(4)} KB`);
  }

  const urls = Object.values(PAGES).map((p) => `  <url><loc>${ORIGIN}${p.url}</loc></url>`).join('\n');
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  console.log(report.join('\n'));
  console.log(FORM_ENDPOINT ? `Forms post to ${FORM_ENDPOINT}` : 'WARNING: no form endpoint set, so the Contact and Workshops forms cannot send (see "The forms" in README.md).');
  console.log(`Built ${report.length} pages into ${path.relative(process.cwd(), DIST) || 'dist'}/`);
}

build();
