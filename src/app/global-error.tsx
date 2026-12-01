"use client";

/** Last resort when even the root layout fails: plain styles, no app dependencies. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="it">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#061f24", color: "#fef9f0", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 32 }}>
        <title>Taoleia</title>
        <div style={{ maxWidth: 420 }}>
          <p style={{ fontFamily: "Georgia, serif", fontSize: 40, margin: 0 }}>Taoleia</p>
          <p style={{ fontSize: 20 }}>Qualcosa non è andato come previsto. Riprova tra un istante.</p>
          <p style={{ opacity: 0.7 }}>Something went wrong. Please try again.</p>
          <button type="button" onClick={() => retry()} style={{ marginTop: 16, background: "#e3742e", color: "#fff", border: 0, borderRadius: 999, padding: "12px 24px", fontSize: 16, cursor: "pointer" }}>
            Riprova
          </button>
        </div>
      </body>
    </html>
  );
}
