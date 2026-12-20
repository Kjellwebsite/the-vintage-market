// Mehrere Seiten (Laden, Teil, Kasse, Danke, Konto, Owner), gemeinsame HTML-Bausteine und das Rust-Backend als Kindprozess.
import { defineConfig, type Plugin } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';

const wurzel = import.meta.dirname;
const BACKEND = 'http://127.0.0.1:4933';

// <!-- baustein:name --> wird durch src/bausteine/name.html ersetzt, in der Entwicklung und im Bau.
function bausteine(): Plugin {
  return {
    name: 'tvm-bausteine',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace(/<!--\s*baustein:([a-z-]+)\s*-->/g, (_, name: string) => readFileSync(resolve(wurzel, 'src/bausteine', `${name}.html`), 'utf8').trimEnd()),
    },
    handleHotUpdate({ file, server }) {
      if (file.includes('/src/bausteine/')) server.ws.send({ type: 'full-reload' });
    },
  };
}

// Entwicklung: /teil/<kennung> zeigt die Teil-Seite, und das Backend läuft mit dem Dev-Server mit.
function backend(): Plugin {
  let kind: ChildProcess | null = null;
  return {
    name: 'tvm-backend',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [pfad, frage] = (req.url ?? '').split('?');
        if (/^\/teil\/[^/.]+\/?$/.test(pfad)) req.url = `/teil/index.html${frage ? `?${frage}` : ''}`;
        else if (/^\/(teil|kasse|konto|danke|owner|rechtliches)$/.test(pfad)) req.url = `${pfad}/${frage ? `?${frage}` : ''}`;
        next();
      });
      const programm = resolve(wurzel, 'server/target/release/tvm-server');
      if (!existsSync(programm)) {
        console.log('\n  Backend fehlt. Einmal bauen: cd server && cargo build --release\n');
        return;
      }
      // PORT ausdrücklich setzen: Die Umgebung des Dev-Servers trägt oft schon dessen eigenen Port
      kind = spawn(programm, [], { cwd: resolve(wurzel, 'server'), stdio: 'inherit', env: { ...process.env, PORT: '4933' } });
      const ende = () => kind?.kill();
      server.httpServer?.once('close', ende);
      process.once('exit', ende);
      process.once('SIGTERM', () => {
        ende();
        process.exit(0);
      });
    },
  };
}

const proxy = { '/api': BACKEND, '/bilder': BACKEND };

export default defineConfig({
  plugins: [bausteine(), backend()],
  server: { proxy },
  preview: { proxy },
  build: {
    rollupOptions: {
      // Im Schaufenster (VITE_SCHAUFENSTER=1, ohne Backend) bleibt das Dashboard draußen
      input: Object.fromEntries(['index', 'teil/index', 'kasse/index', 'danke/index', 'konto/index', ...(process.env.VITE_SCHAUFENSTER === '1' ? [] : ['owner/index']), 'rechtliches/index', '404'].map((s) => [s.replace('/index', ''), resolve(wurzel, `${s}.html`)])),
    },
  },
});
