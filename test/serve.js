const http = require('http'),
  fs = require('fs'),
  path = require('path'),
  mime = {
    html: 'text/html',
    js: 'text/javascript',
    css: 'text/css',
    svg: 'image/svg+xml',
    png: 'image/png',
  };
module.exports = (root = path.join(__dirname, '..', 'public')) =>
  new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const f = path.join(root, q.url === '/' ? 'index.html' : q.url.slice(1));
      if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
      r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'text/plain' });
      fs.createReadStream(f).pipe(r);
    });
    s.listen(0, () => ok(s));
  });
