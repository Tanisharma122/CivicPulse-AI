'use strict';
const nodemailer = require('nodemailer');
const crypto     = require('crypto');
const https      = require('https');
const config     = require('../config/env');

// ─── Email Dispatcher ────────────────────────────────────────────────────────

function buildTransport() {
  return nodemailer.createTransport({
    host:   config.smtpHost,
    port:   config.smtpPort,
    secure: config.smtpPort === 465,
    auth: { user: config.smtpUser, pass: config.smtpPass },
  });
}

async function dispatchEmail({ to, subject, htmlBody, fromName }) {
  const transporter = buildTransport();
  const info = await transporter.sendMail({
    from:    `"${fromName || 'CivicPulse AI'}" <${config.smtpUser}>`,
    to, subject, html: htmlBody,
  });
  return { message_id: info.messageId, accepted: info.accepted };
}

// ─── OAuth 1.0a helper (pure Node.js crypto — no extra packages) ─────────────

function oauthSign({ method, url, apiKey, apiSecret, accessToken, accessSecret }) {
  const nonce     = crypto.randomBytes(16).toString('hex');
  const timestamp = Math.floor(Date.now() / 1000).toString();

  const params = {
    oauth_consumer_key:     apiKey,
    oauth_nonce:            nonce,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp:        timestamp,
    oauth_token:            accessToken,
    oauth_version:          '1.0',
  };

  // Build base string
  const paramStr = Object.keys(params).sort()
    .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');

  const baseStr = [
    method.toUpperCase(),
    encodeURIComponent(url),
    encodeURIComponent(paramStr),
  ].join('&');

  const signingKey = `${encodeURIComponent(apiSecret)}&${encodeURIComponent(accessSecret)}`;
  const signature  = crypto.createHmac('sha1', signingKey).update(baseStr).digest('base64');

  params.oauth_signature = signature;

  const header = 'OAuth ' + Object.keys(params)
    .map(k => `${encodeURIComponent(k)}="${encodeURIComponent(params[k])}"`)
    .join(', ');

  return header;
}

// ─── X (Twitter) Dispatcher ──────────────────────────────────────────────────
// Uses Twitter API v2 POST /2/tweets with OAuth 1.0a (Read+Write permission).
// Falls back to log mode when credentials are absent.

function httpsPost(url, headers, body) {
  return new Promise((resolve, reject) => {
    const u    = new URL(url);
    const data = JSON.stringify(body);
    const req  = https.request({
      hostname: u.hostname, path: u.pathname,
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
    }, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function dispatchX(postText) {
  const {
    TWITTER_API_KEY, TWITTER_API_SECRET,
    TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET,
  } = process.env;

  const hasCredentials = TWITTER_API_KEY && TWITTER_API_SECRET &&
                         TWITTER_ACCESS_TOKEN && TWITTER_ACCESS_SECRET;

  if (!hasCredentials) {
    console.log('[X Dispatch] Credentials absent — log mode:\n', postText);
    return { mode: 'log', status: 'queued', text: postText,
             note: 'Set TWITTER_* env vars to enable live posting' };
  }

  const url         = 'https://api.twitter.com/2/tweets';
  const authHeader  = oauthSign({
    method: 'POST', url,
    apiKey:        TWITTER_API_KEY,
    apiSecret:     TWITTER_API_SECRET,
    accessToken:   TWITTER_ACCESS_TOKEN,
    accessSecret:  TWITTER_ACCESS_SECRET,
  });

  const { status, body } = await httpsPost(url, { Authorization: authHeader }, { text: postText });

  if (status < 200 || status >= 300) {
    throw new Error(`Twitter API ${status}: ${JSON.stringify(body)}`);
  }

  return { mode: 'live', status: 'posted', tweet_id: body.data?.id, text: postText };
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
