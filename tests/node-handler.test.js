import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { asNodeHandler } from '../lib/node-handler.js';

test('asNodeHandler adapts Node req/res to web Request/Response', async () => {
  const handler = asNodeHandler(async (request) => {
    assert.equal(request.method, 'GET');
    assert.equal(new URL(request.url).pathname, '/api/admin');
    assert.equal(new URL(request.url).searchParams.get('action'), 'summary');
    assert.equal(request.headers.get('x-test'), '1');
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });

  const req = new EventEmitter();
  req.method = 'GET';
  req.url = '/api/admin?action=summary';
  req.headers = {
    host: 'example.com',
    'x-forwarded-proto': 'https',
    'x-test': '1',
  };

  const chunks = [];
  const res = {
    statusCode: 0,
    headers: {},
    headersSent: false,
    setHeader(key, value) {
      this.headers[key.toLowerCase()] = value;
    },
    getHeader(key) {
      return this.headers[key.toLowerCase()];
    },
    end(body) {
      chunks.push(body);
      this.headersSent = true;
    },
  };

  await handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString('utf8')), { ok: true });
});
