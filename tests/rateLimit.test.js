'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimit } = require('../middleware/rateLimit');

const mockExchange = (ip) => {
  const req = { ip };
  const res = {
    statusCode: null,
    body: null,
    headers: {},
    set(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextCalled = false;
  const next = () => {
    nextCalled = true;
  };
  return { req, res, next, wasNextCalled: () => nextCalled };
};

test('rate limit permite até ao máximo e depois responde 429', () => {
  const limiter = createRateLimit({ windowMs: 60000, max: 2 });

  for (let i = 0; i < 2; i += 1) {
    const { req, res, next, wasNextCalled } = mockExchange('1.2.3.4');
    limiter(req, res, next);
    assert.equal(wasNextCalled(), true);
  }

  const blocked = mockExchange('1.2.3.4');
  limiter(blocked.req, blocked.res, blocked.next);
  assert.equal(blocked.wasNextCalled(), false);
  assert.equal(blocked.res.statusCode, 429);
  assert.equal(blocked.res.body.code, 'RATE_LIMITED');
  assert.ok(blocked.res.headers['Retry-After']);

  // Outro IP não é afetado.
  const other = mockExchange('5.6.7.8');
  limiter(other.req, other.res, other.next);
  assert.equal(other.wasNextCalled(), true);
});
