# Local key vault

`createVault()` in [kms.mjs](./kms.mjs) runs in a trusted host such as the
Console or an extension service worker. Both use the same API. Each host has
its own IndexedDB storage and generates its own keys. Changing providers can
therefore change the device fingerprint and access to local ciphertext.

## Authorization boundary

Keep the vault private. The host must authenticate the user, check Bucket
access, bind the application identity to a trusted caller, and authorize each
operation for that app and Bucket. Resolve the scope from the session on every
call. Pass only the allowed functions to the app. Never accept a caller-supplied
scope as proof of permission. Gateway login and access controls remain
authoritative for writes.

An account scope contains the canonical Gateway API base URL in `gateway` and
the signed-in user's `tenantId` and `principalId`. A Bucket scope adds `appId`
and `bucketId`. Each field is a nonempty string. The host must use consistent
identifiers, including the same base URL used by the original Console.

The built-in provider assumes all scripts running at the Console origin are
trusted. Non-extractable keys can still be used by code that can access the
same IndexedDB store. Run untrusted apps in an isolated origin and expose a
restricted session interface. The extension keeps its storage separate and
must enforce permissions on requests arriving through its bridge.

## Signing

- `await vault.publicKey(account)` returns `{ format, public_key, id }` for the
  Ed25519 device key. The fingerprint is `key_` followed by the unpadded
  base64url SHA-256 digest of the raw public key.
- `await vault.signCommit(scope, request, createdAt)` returns a signed client
  commit. The host supplies the author and Bucket through the session scope.
  The request accepts `push_id`, `candidate_root`, `base_revision`, `base_root`,
  `base_commit`, and `message`. For a first push use revision zero and empty or
  absent base identifiers. For later pushes supply both identifiers and a
  positive revision. Use normalized strings and canonical CIDs. An optional
  timestamp accepts a date string or milliseconds since the Unix epoch.

Signing follows the existing Gateway client commit format. The vault exposes
no arbitrary byte signing API. The Console retains its IndexedDB database
`malt-commit-keys`, store `keys`, and uses the key `[gateway, tenantId, principalId]`.
Existing installations get a new device fingerprint on first use.
The private key is non-extractable. When IndexedDB is absent, a vault can
sign with an in-memory identity that lasts for that instance. An IndexedDB
error propagates to the host to prevent a silent identity change.

## Local encryption

- `await vault.encrypt(scope, plaintext)` accepts a `Uint8Array` and returns a
  JSON envelope with `alg` set to `A256GCM`, a random 12-byte `iv`, and
  `ciphertext` including the 16-byte authentication tag. Binary fields use
  unpadded base64url.
- `await vault.decrypt(scope, envelope)` authenticates the envelope and
  returns a `Uint8Array`. Missing keys and invalid ciphertext fail the call.

The AES-256-GCM key is non-extractable. The storage key and additional
authenticated data use the same JSON array, encoded as UTF-8 for Web Crypto.

```js
['MALT local bucket encryption', 'A256GCM', gateway, tenantId, principalId, bucketId]
```

Apps with explicit access to the same Bucket can share ciphertext within one
account and provider. The session layer checks each app's encryption and
decryption permissions independently. Both operations require IndexedDB.

**Keep a recoverable copy of important data.** Clearing site data, removing an
extension, or losing the browser profile can permanently remove access. There
is no server recovery, key export, or cross-device synchronization. This API
is opt-in, uses its own local envelope, and leaves existing Bucket data and
CLI encryption formats unchanged.

Run `node --test kms.test.mjs` to check the signing vectors and local envelope
behavior with Web Crypto and an in-memory IndexedDB test double.
