// Form service for fareez.art.
// Receives the Contact and Workshops forms (posted by src/static/assets/site-forms.js) and emails
// each one through Amazon SES, with Reply-To set to the visitor so a normal reply answers them.
// Runs on AWS Lambda behind a function URL (see template.yaml). dev-server.mjs runs it locally.

const FORMS = {
  contact: {
    subject: 'Commission enquiry',
    page: 'Contact',
    fields: [
      ['name', 'Name'],
      ['email', 'Email'],
      ['kind', 'What are we making?'],
      ['budget', 'Rough budget'],
      ['when', 'When do you need it?'],
      ['message', 'Tell me about it'],
    ],
  },
  workshops: {
    subject: 'Workshop request',
    page: 'Workshops',
    fields: [
      ['name', 'Name'],
      ['email', 'Email'],
      ['kind', 'What are you after?'],
      ['size', 'How many people?'],
      ['when', 'Preferred dates'],
      ['message', 'Anything else?'],
    ],
  },
};

const MAX_LEN = { message: 5000 };
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/;
const MIN_FILL_MS = 2500; // a person takes longer than this to fill in the form

export function createHandler({ send, to, from, origins }) {
  return async (event) => {
    const method = (event.requestContext && event.requestContext.http && event.requestContext.http.method) || event.httpMethod;
    if (method !== 'POST') return reply(405, 'Method not allowed');
    if (!origins.includes(header(event, 'origin'))) return reply(403, 'Origin not allowed');

    let body;
    try {
      const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || '';
      if (raw.length > 20000) return reply(413, 'Message too long');
      body = JSON.parse(raw);
    } catch {
      return reply(400, 'Bad request');
    }
    if (!body || typeof body !== 'object') return reply(400, 'Bad request');
    const form = FORMS[body.form];
    if (!form) return reply(400, 'Unknown form');

    // Spam traps: the hidden "website" field was filled in, or the form was sent faster than a
    // person could. Answer as if it worked so the sender learns nothing.
    if (clean(body.website) || !(Number(body.elapsed) >= MIN_FILL_MS)) return reply(200);

    const v = {};
    for (const [k] of form.fields) v[k] = clean(body[k], MAX_LEN[k] || 200, k === 'message');
    if (!v.name) return reply(400, 'Please add your name');
    if (!EMAIL.test(v.email)) return reply(400, 'Please check your email address');

    const lines = form.fields.map(([k, label]) => (k === 'message' ? `\n${label}:\n${v[k] || '—'}` : `${label}: ${v[k] || '—'}`));
    const text = `${lines.join('\n')}\n\n—\nSent from the ${form.page} page on fareez.art. Reply to this email to answer ${v.name}.\n`;

    try {
      await send({ from, to, replyTo: v.email, subject: `${form.subject} from ${v.name}`, text });
    } catch (err) {
      console.error('Send failed', err && err.name, err && err.message);
      return reply(502, 'Could not send right now');
    }
    console.log('Sent', body.form);
    return reply(200);
  };
}

function clean(x, max = 200, multiline = false) {
  if (typeof x !== 'string' && typeof x !== 'number') return '';
  let s = String(x).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (!multiline) s = s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

function header(event, name) {
  const h = event.headers || {};
  for (const k in h) if (k.toLowerCase() === name) return h[k];
  return '';
}

function reply(statusCode, error) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(statusCode === 200 ? { ok: true } : { ok: false, error }),
  };
}

let ses, SendEmailCommand;
async function sesSend({ from, to, replyTo, subject, text }) {
  if (!ses) {
    const sdk = await import('@aws-sdk/client-sesv2'); // bundled with the Lambda Node.js runtime
    ses = new sdk.SESv2Client({});
    SendEmailCommand = sdk.SendEmailCommand;
  }
  await ses.send(new SendEmailCommand({
    FromEmailAddress: `fareez.art website <${from}>`,
    Destination: { ToAddresses: [to] },
    ReplyToAddresses: [replyTo],
    Content: {
      Simple: {
        Subject: { Data: subject, Charset: 'UTF-8' },
        Body: { Text: { Data: text, Charset: 'UTF-8' } },
      },
    },
  }));
}

export const handler = createHandler({
  send: sesSend,
  to: process.env.TO_ADDRESS,
  from: process.env.FROM_ADDRESS,
  origins: (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
});
