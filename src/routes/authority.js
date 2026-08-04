'use strict';
const express = require('express');
const { resolveAuthorities } = require('../services/authorityService');

const router = express.Router();

/**
 * POST /api/resolve-authorities
 * Body: { city: string, department: string }
 */
router.post('/', async (req, res) => {
  const { city, department } = req.body;

  if (!city || !department) {
    return res.status(400).json({ error: 'city and department are required' });
  }

  console.log(`[Authority] Resolving: city="${city}" dept="${department}"`);

  try {
    const result = await resolveAuthorities(city, department);
    return res.json(result);
  } catch (err) {
    console.error('[Authority] Unexpected error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
