'use strict';
const app = require('./src/app');
const config = require('./src/config/env');

app.listen(config.port, () => {
  console.log(`[CivicPulse AI] Phase 1 running on http://localhost:${config.port}`);
  console.log(`[CivicPulse AI] Health: GET http://localhost:${config.port}/health`);
  console.log(`[CivicPulse AI] Vision: POST http://localhost:${config.port}/api/vision-analyze`);
});
