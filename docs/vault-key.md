# Vault key

How the vault is locked and unlocked. Decided in issue 75.

## The idea

One **vault key** (32 random bytes) encrypts all items, names and files. It is
never stored as it is. Each way to unlock has its own locked copy of it, so
changing a PIN or passphrase never touches the data.

| Copy | Stored | Locked with |
|---|---|---|
| Passphrase | Server, `user_profiles.passphrase_key` | Argon2id (64 MiB, 3 rounds) |
| Recovery code | Server, `user_profiles.recovery_key` | HKDF of a random 125-bit code |
| PIN | This device only (IndexedDB) | Argon2id, then a device key that cannot be exported |
| Biometrics | This device only (IndexedDB) | A secret from the passkey (WebAuthn PRF), given only after the check |

Capital letters and extra spaces in a passphrase are ignored. This rule can
never change: existing passphrases would stop working.

Each lock is tied to the user and its purpose. A copied lock does not open.

The server never gets anything made from the PIN: 6 digits are too few to
protect data that leaks.

## Which screen comes next

`useAuthRedirect` decides this from the account and the device. Nothing else
is remembered, so an interrupted setup continues at the right step.

| Situation | Screen |
|---|---|
| Not signed in | Email and password |
| Server gave no answer, no PIN on this device | Try again (never setup) |
| No vault yet | Setup: name, passphrase, recovery code. Then the vault is saved |
| Vault open, no PIN on this device | Set PIN, offer biometrics, offer samples (new accounts) |
| PIN on this device | PIN or biometrics |
| New device | Passphrase, or recovery code. Then set PIN |
| Opened with the recovery code | New passphrase and code (cannot be skipped), then PIN |
| Account from 1.1.10 or older | PIN, then new passphrase and code (can wait) |

## Auto-lock

The vault locks after the chosen time without activity, also when a phone was
asleep. "Immediately" locks when the app is left. The setup screens have no
timer, so there is time to write things down. Entering the vault after them
checks the time again.

## Accounts from 1.1.10 and older

Their vault key was made from the PIN and a salt on the server. It stays the
vault key, so no data is encrypted again. The move runs in this order:

1. Save the two new copies next to the old data
2. Read them back and open both
3. Only then clear `salt` and `pin_verification`

If any step fails, the PIN still works everywhere, and the user can try again.
The database refuses to clear `salt` before both copies exist.

**Limit:** without the salt, the old key cannot be guessed. Someone who copied
the salt *before* the move could still guess the PIN, and with it the key. For
a new random key: back up, create a new account, import.

## Limits

- After 5 wrong PINs in a row, the server stops the PIN for 15 minutes on all
  devices. The passphrase still works. Offline, only the limit in the browser
  holds, because the PIN must work without internet.
- A PIN protects a device against people, not against someone who can read its
  whole disk and has much computing time.
- Changing the passphrase does not change the vault key.
- Losing the passphrase, the recovery code and every device with a PIN means
  the data is lost. Backups have their own password.

## For developers

- Run `db/009_vault_key.sql` before deploying the app version that uses it.
- Argon2 runs as WebAssembly in a worker. Keep `'wasm-unsafe-eval'` in the
  `script-src` of `vercel.json`, the only place for the security headers.
