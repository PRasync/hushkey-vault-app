import { create } from "zustand";
import { Share } from "../../types";
import { supabase } from "../supabaseClient";
import ShareEncryptionService from "../services/shareEncryption";
import EncryptionService from "../services/encryption";
import { clearOnLock } from "./clearOnLock";

export interface ShareInfo {
  share_type: "item" | "vault";
  password_protected: boolean;
  password_salt: string;
  one_time_access: boolean;
  expires_at: string | null;
  max_views: number | null;
  view_count: number;
  /** Missing for shares made before 1.1.14 */
  key_check: string | null;
}

export class WrongSharePasswordError extends Error {
  constructor(public attemptsLeft: number) {
    super("Incorrect password");
  }
}

const UNAVAILABLE = "Share not found, expired, or revoked";
const BROKEN_LINK = "Invalid or corrupted share link";
const NO_ANSWER = "Cannot reach the server. Check your connection and try again.";

interface ShareState {
  shares: Share[];
  isLoading: boolean;
}

interface ShareActions {
  createShare: (
    userId: string,
    shareType: "item" | "vault",
    data: any,
    masterKey: Uint8Array,
    options: {
      itemId?: string;
      vaultId?: string;
      shareMethod: "in_app" | "qr" | "url";
      expiresAt?: string;
      maxViews?: number;
      oneTimeAccess?: boolean;
      passwordProtected?: boolean;
      password?: string;
      recipientEmail?: string;
    }
  ) => Promise<{ token: string; key: string }>;
  fetchShares: (userId: string) => Promise<void>;
  revokeShare: (shareId: string) => Promise<void>;
  /** What is needed before a share is opened. Does not use up a view. */
  fetchShareInfo: (token: string, key: string) => Promise<ShareInfo>;
  /** Open the share. The server checks the password and counts the view. */
  openShare: (token: string, key: string, info: ShareInfo, password?: string) => Promise<any>;
  getShareUrl: (shareId: string, masterKey: Uint8Array) => Promise<string>;
}

export const useShareStore = create<ShareState & ShareActions>((set, get) => ({
  shares: [],
  isLoading: false,

  createShare: async (userId, shareType, data, masterKey, options) => {
    const token = await ShareEncryptionService.generateShareToken();
    const shareKey = await ShareEncryptionService.generateShareKey();
    const encryptedData = await ShareEncryptionService.encryptForShare(
      data,
      shareKey
    );

    const shareKeyString = ShareEncryptionService.shareKeyToString(shareKey);

    // Encrypt the share key with user's master key
    const encryptedShareKey = await EncryptionService.encrypt(
      shareKeyString,
      masterKey
    );

    const shareRecord: any = {
      user_id: userId,
      share_type: shareType,
      item_id: options.itemId || null,
      vault_id: options.vaultId || null,
      share_method: options.shareMethod,
      share_token: token,
      encrypted_share_key: encryptedShareKey,
      encrypted_data: encryptedData,
      encryption_key_hint: await ShareEncryptionService.keyCheck(shareKeyString),
      expires_at: options.expiresAt || null,
      max_views: options.maxViews || null,
      one_time_access: options.oneTimeAccess || false,
      password_protected: options.passwordProtected || false,
      recipient_email: options.recipientEmail || null,
      created_at: new Date().toISOString(),
    };

    if (options.password) {
      shareRecord.password_hash = await ShareEncryptionService.hashPassword(
        options.password
      );
    }

    const { error } = await supabase.from("shares").insert(shareRecord);
    if (error) throw error;
    get().fetchShares(userId).catch(console.error); // the numbers on the start page

    return {
      token,
      key: shareKeyString,
    };
  },

  fetchShares: async (userId) => {
    set({ isLoading: true });
    const { data, error } = await supabase
      .from("shares")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    set({
      shares: data.map((s) => ({
        id: s.id,
        userId: s.user_id,
        shareType: s.share_type,
        itemId: s.item_id,
        vaultId: s.vault_id,
        shareMethod: s.share_method,
        shareToken: s.share_token,
        encryptedShareKey: s.encrypted_share_key,
        encryptedData: s.encrypted_data,
        expiresAt: s.expires_at,
        maxViews: s.max_views,
        viewCount: s.view_count,
        oneTimeAccess: s.one_time_access,
        passwordProtected: s.password_protected,
        recipientEmail: s.recipient_email,
        createdAt: s.created_at,
        lastAccessedAt: s.last_accessed_at,
        revoked: s.revoked,
        revokedAt: s.revoked_at,
      })),
      isLoading: false,
    });
  },

  revokeShare: async (shareId) => {
    const { error } = await supabase
      .from("shares")
      .update({
        revoked: true,
        revoked_at: new Date().toISOString(),
      })
      .eq("id", shareId);

    if (error) throw error;

    const { shares } = get();
    set({
      shares: shares.map((s) =>
        s.id === shareId
          ? { ...s, revoked: true, revokedAt: new Date().toISOString() }
          : s
      ),
    });
  },

  fetchShareInfo: async (token, key) => {
    const { data: info, error } = await supabase.rpc("get_share_info", {
      p_token: token,
    });
    if (error) throw new Error(NO_ANSWER);
    if (!info) throw new Error(UNAVAILABLE);
    if (info.key_check && info.key_check !== (await ShareEncryptionService.keyCheck(key))) {
      throw new Error(BROKEN_LINK);
    }
    return info;
  },

  openShare: async (token, key, info, password) => {
    if (info.password_protected && !password) throw new Error("Password required");
    const { data: result, error } = await supabase.rpc("open_share", {
      p_token: token,
      p_proof: info.password_protected
        ? await ShareEncryptionService.passwordProof(password!, info.password_salt)
        : null,
    });
    if (error) throw new Error(NO_ANSWER);
    if (result?.status === "wrong_password") throw new WrongSharePasswordError(result.attempts_left);
    if (result?.status !== "ok") throw new Error(UNAVAILABLE);

    try {
      return await ShareEncryptionService.decryptShare(
        result.encrypted_data,
        ShareEncryptionService.stringToShareKey(key)
      );
    } catch {
      throw new Error(BROKEN_LINK);
    }
  },

  getShareUrl: async (shareId, masterKey) => {
    const { shares } = get();
    const share = shares.find((s) => s.id === shareId);
    if (!share) throw new Error("Share not found");

    // Decrypt the share key using master key
    const shareKeyString = await EncryptionService.decrypt(
      share.encryptedShareKey,
      masterKey
    );

    // Construct the URL
    return `${window.location.origin}/#/share/${share.shareToken}#${shareKeyString}`;
  },
}));

clearOnLock(useShareStore, { shares: [] });
