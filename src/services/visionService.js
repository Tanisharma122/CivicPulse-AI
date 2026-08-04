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
async function analyzeImage(base64Image, mimeType, location) {
  const prompt = `${VISION_PROMPT}\n\nLocation context: ${location}`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType, data: base64Image } },
          { text: prompt },
        ],
      },
    ],
    config: {
      responseMimeType: 'application/json',
    },
  });

  const raw = response.text.trim();
  return JSON.parse(raw);
}

module.exports = { analyzeImage };
