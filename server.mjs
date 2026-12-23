import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const publicRoot = new URL('./docs/', import.meta.url);
const mime = new Map([
  ['/', 'text/html; charset=utf-8'],
  ['/index.html', 'text/html; charset=utf-8'],
  ['/styles.css', 'text/css; charset=utf-8'],
  ...['app', 'analytics', 'demo-data'].map(name => [
    `/${name}.js`, 'text/javascript; charset=utf-8',
  ]),
]);

const port = Number(process.env.PORT ?? 4173);
createServer(async (request, response) => {
  const path = request.url?.split('?')[0];
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  if (!mime.has(path)) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(new URL(path === '/' ? 'index.html' : path.slice(1), publicRoot));
    response.writeHead(200, {
      'Content-Type': mime.get(path),
      'Content-Length': body.length,
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(500).end('Unable to read application file');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`EXPIM: http://127.0.0.1:${port}`);
});
