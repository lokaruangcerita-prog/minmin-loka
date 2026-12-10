/**
 * Netlify Serverless Function: /.netlify/functions/sync (diakses via /api/sync)
 * Proxy ke Google Apps Script Web App agar bebas masalah CORS
 * dan mendukung Environment Variable GAS_WEBHOOK_URL di Netlify.
 */
exports.handler = async function (event) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
  };

  const reqHeaders = event.headers || {};
  const headerUrl = reqHeaders['x-gas-url'] || reqHeaders['X-Gas-Url'] || '';
  const webhookUrl = process.env.GAS_WEBHOOK_URL || headerUrl || '';

  // Endpoint cek status konfigurasi server
  if (event.httpMethod === 'GET' && event.queryStringParameters?.check === '1') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        configuredOnServer: Boolean(process.env.GAS_WEBHOOK_URL),
      }),
    };
  }

  if (!webhookUrl || !webhookUrl.startsWith('https://script.google.com/')) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({
        status: 'error',
        message: 'URL Web App Google Apps Script belum diatur.',
      }),
    };
  }

  try {
    if (event.httpMethod === 'GET') {
      const response = await fetch(webhookUrl, { method: 'GET', redirect: 'follow' });
      const text = await response.text();
      return {
        statusCode: 200,
        headers,
        body: text,
      };
    }

    if (event.httpMethod === 'POST') {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: event.body || '{}',
      });
      const text = await response.text();
      return {
        statusCode: 200,
        headers,
        body: text,
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ status: 'error', message: 'Method not allowed' }),
    };
  } catch (error) {
    return {
      statusCode: 502,
      headers,
      body: JSON.stringify({
        status: 'error',
        message: error.message || 'Gagal terhubung ke Google Apps Script.',
      }),
    };
  }
};
