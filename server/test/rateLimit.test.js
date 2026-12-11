// separate file because once the limit is hit, every login from this test IP is blocked
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { api, runMigrations, makeUser, PASSWORD } = require('./setup');

let person;

before(async () => {
  await runMigrations();
  person = await makeUser('Target');
});

test('successful logins are not counted', async () => {
  for (let i = 0; i < 12; i++) {
    const res = await api().post('/api/auth/login').send({ email: person.email, password: PASSWORD });
    assert.equal(res.status, 200);
  }
});

test('login is blocked after 10 failed attempts', async () => {
  for (let i = 0; i < 10; i++) {
    const res = await api().post('/api/auth/login').send({ email: person.email, password: 'guess' + i });
    assert.equal(res.status, 401);
  }
  const blocked = await api().post('/api/auth/login').send({ email: person.email, password: PASSWORD });
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.message, /Too many failed attempts/);
});
