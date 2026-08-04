'use strict';
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const config  = require('./config/env');

const visionRoute    = require('./routes/vision');
const authorityRoute = require('./routes/authority');
const contentRoute   = require('./routes/content');
const dispatchRoute  = require('./routes/dispatch');

const app = express();

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok', phase: 5 }));

// Phase 1
app.use('/api/vision-analyze', visionRoute);

// Phase 2
app.use('/api/resolve-authorities', authorityRoute);

// Phase 3
app.use('/api/generate-content', contentRoute);

// Phase 4
app.use('/api/dispatch', dispatchRoute);

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

module.exports = app;
