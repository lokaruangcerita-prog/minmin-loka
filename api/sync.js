/**
 * Vercel Serverless Function: /api/sync
 * Proxy ke Google Apps Script Web App agar bebas masalah CORS
 * dan mendukung Environment Variable GAS_WEBHOOK_URL di Vercel.
 */
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const webhookUrl = process.env.GAS_WEBHOOK_URL || req.headers['x-gas-url'] || '';

  // Endpoint cek status konfigurasi server
  if (req.method === 'GET' && req.query.check === '1') {
    return res.status(200).json({
      configuredOnServer: Boolean(process.env.GAS_WEBHOOK_URL),
    });
  }

  if (!webhookUrl || !webhookUrl.startsWith('https://script.google.com/')) {
    return res.status(400).json({
      status: 'error',
      message: 'URL Web App Google Apps Script belum diatur.',
    });
  }

  try {
    if (req.method === 'GET') {
      const response = await fetch(webhookUrl, { method: 'GET', redirect: 'follow' });
      const text = await response.text();
      return res.status(200).send(text);
    }

    if (req.method === 'POST') {
      const bodyPayload = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
      const response = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyPayload,
      });
      const text = await response.text();
      return res.status(200).send(text);
    }

    return res.status(405).json({ status: 'error', message: 'Method not allowed' });
  } catch (error) {
    return res.status(502).json({
      status: 'error',
      message: error.message || 'Gagal terhubung ke Google Apps Script.',
    });
  }
}
