"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendAppleTokens = sendAppleTokens;
const node_http2_1 = require("node:http2");
const node_crypto_1 = require("node:crypto");
const cache = new Map();
function providerToken(environment) {
    const prefix = environment === 'sandbox' ? 'APNS_SANDBOX_' : 'APNS_';
    const cachedProviderToken = cache.get(environment);
    const now = Math.floor(Date.now() / 1000);
    if (cachedProviderToken && now - cachedProviderToken.issued < 3000)
        return cachedProviderToken.value;
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const claims = encode({ alg: 'ES256', kid: process.env[prefix + 'KEY_ID'] }) + '.' + encode({ iss: process.env.APNS_TEAM_ID, iat: now });
    const signature = (0, node_crypto_1.sign)('sha256', Buffer.from(claims), { key: process.env[prefix + 'PRIVATE_KEY'].replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' });
    const value = claims + '.' + signature.toString('base64url');
    cache.set(environment, { value, issued: now });
    return value;
}
async function sendAppleTokens(tokens, title, body, environment = 'production') {
    if (!tokens.length)
        return { successCount: 0, failureCount: 0 };
    const bearer = providerToken(environment);
    const client = (0, node_http2_1.connect)(environment === 'sandbox' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com');
    client.on('error', () => client.destroy());
    try {
        const attempts = await Promise.allSettled(tokens.map(token => new Promise((resolve, reject) => {
            const request = client.request({ ':method': 'POST', ':path': '/3/device/' + token,
                authorization: 'bearer ' + bearer, 'apns-topic': 'pro.thesquad.app', 'apns-push-type': 'alert' });
            let status = 0;
            request.on('response', headers => { status = Number(headers[':status']); });
            request.on('error', reject);
            request.on('end', () => status === 200 ? resolve() : reject(new Error('APNs response ' + status)));
            request.setTimeout(10000, () => request.destroy(new Error('APNs timeout')));
            request.resume();
            request.end(JSON.stringify({ aps: { alert: { title, body }, sound: 'default' } }));
        })));
        const failures = attempts.filter(a => a.status === 'rejected').length;
        return { successCount: attempts.length - failures, failureCount: failures };
    }
    finally {
        client.close();
    }
}
//# sourceMappingURL=apple-alerts.js.map