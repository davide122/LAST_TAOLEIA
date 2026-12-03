import { LEGAL } from "./legal";

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]!);

export function renderOutreachEmail({
  body, token, baseUrl, publicEmail,
}: { body: string; token: string; baseUrl: string; publicEmail: boolean }) {
  const brochure = `${baseUrl}/per-le-attivita`;
  const unsubscribe = `${baseUrl}/disiscrizione/${encodeURIComponent(token)}`;
  const oneClick = `${baseUrl}/api/outreach/disiscrizione/${encodeURIComponent(token)}`;
  const portrait = `${baseUrl}/taoleia-rest-hd.webp`;
  const sender = `${LEGAL.controller} · P. IVA ${LEGAL.vat} · ${LEGAL.address}`;
  const explanation = publicEmail
    ? "Questa è una presentazione una tantum, inviata con il tuo consenso al recapito pubblico dell’attività."
    : "Questa è una presentazione una tantum, inviata con il tuo consenso al recapito dell’attività.";
  const content = body.includes(brochure) ? body : `${body}\n\nScopri la proposta su ${brochure} e rispondimi pure a questa email.`;
  const htmlBody = content.split(/\r?\n\s*\r?\n/).map((paragraph) => {
    const text = paragraph.split(brochure).map(escapeHtml).join(
      `<a href="${escapeHtml(brochure)}" style="color:#ad521a">Scopri la proposta per le attività</a>`,
    );
    return `<p style="margin:0 0 16px">${text.replace(/\r?\n/g, "<br>")}</p>`;
  }).join("");

  return {
    text: `${content}\n\n—\n${sender}\n${explanation}\nDisiscriviti: ${unsubscribe}`,
    html: `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"></head>
<body style="margin:0;background:#fef9f0;color:#082c33;font:16px/1.6 Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:20px">
    <tr><td style="padding:26px 26px 0">
      <img src="${escapeHtml(portrait)}" width="76" height="76" alt="Taoleia" style="display:block;object-fit:cover;border-radius:50%;background:#fef9f0">
    </td></tr>
    <tr><td style="padding:20px 26px 0;overflow-wrap:anywhere">${htmlBody}</td></tr>
    <tr><td style="padding:0 26px 22px;font-size:12px">
      <p style="border-top:1px solid #e8dfd3;padding-top:14px">${escapeHtml(sender)}<br>${escapeHtml(explanation)}</p>
      <a href="${escapeHtml(unsubscribe)}" style="color:#ad521a">Disiscriviti</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`,
    headers: {
      "List-Unsubscribe": `<${oneClick}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
