const express = require('express');
const path = require('path');
const http = require('http');
const https = require('https');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(__dirname));

function requestUrl(url, method = 'HEAD', timeoutMs = 12000) {
  return new Promise((resolve) => {
    let parsed;
    try { parsed = new URL(url); } catch { return resolve({ status: 'Unknown', message: 'Invalid URL' }); }
    if (!['http:', 'https:'].includes(parsed.protocol)) return resolve({ status: 'Unknown', message: 'Only http/https supported' });

    const lib = parsed.protocol === 'https:' ? https : http;
    const req = lib.request(parsed, {
      method,
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'Mozilla/5.0 SurveyLiveTracker/1.0',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }, (res) => {
      res.resume();
      resolve({
        httpStatus: res.statusCode,
        finalUrl: url,
        headers: res.headers
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 'Unknown', message: 'Timeout / no response' }); });
    req.on('error', (err) => resolve({ status: 'Broken', message: err.code || err.message }));
    req.end();
  });
}

function classify(result) {
  if (result.status) return result;
  const code = Number(result.httpStatus || 0);
  if (code >= 200 && code < 400) return { status: 'Live', httpStatus: code, message: `HTTP ${code}` };
  if ([401, 403, 405, 429].includes(code)) return { status: 'Unknown', httpStatus: code, message: `Blocked/protected: HTTP ${code}` };
  if (code >= 400) return { status: 'Broken', httpStatus: code, message: `HTTP ${code}` };
  return { status: 'Unknown', httpStatus: code || '', message: 'No clear response' };
}

app.post('/api/check-link', async (req, res) => {
  const url = String(req.body?.url || '').trim();
  if (!url) return res.status(400).json({ status: 'Unknown', message: 'Missing URL' });

  let result = await requestUrl(url, 'HEAD');
  let classified = classify(result);

  // Some survey websites block HEAD but open normally with GET.
  if (classified.status !== 'Live' && [403, 405, 429, 'HPE_INVALID_METHOD'].includes(result.httpStatus || result.message)) {
    result = await requestUrl(url, 'GET');
    classified = classify(result);
  }

  res.json({ url, ...classified, checkedAt: new Date().toISOString() });
});

app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

app.listen(PORT, () => {
  console.log(`Survey Live Tracker running at http://localhost:${PORT}`);
});
