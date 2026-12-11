import "server-only";
import QRCode from "qrcode";

/** SVG string for an item's QR label. The payload is the item's opaque qrCode, never personal data. */
export function qrSvg(payload: string): Promise<string> {
  return QRCode.toString(payload, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }); // colour-ok: a printed QR code must be black on white to scan
}
