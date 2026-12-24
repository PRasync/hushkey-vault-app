/**
 * Biometric unlock with a passkey of this device.
 *
 * The passkey returns a secret (WebAuthn PRF extension) only after a
 * successful fingerprint or face check. That secret opens the vault key, so
 * the check cannot be skipped. Each device has its own passkey.
 */

import DeviceKeys from "./deviceKeys";

export class BiometricCancelledError extends Error {
  constructor() {
    super("Biometric check was cancelled");
    this.name = "BiometricCancelledError";
  }
}

const UNSUPPORTED =
  "This browser or phone cannot protect the vault with biometrics. It needs Chrome on Android, or iOS 18.4 or newer. Please use your PIN.";

const toUserError = (error: any): Error => {
  if (error?.name === "NotAllowedError" || error?.name === "AbortError") {
    return new BiometricCancelledError();
  }
  return error?.name === "NotSupportedError" ? new Error(UNSUPPORTED) : error;
};

export class BiometricService {
  /** False only when it surely cannot work. enable() makes the final check. */
  static async isAvailable(): Promise<boolean> {
    try {
      const api = window.PublicKeyCredential as any;
      if (!api || !navigator.credentials) return false;
      if (!(await api.isUserVerifyingPlatformAuthenticatorAvailable())) return false;
      const capabilities = await api.getClientCapabilities?.();
      return capabilities?.["extension:prf"] !== false;
    } catch {
      return false;
    }
  }

  static async isEnabled(userId: string): Promise<boolean> {
    return !!(await DeviceKeys.getBiometric(userId));
  }

  static async enable(user: { id: string; email: string }, vaultKey: Uint8Array): Promise<void> {
    const prfSalt = crypto.getRandomValues(new Uint8Array(32));
    try {
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: "HushKey Vault", id: window.location.hostname },
          user: {
            id: new TextEncoder().encode(user.id),
            name: user.email,
            displayName: user.email,
          },
          pubKeyCredParams: [
            { alg: -7, type: "public-key" },
            { alg: -257, type: "public-key" },
          ],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
            // A full passkey. Without this, Android makes a simpler key that
            // cannot give a secret.
            residentKey: "required",
            requireResidentKey: true,
          },
          timeout: 60000,
          extensions: { prf: { eval: { first: prfSalt } } } as any,
        },
      })) as PublicKeyCredential;

      const { prf } = credential.getClientExtensionResults() as any;
      const credentialId = new Uint8Array(credential.rawId);
      // Many devices give the secret only at the next check, and some say
      // here that they cannot although they can. So always ask.
      const secret = prf?.results?.first
        ? new Uint8Array(prf.results.first)
        : await this.askSecret(credentialId, prfSalt);
      await DeviceKeys.saveBiometric(user.id, credentialId, prfSalt, secret, vaultKey);
    } catch (error) {
      throw toUserError(error);
    }
  }

  static disable(userId: string): Promise<void> {
    return DeviceKeys.removeBiometric(userId);
  }

  /** Ask for the fingerprint or face, and return the vault key */
  static async unlock(userId: string): Promise<Uint8Array> {
    const record = await DeviceKeys.getBiometric(userId);
    if (!record) throw new Error("Biometric unlock is not set up on this device");
    try {
      const secret = await this.askSecret(record.credentialId, record.prfSalt);
      return await DeviceKeys.openWithBiometric(record, secret);
    } catch (error) {
      throw toUserError(error);
    }
  }

  private static async askSecret(
    credentialId: Uint8Array,
    prfSalt: Uint8Array
  ): Promise<Uint8Array> {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rpId: window.location.hostname,
        allowCredentials: [
          { id: credentialId, type: "public-key", transports: ["internal"] },
        ],
        userVerification: "required",
        timeout: 60000,
        extensions: { prf: { eval: { first: prfSalt } } } as any,
      },
    })) as PublicKeyCredential;
    const first = (assertion.getClientExtensionResults() as any).prf?.results?.first;
    if (!first) throw new Error(UNSUPPORTED);
    return new Uint8Array(first);
  }
}
