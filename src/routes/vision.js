'use strict';
const express = require('express');
const multer = require('multer');
const { analyzeImage } = require('../services/visionService');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

/**
 * POST /api/vision-analyze
 * Accepts: multipart/form-data  { image: <file>, location: <string> }
 *       OR application/json     { image_base64: <string>, mime_type: <string>, location: <string> }
 */
router.post('/', upload.single('image'), async (req, res) => {
  try {
    let base64Image, mimeType, location;

    if (req.file) {
      // multipart upload
      base64Image = req.file.buffer.toString('base64');
      mimeType = req.file.mimetype;
      location = req.body.location || 'Unknown location';
    } else {
      // JSON body
      const { image_base64, mime_type, location: loc } = req.body;
      if (!image_base64) return res.status(400).json({ error: 'image_base64 is required' });
      base64Image = image_base64;
      mimeType = mime_type || 'image/jpeg';
      location = loc || 'Unknown location';
    }

    console.log(`[Vision] Analyzing image for location: "${location}"`);
    const result = await analyzeImage(base64Image, mimeType, location);

    // Validate schema keys
    const required = ['category', 'hazard_score', 'issue_title', 'technical_description', 'department'];
    const missing = required.filter(k => result[k] === undefined);
    if (missing.length) {
      return res.status(502).json({ error: 'Incomplete schema from AI', missing, raw: result });
    }

    return res.json(result);
  } catch (err) {
    console.error('[Vision] Error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
