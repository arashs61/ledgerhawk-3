// @polsia:user-owned — brand identity. Edit freely. `site.ts` re-exports
// siteName/siteDescription; `manifest.ts` + `opengraph-image.tsx` read `brandVisual`.

export const siteName = 'Ledgerhawk';
export const siteDescription =
  'Always-on AI bookkeeping and Monday-morning cash briefs for service businesses. Watches your books, chases slow invoices, and starts every week with a one-page cash brief.';

// PWA + social-share colors. HEX only (the oklch() tokens in globals.css aren't
// readable here) — set to match your brand seed (hawk-eye teal at hue 168).
export const brandVisual = {
  /** PWA browser-UI / status-bar color — brand teal. */
  themeColor: '#0f9d8a',
  /** PWA splash + install background. */
  backgroundColor: '#ffffff',
  /** Social-share (OG/Twitter) image. */
  og: {
    background: '#0a1f1c',
    foreground: '#e8f5f1',
    /** Second line under the site name; '' hides it. */
    tagline: 'The Monday cash brief your books should already have sent you.',
  },
} as const;
