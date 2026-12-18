/** A deliberately flawed local website used to verify the checker end-to-end. */
const express = require('express');
const crypto = require('crypto');

function build(port) {
  const app = express();
  const BN = 'আমরা ঢাকা ভিত্তিক একটি সফটওয়্যার কোম্পানি। আমাদের সেবা সম্পর্কে জানতে যোগাযোগ করুন। আমরা ওয়েবসাইট তৈরি করি এবং আপনার ব্যবসাকে অনলাইনে নিয়ে যাই।';
  const page = (title, body, head = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>${head}</head><body>${body}</body></html>`;

  app.get('/', (req, res) => { res.set('Set-Cookie', ['sid=abc123; Path=/', '_ga=GA1.2.111.222; Path=/']); res.send(page('Home - Seed Site',
    `<h1>Welcome</h1><h1>Second heading</h1><p>${BN} ${BN} ${BN} ${BN}</p><p style="color:#bbb">Light grey low contrast text for the audit</p>
<div style="width:600px;background:#eee">Fixed width block</div>
<img src="/img/big.jpg"><img src="/img/small.png" alt="ok" width="10" height="10"><img src="/img/missing.jpg" alt="x" width="1" height="1">
<nav><a href="/contact">Contact</a> <a href="/services">Services</a> <a href="/about">About us</a> <a href="/privacy">Privacy Policy</a>
<a href="/broken-page">Broken</a> <a href="/dup1">Dup one</a> <a href="/dup2">Dup two</a> <a href="/d1">Deep</a> <a href="/login">Log in</a> <a href="/about">Read more</a> <a href="/services">Read more</a> <a href="/privacy">Read more</a> <a href="/noindex-page">Hidden</a> <a href="/redirect-me">Old</a> <a href="http://127.0.0.1:9/dead">External dead</a></nav>
<a class="btn" href="/contact">Get a free quote</a><div id="dup"></div><div id="dup"></div>
<script src="/static/app.js"></script>`,
    `<link rel="stylesheet" href="/static/style.css"><link rel="stylesheet" href="/static/missing.css"><script src="/static/head.js"></script><script src="/static/head.js"></script><script src="/static/jquery-3.4.1.min.js"></script>
<meta name="generator" content="WordPress 6.2.1"><meta name="description" content="first"><meta name="description" content="second">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST"></script>
<link rel="icon" href="/favicon-missing.ico"><meta property="og:image" content="http://localhost:${port}/img/tiny.png"><link rel="alternate" hreflang="english" href="/"><link rel="canonical" href="http://other-domain.example/">
<script type="application/ld+json">{ "@context": "https://schema.org", "@type": "Organization", "name": "Seed", </script>
<script type="application/ld+json">{ "@context": "https://schema.org", "@type": "Product", "name": "Thing" }</script>`)); });
  app.get('/contact', (req, res) => res.send(page('Contact', '<h1>Contact</h1><p>Email: hello@seed.test Phone: +880 1712-345678</p><form><input type="email" name="email"><textarea name="m"></textarea><button>Send</button></form>')));
  app.get('/services', (req, res) => res.send(page('Services', '<h1>Our services</h1><p>Web development and design. Trusted by 200 clients. Testimonials below.</p>')));
  app.get('/about', (req, res) => res.send(page('Services', '<h1>About</h1><p>We started in 2015.</p>')));
  app.get('/privacy', (req, res) => res.send(page('Privacy', '<h1>Privacy Policy</h1>')));
  const LONG = Array.from({ length: 140 }, (_, i) => `word${i % 70}`).join(' ');
  app.get('/dup1', (req, res) => res.send(page('Duplicate one', `<h1>Dup</h1><p>${LONG}</p>`)));
  app.get('/dup2', (req, res) => res.send(page('Duplicate two', `<h1>Dup</h1><p>${LONG}</p>`)));
  app.get('/d1', (req, res) => res.send(page('Deep 1', '<h1>Deep 1</h1><a href="/d2">next</a>')));
  app.get('/d2', (req, res) => res.send(page('Deep 2', '<h1>Deep 2</h1><a href="/d3">next</a>')));
  app.get('/d3', (req, res) => res.send(page('Deep 3', '<h1>Deep 3</h1><a href="/d4">next</a>')));
  app.get('/d4', (req, res) => res.send(page('Deep 4', '<h1>Deep 4</h1><p>The end.</p>')));
  app.get('/img/tiny.png', (req, res) => res.type('png').send(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')));
  app.get('/img/og-missing.png', (req, res) => res.status(404).send('no'));
  app.get('/noindex-page', (req, res) => res.send(page('Hidden', '<h1>Hidden</h1>', '<meta name="robots" content="noindex">')));
  app.get('/orphan', (req, res) => res.send(page('Orphan', '<h1>Orphan</h1>')));
  app.get('/redirect-me', (req, res) => res.redirect(301, '/services'));
  app.get('/robots.txt', (req, res) => res.type('text').send('User-agent: *\nDisallow: /about\nDisallow: /css/\n'));
  app.get('/sitemap.xml', (req, res) => res.type('xml').send(`<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>http://localhost:${port}/</loc></url><url><loc>http://localhost:${port}/contact</loc></url><url><loc>http://localhost:${port}/noindex-page</loc></url>
<url><loc>http://localhost:${port}/redirect-me</loc></url><url><loc>http://localhost:${port}/gone-page</loc></url><url><loc>http://localhost:${port}/orphan</loc></url>
<url><loc>http://elsewhere.example/x</loc></url><url><loc>http://localhost:${port}/search?q=1</loc></url></urlset>`));
  app.get('/img/big.jpg', (req, res) => res.type('jpeg').send(crypto.randomBytes(700 * 1024)));
  app.get('/broken-page', (req, res) => res.status(404).send('gone'));
  app.get('/img/missing.jpg', (req, res) => res.status(404).send('nope'));
  app.get('/img/small.png', (req, res) => res.type('png').send(crypto.randomBytes(2000)));
  app.get('/static/style.css', (req, res) => res.type('css').send('body{margin:0}' + ' '.repeat(3000)));
  app.get('/static/jquery-3.4.1.min.js', (req, res) => res.type('js').send('/* jquery stub */'));
  app.get('/static/head.js', (req, res) => res.type('js').send('var a=1;'));
  app.get('/static/app.js', (req, res) => res.type('js').send("throw new Error('boom from seed app');"));
  app.get('/.env', (req, res) => res.type('text').send('DB_PASSWORD=supersecret\nAPI_KEY=abc123\n'));
  app.get('/uploads/', (req, res) => res.send('<html><head><title>Index of /uploads</title></head><body>files</body></html>'));
  app.get('/static/big.js', (req, res) => res.type('js').send('/*' + 'x'.repeat(1200000) + '*/'));
  app.get('/heavy', (req, res) => res.send('<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>Heavy</title></head><body><h1>Heavy page</h1><script src="/static/big.js"></script></body></html>'));
  app.get('/busy', (req, res) => res.send('<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>Busy page</title></head><body><h1>Busy page</h1><p>Some text.</p><script>setTimeout(function(){var t=Date.now();while(Date.now()-t<400){}},300)</script></body></html>'));
  app.get('/login', (req, res) => res.send(page('Login', '<h1>Log in</h1><form action="/do"><input type="password" name="p"></form><script src="https://cdn.jsdelivr.net/npm/lodash@4.17.21/lodash.min.js"></script>')));
  app.use((req, res) => res.status(200).send('<html><body>Sorry, nothing here</body></html>')); // soft 404 on purpose
  return app;
}

/** A JavaScript-built site (empty server HTML, content created in the browser), like a Vite + React app. */
function buildSpa() {
  const app = express();
  const shell = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SPA Test</title>
<script type="module" crossorigin src="/assets/index-AbCdEf12.js"></script></head><body><div id="root"></div></body></html>`;
  app.get('/assets/index-AbCdEf12.js', (req, res) => res.type('js').send(`
const path = location.pathname;
document.title = 'Page ' + path + ' | SPA Test';
const m = document.createElement('meta'); m.name = 'description'; m.content = 'Description for ' + path; document.head.appendChild(m);
const og = document.createElement('meta'); og.setAttribute('property','og:title'); og.content = 'OG ' + path; document.head.appendChild(og);
const root = document.getElementById('root'); root['__reactContainer$abc'] = {};
root.innerHTML = '<header><nav><a href="/">Home</a> <a href="/about">About us</a> <a href="/contact">Contact</a> <a href="/services">Services</a> <a href="/privacy-policy">Privacy Policy</a></nav></header>' +
 '<main><h1>Heading for ' + path + '</h1><p>This content is created by JavaScript after the page loads. We build websites and software for customers. Trusted by 200 clients, see our testimonials. Email us at hello@spa.test or call +880 1712-345678.</p><a class="btn" href="/contact">Get a free quote</a><form><input type="email" name="email"><textarea name="m"></textarea><button>Send</button></form></main>';
`));
  app.use((req, res) => res.status(200).type('html').send(shell)); // SPA fallback: every URL returns the shell with 200
  return app;
}

/** A site that answers scanners with a bot-protection block page. */
function buildWall() {
  const app = express();
  app.use((req, res) => res.status(403).set('server', 'cloudflare').type('html').send('<html><head><title>Attention Required! | Cloudflare</title></head><body>Sorry, you have been blocked.</body></html>'));
  return app;
}

module.exports = { build, buildSpa, buildWall };
