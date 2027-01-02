import { pathToFileURL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// 링크 미리보기 이미지는 전체 주소가 필요하다. Vercel이 빌드할 때 배포 주소를 알려준다.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', host ? `https://${host}` : '') };

// Vercel 없이 실행할 때 api 폴더의 함수를 대신 불러준다
const serveApi = ({ middlewares, config, httpServer }) => {
  process.env.DATABASE_URL ??= loadEnv('', config.root, '').DATABASE_URL;
  import(pathToFileURL(`${config.root}/server/live.js`).href).then(({ attach }) => attach(httpServer));
  middlewares.use('/api', async (req, res) => {
    const name = new URL(req.url, 'http://x').pathname.slice(1);
    const handler = ['rpc', 'photo', 'cron'].includes(name) && (await import(pathToFileURL(`${config.root}/api/${name}.js`).href))[req.method];
    if (!handler) return res.writeHead(404).end();
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const response = await handler(new Request(`http://${req.headers.host}${req.originalUrl}`, {
      method: req.method, headers: new Headers(Object.entries(req.headers).map(([k, v]) => [k, String(v)])), body: chunks.length ? Buffer.concat(chunks) : undefined,
    }));
    res.writeHead(response.status, Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer()));
  });
};
const localApi = { name: 'local-api', configureServer: serveApi, configurePreviewServer: serveApi };

export default defineConfig({
  plugins: [react(), siteUrl, localApi],
  build: { rolldownOptions: { input: ['index.html', 'forest.html'] } }, // forest.html은 말씀의숲(src/forest)
});
