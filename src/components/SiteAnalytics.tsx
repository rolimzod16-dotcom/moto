"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

/*
 * Visitor and lead analytics, one file shared by the three sites.
 *
 * - Vercel Web Analytics: cookieless, always on (enable it per project in the Vercel dashboard).
 * - Google Analytics 4 (NEXT_PUBLIC_GA_ID) and Yandex Metrica (NEXT_PUBLIC_YM_ID): loaded only
 *   after the visitor accepts cookies. With neither ID set, nothing extra loads and no banner shows.
 * - Leads: trackLead() after a form succeeds; WhatsApp, email and phone clicks are tracked automatically.
 */

type Gtag = (...args: unknown[]) => void;
type Ym = (id: number, method: string, ...args: unknown[]) => void;
type Va = (event: "event", data: { name: string; data?: Record<string, string> }) => void;

// Read through a local cast instead of `declare global`, so it never clashes with the
// Window types that @vercel/analytics already declares.
function tools() {
  return window as unknown as { gtag?: Gtag; ym?: Ym; va?: Va };
}

const GA_ID = process.env.NEXT_PUBLIC_GA_ID || "";
const YM_ID = Number(process.env.NEXT_PUBLIC_YM_ID || 0);
const CONSENT_EVENT = "site-consent";

export function trackLead(kind: string) {
  if (typeof window === "undefined") return;
  const { gtag, ym, va } = tools();
  gtag?.("event", "generate_lead", { lead_type: kind });
  if (YM_ID) ym?.(YM_ID, "reachGoal", "lead", { kind });
  va?.("event", { name: "lead", data: { kind } });
}

function trackContact(method: string) {
  const { gtag, ym, va } = tools();
  gtag?.("event", "contact_click", { method });
  if (YM_ID) ym?.(YM_ID, "reachGoal", `contact_${method}`);
  va?.("event", { name: "contact_click", data: { method } });
}

/** Call from a cookie banner after the visitor chooses. */
export function announceConsent(value: "all" | "essential") {
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: value }));
}

export function SiteAnalytics({
  consentKey,
  banner,
  loadVercel = true,
}: {
  consentKey: string;
  banner?: { text: string; accept: string; decline: string };
  /** false where the page already renders <Analytics /> from @vercel/analytics. */
  loadVercel?: boolean;
}) {
  const [consent, setConsent] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const tracked = Boolean(GA_ID || YM_ID);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setConsent(localStorage.getItem(consentKey));
      setReady(true);
    }, 0);
    const onConsent = (event: Event) => setConsent((event as CustomEvent<string>).detail);
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(CONSENT_EVENT, onConsent);
    };
  }, [consentKey]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      const href = link?.getAttribute("href") || "";
      if (/wa\.me|whatsapp\.com/i.test(href)) trackContact("whatsapp");
      else if (href.startsWith("mailto:")) trackContact("email");
      else if (href.startsWith("tel:")) trackContact("phone");
      else if (/t\.me\//i.test(href)) trackContact("telegram");
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  function choose(value: "all" | "essential") {
    localStorage.setItem(consentKey, value);
    announceConsent(value);
  }

  const allowed = consent === "all";

  return (
    <>
      {loadVercel && (
        <>
          <Script id="vercel-insights-queue" strategy="afterInteractive">
            {"window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };"}
          </Script>
          <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />
        </>
      )}

      {allowed && GA_ID && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${GA_ID}');`}
          </Script>
        </>
      )}

      {allowed && YM_ID > 0 && (
        <Script id="ym" strategy="afterInteractive">
          {`(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};m[i].l=1*new Date();k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})(window,document,"script","https://mc.yandex.ru/metrika/tag.js","ym");ym(${YM_ID},"init",{clickmap:true,trackLinks:true,accurateTrackBounce:true,webvisor:true});`}
        </Script>
      )}

      {banner && tracked && ready && consent === null && (
        <div
          role="region"
          aria-label="Cookies"
          style={{ position: "fixed", left: 16, right: 16, bottom: 16, zIndex: 60, maxWidth: 560, margin: "0 auto", background: "#fff", color: "#1f2933", borderRadius: 14, boxShadow: "0 10px 30px rgba(0,0,0,.18)", padding: "14px 16px", fontSize: 14, lineHeight: 1.45 }}
        >
          <p style={{ margin: 0 }}>{banner.text}</p>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
            <button type="button" onClick={() => choose("essential")} style={{ padding: "8px 14px", borderRadius: 999, border: "1px solid #cbd2d9", background: "transparent", cursor: "pointer" }}>
              {banner.decline}
            </button>
            <button type="button" onClick={() => choose("all")} style={{ padding: "8px 14px", borderRadius: 999, border: 0, background: "#1f2933", color: "#fff", cursor: "pointer" }}>
              {banner.accept}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
