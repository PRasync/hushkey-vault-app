import type { Share } from "../../types";

export type ShareStatus = "active" | "expired" | "used" | "revoked";

export function shareStatus(share: Share): ShareStatus {
  // First: the server also stops a one-time link when it is opened
  const limit = share.oneTimeAccess ? 1 : share.maxViews;
  if (limit && (share.viewCount || 0) >= limit) return "used";
  if (share.revoked) return "revoked";
  if (share.expiresAt && new Date(share.expiresAt) <= new Date()) return "expired";
  return "active";
}
