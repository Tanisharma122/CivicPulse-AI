'use strict';
require('dotenv').config();

const config = {
  port:         process.env.PORT || 3000,
  geminiApiKey: process.env.GEMINI_API_KEY,
  smtpHost:     process.env.SMTP_HOST     || 'smtp.gmail.com',
  smtpPort:     parseInt(process.env.SMTP_PORT || '587', 10),
  smtpUser:     process.env.SMTP_USER,
  smtpPass:     process.env.SMTP_PASS,
};

if (!config.geminiApiKey) console.warn('[WARN] GEMINI_API_KEY is not set in .env');
if (!config.smtpUser)     console.warn('[WARN] SMTP_USER is not set — email dispatch disabled');
if (!config.smtpPass)     console.warn('[WARN] SMTP_PASS is not set — email dispatch disabled');

module.exports = config;
