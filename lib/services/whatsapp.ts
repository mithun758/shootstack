import "server-only";
import { maskPhone } from "@/lib/validation/creator";

export interface WhatsAppMessage { to: string; title: string; body: string; link: string }
export interface WhatsAppChannel { readonly name: string; send(m: WhatsAppMessage): Promise<void> }

export class WhatsAppError extends Error {
  constructor(message: string, public status?: number) { super(message); this.name = "WhatsAppError"; }
}

declare global { var __whatsappDev: WhatsAppMessage[] | undefined }

/** Development: logs the message instead of sending it. The number is masked, as it is everywhere. */
export class ConsoleWhatsApp implements WhatsAppChannel {
  readonly name = "console";
  async send(m: WhatsAppMessage) {
    const masked = maskPhone(m.to);
    console.info(`[whatsapp:dev] to ${masked} | ${m.title} | ${m.body}`);
    const log = (globalThis.__whatsappDev ??= []);
    log.push({ ...m, to: masked });
    if (log.length > 200) log.shift(); // a window for tests and debugging, never unbounded
  }
}

export interface MetaConfig { phoneNumberId: string; accessToken: string; templateName: string; languageCode?: string; apiVersion?: string; fetchImpl?: typeof fetch }

/**
 * WhatsApp Business Cloud API. A business may start a conversation only with an approved template, so every message
 * is sent through one generic template with two text variables (the title and the body) and a link in the body.
 * The template has to exist and be approved in Meta Business Manager before this can send anything.
 */
export class MetaCloudWhatsApp implements WhatsAppChannel {
  readonly name = "meta";
  constructor(private cfg: MetaConfig) {}

  async send(m: WhatsAppMessage) {
    const f = this.cfg.fetchImpl ?? fetch;
    // Template variables may not contain new lines, tabs or runs of spaces.
    const clean = (t: string) => t.replace(/\s+/g, " ").trim();
    const res = await f(`https://graph.facebook.com/${this.cfg.apiVersion ?? "v21.0"}/${encodeURIComponent(this.cfg.phoneNumberId)}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.cfg.accessToken}` },
      body: JSON.stringify({
        messaging_product: "whatsapp", to: m.to.replace(/^\+/, ""), type: "template",
        template: { name: this.cfg.templateName, language: { code: this.cfg.languageCode ?? "en_GB" }, components: [{ type: "body", parameters: [{ type: "text", text: clean(m.title) }, { type: "text", text: clean(`${m.body} ${m.link}`) }] }] },
      }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => { throw new WhatsAppError("Could not reach WhatsApp."); });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      throw new WhatsAppError(j.error?.message ?? "WhatsApp did not accept the message.", res.status); // their message, never our token
    }
  }
}

class Unconfigured implements WhatsAppChannel {
  readonly name = "unconfigured";
  async send(): Promise<void> { throw new WhatsAppError("WhatsApp is not configured."); }
}

let override: WhatsAppChannel | null = null;
/** For tests: swap the channel. Pass null to go back to the configured one. */
export const setWhatsAppChannel = (c: WhatsAppChannel | null) => { override = c; };

export function getWhatsApp(): WhatsAppChannel {
  if (override) return override;
  const { WHATSAPP_PHONE_NUMBER_ID: id, WHATSAPP_ACCESS_TOKEN: token, WHATSAPP_TEMPLATE_NAME: tpl, WHATSAPP_PROVIDER: chosen } = process.env;
  const wantsMeta = chosen === "meta" || (!chosen && process.env.NODE_ENV === "production");
  if (wantsMeta) return id && token && tpl ? new MetaCloudWhatsApp({ phoneNumberId: id, accessToken: token, templateName: tpl }) : new Unconfigured();
  return new ConsoleWhatsApp();
}
