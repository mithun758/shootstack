import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { sniffDocument } from "@/lib/validation/creator";

export const BRIEF_TEXT_MAX = 6000;

/**
 * The words in an uploaded brief. A PDF is read for its text; a picture has none we can read, and nothing here guesses
 * at one. The file type comes from its bytes, never from what the browser says it is.
 */
export async function textOfBrief(file: File): Promise<{ ok: true; text: string } | { ok: false; reason: "image" | "empty" | "unreadable" }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffDocument(bytes);
  if (!kind) return { ok: false, reason: "unreadable" };
  if (kind.type.startsWith("image/")) return { ok: false, reason: "image" };
  try {
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    const t = (Array.isArray(text) ? text.join("\n") : text).replace(/[ \t]+\n/g, "\n").trim().slice(0, BRIEF_TEXT_MAX);
    return t ? { ok: true, text: t } : { ok: false, reason: "empty" };
  } catch {
    return { ok: false, reason: "unreadable" };
  }
}
