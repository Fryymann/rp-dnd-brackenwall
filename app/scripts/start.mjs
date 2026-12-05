// `npm start`: the built app, reachable from this machine only. Left to itself the server
// would listen on every network the laptop is on.
process.env.HOST = '127.0.0.1';
process.env.PORT ||= '4850';
process.env.ORIGIN ||= `http://127.0.0.1:${process.env.PORT}`;
await import('../build/index.js');
