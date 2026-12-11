import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** All buckets are private. Files are only ever served through short-lived signed URLs. */
export const BUCKETS = { itemPhotos: "item-photos", idDocuments: "id-documents", conditionPhotos: "condition-photos", briefs: "briefs" } as const;
export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];

export const SIGNED_URL_SECONDS = 300;

export interface StorageService {
  upload(bucket: Bucket, path: string, body: ArrayBuffer | Uint8Array, contentType: string): Promise<void>;
  signedUrls(bucket: Bucket, paths: string[]): Promise<Record<string, string>>;
  remove(bucket: Bucket, paths: string[]): Promise<void>;
}

let client: SupabaseClient | null = null;
function admin(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Supabase storage is not configured");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

export const storage: StorageService = {
  async upload(bucket, path, body, contentType) {
    const { error } = await admin().storage.from(bucket).upload(path, body, { contentType, upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
  },
  async signedUrls(bucket, paths) {
    if (paths.length === 0) return {};
    const { data, error } = await admin().storage.from(bucket).createSignedUrls(paths, SIGNED_URL_SECONDS);
    if (error) throw new Error(`Could not sign URLs: ${error.message}`);
    const out: Record<string, string> = {};
    for (const row of data ?? []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
    return out;
  },
  async remove(bucket, paths) {
    if (paths.length === 0) return;
    const { error } = await admin().storage.from(bucket).remove(paths);
    if (error) throw new Error(`Delete failed: ${error.message}`);
  },
};
