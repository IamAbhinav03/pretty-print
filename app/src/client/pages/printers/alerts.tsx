import { PixelIcon } from "@client/ui/pixel/icons";
import type { PrinterView } from "@shared/api";

import { alertsOf } from "./words";

/**
 * A red strip when the printer says something is wrong (Bambu's AI spotted spaghetti,
 * the filament ran out, Klipper shut down…). On a card: the first message and how many more.
 * On the printer's page: every message with its code.
 */
export function PrinterAlerts({ printer, compact = false }: { printer: PrinterView; compact?: boolean }) {
  const alerts = alertsOf(printer.live);
  if (!alerts.length) return null;
  const [first, ...rest] = alerts;
  if (compact)
    return (
      <div role="alert" className="flex items-start gap-2 border-t border-rule bg-fail-wash px-5 py-2.5 text-[0.88rem] leading-snug text-fail-deep">
        <PixelIcon name="warning" size={16} className="mt-px flex-none" />
        <span className="line-clamp-2 min-w-0" title={alerts.map((a) => a.words).join("\n")}>
          {first!.words}
          {rest.length > 0 && <span className="font-bold"> +{rest.length} more</span>}
        </span>
      </div>
    );
  return (
    <div role="alert" className="px flex items-start gap-3 bg-fail-wash p-4 [--px-c:color-mix(in_srgb,var(--color-fail)_50%,var(--color-fail-wash))]">
      <PixelIcon name="warning" size={20} className="mt-px flex-none text-fail-deep" />
      <div className="min-w-0 flex-1">
        <div className="font-bold text-fail-deep">{alerts.length === 1 ? "The printer reports a problem" : `The printer reports ${alerts.length} problems`}</div>
        <ul className="m-0 mt-1 list-none p-0">
          {alerts.map((a) => (
            <li key={a.code + a.words} className="mt-1 text-[0.92rem] leading-snug">
              {a.words}
              {a.code && <span className="ml-1.5 font-mono text-[0.78rem] text-quiet">{a.code}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
