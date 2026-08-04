'use strict';
const nodemailer = require('nodemailer');
const config     = require('../config/env');

// ─── Email Dispatcher ────────────────────────────────────────────────────────

function buildTransport() {
  return nodemailer.createTransport({
    host:   config.smtpHost,
    port:   config.smtpPort,
    secure: config.smtpPort === 465,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPass,
    },
  });
}

async function dispatchEmail({ to, subject, htmlBody, fromName }) {
  const transporter = buildTransport();

  const info = await transporter.sendMail({
    from:    `"${fromName || 'CivicPulse AI'}" <${config.smtpUser}>`,
    to,
    subject,
    html: htmlBody,
  });

  return { message_id: info.messageId, accepted: info.accepted };
}

// ─── X (Twitter) Dispatcher ──────────────────────────────────────────────────
// Real Twitter API v2 posting (needs TWITTER_BEARER_TOKEN + OAuth 1.0a creds).
// Falls back to a structured webhook/log if credentials are absent.

async function dispatchX(postText) {
  const { TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET } = process.env;

  const hasCredentials = TWITTER_API_KEY && TWITTER_API_SECRET &&
                         TWITTER_ACCESS_TOKEN && TWITTER_ACCESS_SECRET;

  if (!hasCredentials) {
    // No credentials — log mode
    console.log('[X Dispatch] Credentials absent. Logging post:\n', postText);
    return {
      mode:   'log',
      status: 'queued',
      text:   postText,
      note:   'Set TWITTER_* env vars to enable live posting',
    };
  }

  // Live post via Twitter API v2
  const { default: OAuth } = await import('oauth-1.0a');
  const crypto = await import('crypto');

  const oauth = new OAuth({
    consumer:         { key: TWITTER_API_KEY, secret: TWITTER_API_SECRET },
    signature_method: 'HMAC-SHA1',
    hash_function(base, key) {
      return crypto.createHmac('sha1', key).update(base).digest('base64');
    },
  });

  const url   = 'https://api.twitter.com/2/tweets';
  const token = { key: TWITTER_ACCESS_TOKEN, secret: TWITTER_ACCESS_SECRET };
  const authHeader = oauth.toHeader(oauth.authorize({ url, method: 'POST' }, token));

  const fetch = (await import('node-fetch')).default;
  const resp  = await fetch(url, {
    method:  'POST',
    headers: { ...authHeader, 'Content-Type': 'application/json' },
    body:    JSON.stringify({ text: postText }),
  });

  const data = await resp.json();
  if (!resp.ok) throw new Error(`Twitter API error: ${JSON.stringify(data)}`);

  return { mode: 'live', status: 'posted', tweet_id: data.data?.id };
}

// ─── Main Dispatcher ─────────────────────────────────────────────────────────

/**
 * Dispatches to email + X and returns a status object.
 * @param {Object} content   - Phase 3 output
 * @param {Object} authority - Phase 2 output
 * @param {Object} opts      - { senderName }
 */
async function dispatch(content, authority, opts = {}) {
  const results = {
    email: { sent: false, detail: null },
    x:     { sent: false, detail: null },
  };

  // ── Email ──
  try {
    const emailResult = await dispatchEmail({
      to:       authority.official_email,
      subject:  content.email.subject,
      htmlBody: content.email.body,
      fromName: opts.senderName || 'CivicPulse AI',
    });
    results.email = { sent: true, detail: emailResult };
    console.log(`[Dispatch] ✔ Email sent to ${authority.official_email}`);
  } catch (err) {
    results.email = { sent: false, detail: err.message };
    console.error(`[Dispatch] ✘ Email failed: ${err.message}`);
  }

  // ── X ──
  try {
    const xResult = await dispatchX(content.x_post);
    results.x = { sent: true, detail: xResult };
    console.log(`[Dispatch] ✔ X post dispatched (mode: ${xResult.mode})`);
  } catch (err) {
    results.x = { sent: false, detail: err.message };
    console.error(`[Dispatch] ✘ X failed: ${err.message}`);
  }

  return results;
}

module.exports = { dispatch };
