import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Dev only: serve /api/* from the same files Vercel deploys as serverless functions.
function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        Object.assign(process.env, loadEnv('development', process.cwd(), ''));
        const name = req.url.slice(5).split('?')[0];
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.ts`);
          const r: Response = await mod.GET(new Request(`http://localhost${req.url}`));
          res.statusCode = r.status;
          r.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await r.text());
        } catch (e) { res.statusCode = 500; res.end(String(e)); }
      });
    },
  };
}

export default defineConfig({ plugins: [react(), devApi()] });
