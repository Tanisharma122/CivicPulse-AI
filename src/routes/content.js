'use strict';
const express = require('express');
const { generateContent } = require('../services/contentService');

const router = express.Router();

/**
 * POST /api/generate-content
 * Body: {
 *   vision:    { category, hazard_score, issue_title, technical_description, department },
 *   authority: { department_full_name, x_handles, official_email },
 *   location:  string
 * }
 */
router.post('/', async (req, res) => {
  const { vision, authority, location } = req.body;

  // Input validation
  if (!vision || !authority || !location) {
    return res.status(400).json({ error: 'vision, authority, and location are required' });
  }

  const visionKeys    = ['category', 'hazard_score', 'issue_title', 'technical_description', 'department'];
  const authorityKeys = ['department_full_name', 'x_handles', 'official_email'];

  const missingVision    = visionKeys.filter(k => vision[k] === undefined);
  const missingAuthority = authorityKeys.filter(k => authority[k] === undefined);

  if (missingVision.length || missingAuthority.length) {
    return res.status(400).json({
      error: 'Incomplete input data',
      missing: { vision: missingVision, authority: missingAuthority },
    });
  }

  console.log(`[Content] Generating for: "${vision.issue_title}" @ ${location}`);

  try {
    const result = await generateContent(vision, authority, location);

    // Validate output keys
    const required = ['x_post', 'linkedin_post', 'email', 'youtube_script'];
    const missing  = required.filter(k => !result[k]);
    if (missing.length) {
      return res.status(502).json({ error: 'Incomplete AI output', missing, raw: result });
    }

    return res.json(result);
  } catch (err) {
    console.error('[Content] Error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
