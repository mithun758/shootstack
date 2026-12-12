import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The public catalogue bucket. Pictures of gear only: nothing personal, nothing about a booking. In production it is the
 * Supabase bucket `gear-public`; on a laptop (GEAR_STORAGE=local) files go to public/gear-public/ so no cloud is needed.
 */
const local = () => process.env.GEAR_STORAGE === "local";
let client: SupabaseClient | null = null;
const admin = () => {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Supabase storage is not configured");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
};
const dir = (p: string) => path.join(process.cwd(), "public", "gear-public", p);

export const gearStorage = {
  async put(p: string, body: Uint8Array, contentType: string) {
    if (local()) { await fs.mkdir(path.dirname(dir(p)), { recursive: true }); await fs.writeFile(dir(p), body); return; }
    const { error } = await admin().storage.from("gear-public").upload(p, body, { contentType, upsert: true });
    if (error) throw new Error(`Upload failed: ${error.message}`);
  },
  async remove(paths: string[]) {
    if (!paths.length) return;
    if (local()) { await Promise.all(paths.map((p) => fs.rm(dir(p), { force: true }))); return; }
    const { error } = await admin().storage.from("gear-public").remove(paths);
    if (error) throw new Error(`Delete failed: ${error.message}`);
  },
};
