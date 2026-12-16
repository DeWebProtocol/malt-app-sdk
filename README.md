# MALT App SDK

This small JavaScript library is shared by the trusted Console host and MALT
Extension. It provides scoped sessions and commit signing. It has no network
client or dependency on a particular web framework. The separate
`@dewebprotocol/malt` package handles authenticated data structures and WASM.

## Host integration

Choose the provider once per authenticated connection. A built-in host can
inject its own vault functions. A Chromium host can use
`createExtensionProvider()` with the same client calls.

```js
import {createMalt, createProvider, createVault} from './index.mjs'

function createClient(account, authorize) {
  const appId = 'unixfs'
  const provider = createProvider({
    gateway: account.gateway, appId, vault: createVault(), authorize
  })
  return createMalt({...account, appId, provider})
}

async function publish(client, bucketId, push, createdAt) {
  const session = await client.openBucket(bucketId, {access: 'write'})
  try {
    return await session.signCommit(push, createdAt)
  } finally {
    await session.close()
  }
}
```

Supply `gateway` (HTTPS API base or loopback), `tenantId` and `principalId`
from the active login. Bind the application identity to the trusted host.
The authorization callback must check that login, Bucket access and the
grant for this application and Bucket. It may prompt on open. Return
`{revision}` with a nonempty string, changed on every grant replacement,
or deny by throwing or returning null. Public key queries use identity-only
checks. A write grant covers reads. Session tokens are local to one connection,
expire after 15 minutes by default, and stop working after disconnect.

The host owns the provider and calls `client.disconnect()` on logout,
provider switch or teardown. A denied or disconnected provider must never
trigger an implicit fallback. A device signature records provenance. The
Gateway still authenticates and authorizes the request separately.

## Isolation

Only instantiate the host in trusted code. The built-in vault assumes all
code in that origin is trusted. Do not expose it to a third-party page.
A custom transport (such as a dedicated frame) must authenticate its peer
and enforce the scope on its own side. See [types](index.d.ts) for the
request contract and [local vault](kms.md) for storage details.

The extension's web bridge exposes ordinary Bucket signing and an
`openEncrypted(bucketId)` launch action. It denies web encryption and
decryption. The optional local envelope functions are for trusted hosts.
The extension file manager uses its own recoverable format in its own tab.

## Development

Use Node.js 22.12 or later and run `node --test --test-concurrency=1`.
After committing a reviewed revision, run the following from this checkout.

```sh
node scripts/vendor.mjs ../malt-extension/vendor/malt-app-sdk
node scripts/vendor.mjs ../gateway/console/src/vendor/malt-app-sdk
```

Add `--check` to verify the pinned revision and file contents. Use `--dev`
for temporary local testing only. Private consumers build offline from these
snapshots without access to this repository.

Licensed under Apache-2.0.
