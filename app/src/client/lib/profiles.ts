/**
 * A printer's own filament and process profiles (shared/profiles.ts), for
 * the printer page. Admins only, like the routes.
 *
 * Not under "printers": that news comes with every printer report (about once
 * a second), which would refetch these all the time. The server says
 * "profiles" when they change; the loaded trays are polled gently instead.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Overrides, PrinterProfiles, ProfileColourView, ProfileKind, ProfileView, ResolvedPreset, StockPresets, SyncInput } from "@shared/profiles";

import { keys, request } from "./api";

export const profileKeys = {
  /** Every printer's: a sync changes several at once. */
  all: ["profiles"] as const,
  of: (code: string) => ["profiles", code] as const,
  /** Stock presets only change with a slicer rebuild: not refetched by news at all. */
  stock: (code: string) => ["stock-presets", code] as const,
  /** A stock preset never changes while the app runs: outside "printers" so live news leaves it be. */
  resolve: (code: string, kind: ProfileKind, base: string) => ["preset-resolve", code, kind, base] as const,
};

const base = (code: string) => `/printers/${encodeURIComponent(code)}/profiles`;

export const usePrinterProfiles = (code: string, enabled = true) =>
  useQuery({
    queryKey: profileKeys.of(code),
    queryFn: () => request<PrinterProfiles>(base(code)),
    enabled,
    // What is loaded changes without any profile changing: look again now and then.
    refetchInterval: (q) => (q.state.data?.reportsFilament ? 15_000 : false),
  });

export const useStockPresets = (code: string, enabled = true) =>
  useQuery({ queryKey: profileKeys.stock(code), queryFn: () => request<StockPresets>(`${base(code)}/stock`), enabled, staleTime: 5 * 60_000 });

export const useResolvedPreset = (code: string, kind: ProfileKind, preset: string, enabled = true) =>
  useQuery({
    queryKey: profileKeys.resolve(code, kind, preset),
    queryFn: () => request<ResolvedPreset>(`${base(code)}/resolve?kind=${kind}&base=${encodeURIComponent(preset)}`),
    enabled: enabled && Boolean(preset),
    staleTime: Infinity,
  });

/** After any change: every printer's lists (synced ones share), and what the plate builder offers. */
function useRefresh() {
  const client = useQueryClient();
  return () => Promise.all([client.invalidateQueries({ queryKey: profileKeys.all }), client.invalidateQueries({ queryKey: keys.printOptions })]);
}

function useProfileChange<In, Out>(code: string, fn: (input: In) => Promise<Out>) {
  const refresh = useRefresh();
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (out) => {
      // The two routes that answer the whole list: show it at once.
      if (out && typeof out === "object" && "printerCode" in out) client.setQueryData(profileKeys.of(code), out);
    },
    onSettled: refresh,
  });
}

export const useAddProfile = (code: string) =>
  useProfileChange(code, (input: { kind: ProfileKind; base: string; name?: string }) => request<ProfileView>(base(code), { method: "POST", json: input }));

export const useDuplicateProfile = (code: string) =>
  useProfileChange(code, ({ id, name }: { id: string; name?: string }) => request<ProfileView>(`${base(code)}/${encodeURIComponent(id)}/duplicate`, { method: "POST", json: { name } }));

export const usePatchProfile = (code: string) =>
  useProfileChange(code, ({ id, ...patch }: { id: string; name?: string; overrides?: Overrides; isDefault?: boolean }) =>
    request<ProfileView>(`${base(code)}/${encodeURIComponent(id)}`, { method: "PATCH", json: patch }),
  );

export const useRemoveProfile = (code: string) =>
  useProfileChange(code, (id: string) => request<{ ok: true }>(`${base(code)}/${encodeURIComponent(id)}`, { method: "DELETE" }));

export const useAddColour = (code: string) =>
  useProfileChange(code, ({ profileId, colourId, overrides }: { profileId: string; colourId: string; overrides?: Overrides }) =>
    request<ProfileColourView>(`${base(code)}/${encodeURIComponent(profileId)}/colours`, { method: "POST", json: { colourId, overrides } }),
  );

export const usePatchColour = (code: string) =>
  useProfileChange(code, ({ id, ...patch }: { id: string; colourId?: string; overrides?: Overrides }) =>
    request<ProfileColourView>(`${base(code)}/colours/${encodeURIComponent(id)}`, { method: "PATCH", json: patch }),
  );

export const useRemoveColour = (code: string) =>
  useProfileChange(code, (id: string) => request<{ ok: true }>(`${base(code)}/colours/${encodeURIComponent(id)}`, { method: "DELETE" }));

export const useSyncProfiles = (code: string) => useProfileChange(code, (input: SyncInput) => request<PrinterProfiles>(`${base(code)}/sync`, { method: "PUT", json: input }));

export const usePickTray = (code: string) =>
  useProfileChange(code, ({ tray, ...pick }: { tray: number } & ({ profileId: string; colourId: string | null } | { clear: true })) =>
    request<PrinterProfiles>(`${base(code)}/trays/${tray}`, { method: "PUT", json: pick }),
  );
