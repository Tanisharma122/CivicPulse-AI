'use strict';
const { GoogleGenAI } = require('@google/genai');
const config = require('../config/env');

const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

const VISION_PROMPT = `You are a civic infrastructure analyst. Analyze the provided image and location.
Respond with ONLY a valid JSON object matching this exact schema — no markdown, no extra text:
{
  "category": "<e.g. Road Damage, Waterlogging, Broken Streetlight, Garbage Dump, etc.>",
  "hazard_score": <integer 1-10>,
  "issue_title": "<concise 8-word max title>",
  "technical_description": "<2-3 sentence technical description of the defect and its civic impact>",
  "department": "<responsible government department, e.g. PWD, Municipal Corporation, BESCOM>"
}`;

/**
 * Analyzes a civic issue from a base64 image and location string.
 * @param {string} base64Image - Base64-encoded image (without data URI prefix)
 * @param {string} mimeType    - e.g. "image/jpeg"
 * @param {string} location    - Human-readable location string
 * @returns {Promise<Object>}  - Parsed JSON matching the schema above
 */
async function callWithRetry(fn, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err) {
      const is429 = err.message && err.message.includes('429');
      // Extract retryDelay from error message if present
      const delayMatch = err.message && err.message.match(/"retryDelay":"(\d+)s"/);
      const delaySec   = delayMatch ? parseInt(delayMatch[1]) : 5;

      if (is429 && i < retries - 1) {
        console.warn(`[Gemini] 429 quota hit — retrying in ${delaySec}s (attempt ${i+1}/${retries})`);
        await new Promise(r => setTimeout(r, delaySec * 1000));
      } else {
        throw err;
      }
    }
  }
}

async function analyzeImage(base64Image, mimeType, location) {
  const prompt = `${VISION_PROMPT}\n\nLocation context: ${location}`;

  return callWithRetry(() => ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType, data: base64Image } },
        { text: prompt },
      ],
    }],
    config: { responseMimeType: 'application/json' },
  }).then(r => JSON.parse(r.text.trim())));
}

module.exports = { analyzeImage };
