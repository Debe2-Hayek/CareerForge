"use client";

/** The last safety net: the whole layout failed, so this page brings its own styles and needs nothing else. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en"><head><title>CareerForge stopped working</title></head>
    <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#111411", color: "#f2f4ef", fontFamily: "system-ui, sans-serif" }}>
      <main role="alert" style={{ maxWidth: 460, padding: 32, textAlign: "center" }}>
        <h1 style={{ margin: 0, fontSize: 32, letterSpacing: "-.03em" }}>CareerForge stopped working.</h1>
        <p style={{ margin: "14px 0 26px", color: "#b9c0b3", fontSize: 16, lineHeight: 1.6 }}>The fault is ours, not yours. Everything you saved before is still there.</p>
        <button type="button" onClick={reset} style={{ minHeight: 48, padding: "0 26px", border: 0, borderRadius: 99, background: "#c5ed85", color: "#1b2a10", fontSize: 16, fontWeight: 600, cursor: "pointer" }}>Try again</button>
        {error.digest && <p style={{ marginTop: 22, color: "#98a092", fontSize: 13 }}>Error code: {error.digest}</p>}
      </main>
    </body></html>;
}
