/** Names that exist only at home or at work. They are never sent anywhere. */
const PRIVATE = /\.(local|localhost|internal|intranet|lan|home|corp|private|test|example|invalid|onion|arpa)$/;

/** @param {string} host */
export const isPublicHost = (host) =>
  host.length <= 253 &&
  /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host) &&
  !PRIVATE.test(host);
