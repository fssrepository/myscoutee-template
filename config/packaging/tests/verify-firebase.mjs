// Public smoke check for deployments where the operator has activated Firebase.
// The host smoke may fall back to an internal listener. This checks the client URL only.
import assert from 'node:assert/strict';

const base = new URL(process.argv[2] || process.env.VERIFY_DEPLOYMENT_URL);
assert(base.protocol === 'https:' && !base.username && !base.password, 'Supply a public HTTPS URL');
const path = '/api/deployment/configuration';

async function read(suffix) {
  const route = path + suffix;
  const response = await fetch(new URL(route, base), {
    redirect: 'manual', headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(12000)
  });
  assert.equal(response.status, 200, `${route} returned HTTP ${response.status}`);
  if (suffix) assert.match(response.headers.get('cache-control') || '', /(?:^|,)\s*no-store\s*(?:,|$)/i);
  const text = await response.text();
  assert(!/-----BEGIN [^-]*PRIVATE KEY-----/.test(text), 'Private key in public response');
  const data = JSON.parse(text, (key, value) => {
    assert(!['authenticationCredentialEnvelope', 'messagingCredentialEnvelope', 'private_key',
      'client_email', 'firebase'].includes(key), 'Server configuration in public response');
    return value;
  });
  console.log(`${route} HTTP 200`);
  return data;
}

const deployment = await read('');
assert(deployment.firebaseMessagingConfigured === true, 'Expected active Firebase messaging');
const client = await read('/firebase-config');
for (const key of ['apiKey', 'authDomain', 'messagingSenderId', 'appId', 'projectId', 'vapidKey']) {
  assert(typeof client[key] === 'string' && client[key].trim(), `Missing Firebase client field ${key}`);
}
assert(Number.isInteger(client.revision) && client.revision >= 0, 'Invalid Firebase revision');
console.log('Public Firebase startup configuration verified');
