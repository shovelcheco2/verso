import { defineConfig, type Plugin } from 'vitest/config';

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' https://sdk.scdn.co",
  'frame-src https://sdk.scdn.co',
  "style-src 'self'",
  "img-src 'self' data: https://i.scdn.co https://*.scdn.co https://*.spotifycdn.com",
  'connect-src https://accounts.spotify.com https://api.spotify.com https://*.spotify.com wss://*.spotify.com https://lrclib.net',
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
];

const CSP_META = CSP_DIRECTIVES.join('; ');
const CSP_HEADER = [...CSP_DIRECTIVES, "frame-ancestors 'none'"].join('; ');

// CSP só no build de produção: o servidor de dev injeta estilos inline e websocket de HMR.
const cspMeta: Plugin = {
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml(html) {
    return html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP_META}" />`,
    );
  },
};

const local = { host: '127.0.0.1', port: 5173, strictPort: true };

export default defineConfig({
  plugins: [cspMeta],
  server: local,
  preview: {
    ...local,
    headers: {
      'Content-Security-Policy': CSP_HEADER,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
