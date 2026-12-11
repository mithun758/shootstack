import { createClient } from "@supabase/supabase-js";

/** Creates the private buckets. Safe to run repeatedly. */
async function main() {
  const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  for (const name of ["item-photos", "id-documents", "condition-photos", "briefs"]) {
    const { error } = await s.storage.createBucket(name, { public: false, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: name === "id-documents" || name === "briefs" ? ["image/jpeg", "image/png", "image/webp", "application/pdf"] : ["image/jpeg", "image/png", "image/webp"] });
    if (error && !/already exists/i.test(error.message)) throw error;
    const { data } = await s.storage.getBucket(name);
    console.log(name, "public:", data?.public);
  }
}
main();
