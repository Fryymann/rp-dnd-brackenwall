// `npm start`: the built app on this machine only, whatever app/.env says. For the home network
// use the installed service (scripts/install.sh), which runs scripts/serve.mjs with BW_HOST.
process.env.BW_HOST = '127.0.0.1';
process.env.BW_PUBLIC_PORT = '';
await import('./serve.mjs');
