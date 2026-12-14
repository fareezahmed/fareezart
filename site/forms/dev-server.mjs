// Runs the form service locally without AWS: messages are printed instead of emailed.
//
//   node forms/dev-server.mjs            → http://localhost:4411
//   FORM_ENDPOINT=http://localhost:4411 npm run build && npm run serve
//
// FAIL=1 makes every send fail, to check the pages' error message.
import http from 'node:http';
import { createHandler } from './index.mjs';

const PORT = Number(process.env.PORT || 4411);
const ORIGIN = process.env.ORIGIN || 'http://localhost:4410';

const handle = createHandler({
  to: 'inbox@example.test',
  from: 'website@fareez.art',
  origins: [ORIGIN],
  send: async (mail) => {
    if (process.env.FAIL) throw new Error('Simulated SES failure');
    console.log(`\n--- To: ${mail.to} | Reply-To: ${mail.replyTo}\nSubject: ${mail.subject}\n\n${mail.text}`);
  },
});

http.createServer((req, res) => {
  const cors = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', async () => {
    const out = await handle({ requestContext: { http: { method: req.method } }, headers: req.headers, body });
    res.writeHead(out.statusCode, { ...out.headers, ...cors });
    res.end(out.body);
  });
}).listen(PORT, () => console.log(`Form service (local, prints instead of emailing) on http://localhost:${PORT}, accepting ${ORIGIN}`));
