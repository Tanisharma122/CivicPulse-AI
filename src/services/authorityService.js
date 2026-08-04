'use strict';
const { GoogleGenAI } = require('@google/genai');
const config = require('../config/env');
const fallback = require('../data/authorities.json');

const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

const RESOLVE_PROMPT = `You are a civic authority resolver for Indian cities.
Given a city and department name, return ONLY a valid JSON object (no markdown) matching this schema:
{
  "department_full_name": "<official full name of the department>",
  "x_handles": ["<official X/Twitter handle with @ prefix>"],
  "official_email": "<official complaint email address>"
}
Use real, verifiable official handles and emails. If unsure, use the most commonly known ones.`;

/**
 * Looks up the fallback map (city → department).
 * Falls back to _default → department, then _default → _generic.
 */
function lookupFallback(city, department) {
  const cityKey = city.toLowerCase().trim();
  const deptKey = department.trim();

  const cityMap = fallback[cityKey] || fallback['_default'];
  const entry = cityMap[deptKey] || fallback['_default'][deptKey] || fallback['_default']['_generic'];
  return entry;
}

/**
 * Calls Gemini with Google Search Grounding to resolve authority info.
 * Falls back to authorities.json on any error.
 */
async function resolveAuthorities(city, department) {
  // Always have fallback ready
  const fallbackResult = lookupFallback(city, department);

  try {
    const prompt = `${RESOLVE_PROMPT}\n\nCity: ${city}\nDepartment: ${department}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        responseMimeType: 'application/json',
        tools: [{ googleSearch: {} }],
      },
    });

    const raw = response.text.trim();
    const parsed = JSON.parse(raw);

    // Validate required keys
    const required = ['department_full_name', 'x_handles', 'official_email'];
    const missing = required.filter(k => !parsed[k]);

    if (missing.length) {
      console.warn(`[Authority] AI response missing keys: ${missing.join(', ')} — using fallback`);
      return { ...fallbackResult, _source: 'fallback' };
    }

    return { ...parsed, _source: 'gemini' };
  } catch (err) {
    console.warn(`[Authority] Gemini call failed (${err.message}) — using fallback`);
    return { ...fallbackResult, _source: 'fallback' };
  }
}

module.exports = { resolveAuthorities };
