import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type { ApiError, JobView, Me, NewJobInput, NewPlateInput, PlateDetail, PlateView, PrintOptions, PrinterView, Role, SendInput, Topic, Upload, Weighed } from "@shared/api";
import type { SettableJobStatus, SettablePlateStatus } from "@shared/status";

/** Where each side starts. */
export const HOME: Record<Role, string> = { user: "/", admin: "/queue" };

/** A failed request. The message is fit to show; `fields` says which box is wrong. */
export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields: Record<string, string> = {},
    public detail?: string,
  ) {
    super(message);
  }
}

export async function request<T>(path: string, init?: { method?: string; json?: unknown; body?: BodyInit; signal?: AbortSignal }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init?.method ?? "GET",
      signal: init?.signal,
      ...(init?.json !== undefined ? { headers: { "content-type": "application/json" }, body: JSON.stringify(init.json) } : { body: init?.body }),
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new RequestError("Could not reach Pretty Print. Check your connection.", 0);
  }
  const data = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!res.ok || data === null) throw new RequestError(data?.error ?? "Something broke on our side. Try again.", res.status, data?.fields, data?.detail);
  return data;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // "Not here" will not change by asking again.
      retry: (count, error) => count < 2 && !(error instanceof RequestError && error.status >= 400 && error.status < 500),
    },
  },
});

/* ---------- live updates ---------- */

/** Listen for changes from the server and refetch what changed. Used once, at the top. */
export function useLiveUpdates() {
  const client = useQueryClient();
  useEffect(() => {
    const source = new EventSource("/api/events");
    let opened = false;
    source.addEventListener("hello", () => {
      // Back after a dropped connection: anything may have changed.
      if (opened) void client.invalidateQueries();
      opened = true;
    });
    source.addEventListener("changed", (event) => {
      for (const topic of (event as MessageEvent<string>).data.split(",") as Topic[]) void client.invalidateQueries({ queryKey: [topic] });
    });
    return () => source.close();
  }, [client]);
}

/* ---------- who ---------- */

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => request<Me>("/me"), staleTime: Infinity });

export function useSwitchRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (role: Role) => request<Me>("/me/role", { method: "PUT", json: { role } }),
    onSuccess: (me) => {
      // The other side sees different things: forget everything but who we are.
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      client.setQueryData(["me"], me);
    },
  });
}

/* ---------- jobs ---------- */

export const useJobs = () => useQuery({ queryKey: ["jobs"], queryFn: () => request<JobView[]>("/jobs") });

/** Send a file with progress. fetch cannot report how much has gone up; XHR can. */
export function uploadFile(file: File, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<Upload> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data: Partial<Upload & ApiError> = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status < 300 && data.path) resolve(data as Upload);
      else reject(new RequestError(data.error ?? "The upload did not work. Try again.", xhr.status));
    };
    xhr.onerror = () => reject(new RequestError("The upload was cut off. Try again.", 0));
    xhr.onabort = () => reject(new DOMException("Upload stopped", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export const weigh = (path: string, filament: string, signal: AbortSignal) => request<Weighed>("/uploads/weigh", { method: "POST", json: { path, filament }, signal });

export function useSendJob() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (job: NewJobInput) => request<JobView>("/jobs", { method: "POST", json: job }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["jobs"] }),
  });
}

/** Set a job's status by hand. Shows at once, and goes back if the server says no. */
export function useJobStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, remarks }: { id: number; status: SettableJobStatus; remarks?: string }) =>
      request<JobView>(`/jobs/${id}/status`, { method: "PATCH", json: { status, remarks } }),
    onMutate: async ({ id, status }) => {
      await client.cancelQueries({ queryKey: ["jobs"] });
      const before = client.getQueryData<JobView[]>(["jobs"]);
      client.setQueryData<JobView[]>(["jobs"], (list) => list?.map((j) => (j.id === id ? { ...j, status } : j)));
      return { before };
    },
    onError: (_error, _input, context) => client.setQueryData(["jobs"], context?.before),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: ["jobs"] }), client.invalidateQueries({ queryKey: ["plates"] })]),
  });
}

export const saveJobPicture = (id: number, png: Blob) => request(`/jobs/${id}/picture`, { method: "PUT", body: png });

/* ---------- plates ---------- */

export const usePlates = () => useQuery({ queryKey: ["plates"], queryFn: () => request<PlateView[]>("/plates") });
export const usePlate = (id: number) => useQuery({ queryKey: ["plates", id], queryFn: () => request<PlateDetail>(`/plates/${id}`) });

export const savePlatePicture = (id: number, png: Blob) => request(`/plates/${id}/picture`, { method: "PUT", body: png });

/** Any change to a plate: the answer is the plate as it is now. */
function usePlateChange<Input>(send: (input: Input) => Promise<PlateDetail>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (plate) => client.setQueryData(["plates", plate.id], plate),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: ["plates"] }), client.invalidateQueries({ queryKey: ["jobs"] })]),
  });
}

export const useMakePlate = () => usePlateChange((plate: NewPlateInput) => request<PlateDetail>("/plates", { method: "POST", json: plate }));
export const usePlateStatus = () => usePlateChange(({ id, status }: { id: number; status: SettablePlateStatus }) => request<PlateDetail>(`/plates/${id}/status`, { method: "PATCH", json: { status } }));
export const useRetryPlate = () => usePlateChange((id: number) => request<PlateDetail>(`/plates/${id}/retry`, { method: "POST" }));
export const useSendPlate = () => usePlateChange(({ id, ...options }: { id: number } & SendInput) => request<PlateDetail>(`/plates/${id}/send`, { method: "POST", json: options }));
export const useControlPlate = () => usePlateChange(({ id, action }: { id: number; action: "pause" | "resume" | "stop" }) => request<PlateDetail>(`/plates/${id}/control`, { method: "POST", json: { action } }));

/* ---------- printers ---------- */

export const usePrinters = () => useQuery({ queryKey: ["printers"], queryFn: () => request<PrinterView[]>("/printers") });
/** Printers with the profiles each can print with. Under its own key: live printer news does not change it. */
export const usePrintOptions = () => useQuery({ queryKey: ["print-options"], queryFn: () => request<PrintOptions>("/printers/options"), staleTime: 5 * 60_000 });

export type PrinterDetails = { host: string; serial: string; /** Empty keeps the saved one. */ accessCode: string; bedType: string };

export function useSavePrinter() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...details }: { id: number } & PrinterDetails) => request<PrinterView>(`/printers/${id}`, { method: "PUT", json: details }),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: ["printers"] }), client.invalidateQueries({ queryKey: ["print-options"] })]),
  });
}

export function useForgetAccessCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => request<PrinterView>(`/printers/${id}/access-code`, { method: "DELETE" }),
    onSettled: () => client.invalidateQueries({ queryKey: ["printers"] }),
  });
}
