'use strict';
const express  = require('express');
const { dispatch } = require('../services/dispatchService');

const router = express.Router();

/**
 * POST /api/dispatch
 * Body: {
 *   content:    { x_post, linkedin_post, email: { subject, body }, youtube_script },
 *   authority:  { department_full_name, x_handles, official_email },
 *   sender_name?: string   (optional display name on the email)
 * }
 */
router.post('/', async (req, res) => {
  const { content, authority, sender_name } = req.body;

  if (!content || !authority) {
    return res.status(400).json({ error: 'content and authority are required' });
  }
  if (!content.email?.subject || !content.email?.body) {
    return res.status(400).json({ error: 'content.email.subject and content.email.body are required' });
  }
  if (!authority.official_email) {
    return res.status(400).json({ error: 'authority.official_email is required' });
  }

  console.log(`[Dispatch] Starting broadcast → ${authority.official_email}`);

  try {
    const results = await dispatch(content, authority, { senderName: sender_name });

    const allOk = results.email.sent && results.x.sent;

    return res.status(allOk ? 200 : 207).json({
      success: allOk,
      channels: {
        email: {
          checkmark: results.email.sent ? '✔' : '✘',
          ...results.email,
        },
        x: {
          checkmark: results.x.sent ? '✔' : '✘',
          ...results.x,
        },
      },
    });
  } catch (err) {
    console.error('[Dispatch] Fatal error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
