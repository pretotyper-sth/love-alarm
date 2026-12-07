import { build } from 'vite';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const frontend = fileURLToPath(new URL('../frontend/', import.meta.url));
const outDir = fileURLToPath(new URL('../../love-alarm-web-demo/dist/', import.meta.url));
await mkdir(outDir, { recursive: true });
await build({ configFile: frontend + 'vite.config.js', root: frontend, resolve: { alias: { '@toss/tds-mobile': frontend + 'src/demo/WebControls.jsx' } }, define: { 'import.meta.env.VITE_WEB_DEMO': '"1"' }, build: { outDir, emptyOutDir: true, rollupOptions: { input: { app: frontend + 'index.html', demo: frontend + 'demo.html' } } } });
const html = await readFile(outDir + 'index.html', 'utf8');
await writeFile(outDir + 'index.html', html.replace('<head>', '<head><meta name="robots" content="noindex,nofollow"><script>if(!new URLSearchParams(location.search).has("app"))location.replace("/demo.html")</script>').replace('/vite.svg', '/demo-heart.svg'));

await copyFile(new URL('../../love-alarm-web-demo/vercel.json', import.meta.url), outDir + 'vercel.json');
