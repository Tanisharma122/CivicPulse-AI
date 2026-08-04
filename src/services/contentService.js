'use strict';
const { GoogleGenAI } = require('@google/genai');
const config = require('../config/env');

const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

// ─── Prompt builders ────────────────────────────────────────────────────────

function buildPrompt(vision, authority, location) {
  const handles = authority.x_handles.join(' ');
  const dept    = authority.department_full_name;
  const email   = authority.official_email;

  return `You are a civic communication expert. Generate content for a reported civic issue.

ISSUE DATA:
- Title: ${vision.issue_title}
- Category: ${vision.category}
- Location: ${location}
- Hazard Score: ${vision.hazard_score}/10
- Technical Description: ${vision.technical_description}
- Responsible Department: ${dept} (${vision.department})
- X Handles: ${handles}
- Official Email: ${email}

Generate ONLY a valid JSON object (no markdown) with this exact schema:
{
  "x_post": "<urgent tweet under 280 chars, include handles ${handles}, hashtags like #CivicIssue #${vision.category.replace(/\s+/g, '')}Fix, and hazard score>",
  "linkedin_post": "<3-paragraph professional LinkedIn post: para1=issue description, para2=community impact, para3=call-to-action tagging ${dept}>",
  "email": {
    "subject": "<formal email subject line>",
    "body": "<full HTML email body as a complaint letter to ${dept} at ${email}. Use <p>, <strong>, <ul>, <li> tags. Include: salutation, issue description with location, hazard score, request for immediate action, sender placeholder [Your Name].>"
  },
  "youtube_script": {
    "title": "<YouTube Short title, max 60 chars, with #Shorts>",
    "script": "<30-second spoken script, 3 short punchy paragraphs, conversational tone>",
    "tags": ["#Shorts", "#CivicIssue", "#${vision.category.replace(/\s+/g, '')}"]
  }
}`;
}

// ─── Main function ───────────────────────────────────────────────────────────

/**
 * Generates multi-channel content from vision analysis + authority data.
 * @param {Object} vision    - Output of Phase 1 (visionService)
 * @param {Object} authority - Output of Phase 2 (authorityService)
 * @param {string} location  - Human-readable location string
 * @returns {Promise<Object>} - { x_post, linkedin_post, email, youtube_script }
 */
async function callWithRetry(fn, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try { return await fn(); }
    catch (err) {
      const is429      = err.message && err.message.includes('429');
      const delayMatch = err.message && err.message.match(/"retryDelay":"(\d+)s"/);
      const delaySec   = delayMatch ? parseInt(delayMatch[1]) : 5;
      if (is429 && i < retries - 1) {
        console.warn(`[Gemini] 429 — retrying in ${delaySec}s (attempt ${i+1}/${retries})`);
        await new Promise(r => setTimeout(r, delaySec * 1000));
      } else throw err;
    }
  }
}

async function generateContent(vision, authority, location) {
  const prompt = buildPrompt(vision, authority, location);

  const parsed = await callWithRetry(() =>
    ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: { responseMimeType: 'application/json' },
    }).then(r => JSON.parse(r.text.trim()))
  );

  if (parsed.x_post && parsed.x_post.length > 280) {
    parsed.x_post = parsed.x_post.slice(0, 277) + '...';
  }
  return parsed;
}

module.exports = { generateContent };
