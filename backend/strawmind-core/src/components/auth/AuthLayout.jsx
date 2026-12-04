import { Logo } from "@/components/sm/logo";

// Hülle der Anmeldeseiten im StrawMind-Look (wie App und Web-Version): Weiß, Pink-Gelb-Schein oben,
// M-Logo, dünne Systemschrift, runde Knöpfe. Die Abläufe der Seiten bleiben unverändert.
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const GLOW = "radial-gradient(42% 90% at 8% 0%, rgba(255,235,0,.42), rgba(255,235,0,0) 70%), radial-gradient(40% 80% at 45% 0%, rgba(255,253,213,.9), rgba(255,253,213,0) 70%), radial-gradient(40% 85% at 92% 0%, rgba(255,105,197,.30), rgba(255,105,197,0) 70%)";

export function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-white px-4 py-10 text-black [&_button]:rounded-full [&_input]:h-12 [&_input]:rounded-[14px] [&_label]:font-light"
      style={{ fontFamily: FONT, fontWeight: 300, WebkitFontSmoothing: "antialiased" }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[320px]" style={{ background: GLOW, WebkitMaskImage: "linear-gradient(#000 35%, transparent)", maskImage: "linear-gradient(#000 35%, transparent)" }} />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo width={150} />
          <p className="mt-3 text-[15px] tracking-[-0.01em] text-black/60" style={{ fontWeight: 300 }}>StrawMind</p>
          <h1 className="mt-4 text-[34px] leading-tight tracking-[-0.02em]" style={{ fontWeight: 200 }}>{title}</h1>
          {subtitle && <p className="mt-2 text-[17px] text-black/60" style={{ fontWeight: 200 }}>{subtitle}</p>}
        </div>
        <div className="rounded-[28px] bg-white p-7 shadow-[0_0_0_0.5px_rgba(0,0,0,0.08),0_12px_36px_rgba(0,0,0,0.08)]">{children}</div>
        {footer && <p className="mt-6 text-center text-sm text-black/60">{footer}</p>}
      </div>
    </div>
  );
}
