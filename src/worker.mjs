// The Bear Club & Friends Collective: serves public/ as static assets and handles the contact form's POST /api/inquiry.
// Each inquiry is emailed to INQUIRY_TO from INQUIRY_FROM through the Cloudflare Email Service
// `send_email` binding named EMAIL, with Reply-To set to the visitor so sales can answer directly.

const TOPICS = ['Wholesale or retail inquiry', 'Sunny Pup Tumbler', 'Bandana Dog Tumbler', 'Bear tumblers', 'Something else'];
const LIMITS = { name: 120, company: 160, email: 200, phone: 40, message: 5000 };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/inquiry') return handleInquiry(request, env);
    if (url.pathname === '/api/health') return health(env);
    return env.ASSETS.fetch(request);
  },
};

// Read-only check that the form can send, without sending anything.
function health(env) {
  return json({
    email_binding: !!(env.EMAIL && typeof env.EMAIL.send === 'function'),
    to_set: !!env.INQUIRY_TO,
    from_set: !!env.INQUIRY_FROM,
    test_mode_ready: !!(env.INQUIRY_TEST_TO && env.INQUIRY_TEST_KEY),
  });
}

// Test mode: a request whose X-Test-Key header matches the INQUIRY_TEST_KEY secret is sent to
// INQUIRY_TEST_TO instead of INQUIRY_TO, so the form can be checked without emailing sales.
async function isTest(request, env) {
  const key = request.headers.get('x-test-key') || '';
  if (!key || !env.INQUIRY_TEST_KEY || !env.INQUIRY_TEST_TO) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(key)), crypto.subtle.digest('SHA-256', enc.encode(env.INQUIRY_TEST_KEY))]);
  return crypto.subtle.timingSafeEqual(a, b);
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const oneLine = (s, max) => String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function handleInquiry(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  let d;
  try { d = await request.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
  if (!d || typeof d !== 'object') return json({ ok: false, error: 'bad_json' }, 400);

  // Honeypot: real visitors never fill this in. Pretend success so bots move on.
  if (d.website) return json({ ok: true });

  const f = {
    name: oneLine(d.name, LIMITS.name),
    company: oneLine(d.company, LIMITS.company),
    email: oneLine(d.email, LIMITS.email),
    phone: oneLine(d.phone, LIMITS.phone),
    topic: TOPICS.includes(d.topic) ? d.topic : 'Something else',
    message: String(d.message || '').trim().slice(0, LIMITS.message),
  };
  if (!f.name || !f.message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return json({ ok: false, error: 'invalid' }, 400);

  if (!(env.EMAIL && typeof env.EMAIL.send === 'function' && env.INQUIRY_TO && env.INQUIRY_FROM)) {
    return json({ ok: false, error: 'email_not_configured' }, 503);
  }

  const test = await isTest(request, env);
  // A test key that doesn't match is refused, so a mistyped key never emails sales.
  if (!test && request.headers.get('x-test-key')) return json({ ok: false, error: 'bad_test_key' }, 403);
  const subject = oneLine((test ? '[TEST] ' : '') + 'The Bear Club & Friends Collective inquiry: ' + f.topic, 200);
  const rows = [['Name', f.name], ['Company', f.company], ['Email', f.email], ['Phone', f.phone], ['Topic', f.topic]].filter((r) => r[1]);
  const text = [...rows.map(([k, v]) => k + ': ' + v), '', f.message, '', 'Reply to this email to answer ' + f.name + ' directly.', 'Sent from The Bear Club & Friends Collective website contact form.'].join('\n');
  const html =
    '<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;padding:16px">' +
    '<h1 style="font-size:20px;margin:0 0 12px;color:#1f2a4a">New Bear Club &amp; Friends Collective inquiry</h1>' +
    '<table role="presentation" style="border-collapse:collapse">' +
    rows.map(([k, v]) => '<tr><td style="padding:4px 12px 4px 0;color:#6b6b76;font-size:13px">' + esc(k) + '</td><td style="padding:4px 0;font-size:15px">' + esc(v) + '</td></tr>').join('') +
    '</table><p style="white-space:pre-wrap;font-size:15px;line-height:1.5;border-top:1px solid #e6e6ea;padding-top:12px;margin-top:12px">' + esc(f.message) + '</p>' +
    '<p style="color:#6b6b76;font-size:13px">Reply to this email to answer ' + esc(f.name) + ' directly.</p></div>';

  try {
    await env.EMAIL.send({
      to: (test ? env.INQUIRY_TEST_TO : env.INQUIRY_TO).split(',').map((s) => s.trim()).filter(Boolean),
      from: { email: env.INQUIRY_FROM, name: 'The Bear Club & Friends Collective' },
      replyTo: { email: f.email, name: f.name },
      subject,
      text,
      html,
    });
  } catch (e) {
    console.error('inquiry email failed', e && e.message);
    return json({ ok: false, error: 'send_failed' }, 502);
  }
  return json({ ok: true, test });
}
