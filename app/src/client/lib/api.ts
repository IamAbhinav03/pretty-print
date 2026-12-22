/**
 * Every call the screens make to the server, typed against shared/api.ts.
 *
 * Query keys start with the live-update topic they belong to ("jobs",
 * "plates", "printers", "queue"), so one "changed" event refetches all of
 * them. A 401 anywhere sends the browser to /sign-in.
 */
import { keepPreviousData, QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type {
  Account,
  ApiError,
  ControlInput,
  JobPage,
  JobQuery,
  JobUpdate,
  JobView,
  Me,
  MeInput,
  NewJobInput,
  NewPlatesInput,
  PartRejection,
  PartUpdate,
  PlateDetail,
  PlateUpdate,
  PlateView,
  PrinterInput,
  PrinterView,
  PrintOptions,
  QueueView,
  SendInput,
  SlicingView,
  Topic,
  Upload,
  Weighed,
} from "@shared/api";
import type { PlateStatus, SettablePlateStatus } from "@shared/status";

export const SIGN_IN_PATH = "/sign-in";

/** A failed request. The message is fit to show; `fields` says which box is wrong (keys like "parts.1.colourName"). */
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

/** Off to the sign-in page, remembering where we were. Once: several 401s at once go together. */
let leaving = false;
function goSignIn() {
  if (leaving || typeof window === "undefined" || window.location.pathname === SIGN_IN_PATH) return;
  leaving = true;
  const next = window.location.pathname + window.location.search;
  window.location.assign(`${SIGN_IN_PATH}${next && next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`);
}

type Init = { method?: string; json?: unknown; body?: BodyInit; signal?: AbortSignal };

export async function request<T>(path: string, init?: Init): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init?.method ?? "GET",
      signal: init?.signal,
      credentials: "same-origin",
      ...(init?.json !== undefined ? { headers: { "content-type": "application/json" }, body: JSON.stringify(init.json) } : { body: init?.body }),
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new RequestError("Could not reach Pretty Print. Check your connection.", 0);
  }
  const data = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (res.status === 401) {
    goSignIn();
    throw new RequestError(data?.error ?? "Sign in first.", 401);
  }
  if (!res.ok || data === null) throw new RequestError(data?.error ?? "Something broke on our side. Try again.", res.status, data?.fields, data?.detail);
  return data;
}

/** "?a=1&b=x" from the values that are set, or "". */
function search(params: Record<string, string | number | boolean | undefined | null>) {
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") out.set(key, String(value));
  const text = out.toString();
  return text ? `?${text}` : "";
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // "Not here" or "not allowed" will not change by asking again.
      retry: (count, error) => count < 2 && !(error instanceof RequestError && error.status >= 400 && error.status < 500),
    },
  },
});

/* ---------- query keys ---------- */

export type PlateFilter = { status?: PlateStatus; includeCancelled?: boolean };

export const keys = {
  me: ["me"] as const,
  accounts: ["accounts"] as const,
  queue: ["queue"] as const,
  jobs: (query: JobQuery = {}) => ["jobs", "list", query] as const,
  job: (code: string) => ["jobs", "one", code] as const,
  plates: (filter: PlateFilter = {}) => ["plates", "list", filter] as const,
  plate: (code: string) => ["plates", "one", code] as const,
  printers: ["printers"] as const,
  printOptions: ["print-options"] as const,
};

/* ---------- live updates ---------- */

/** Listen for changes from the server and refetch what changed. Used once, at the top, when signed in. */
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

/* ---------- signing in, and who ---------- */

/** Who is signed in. Fails with a 401 (and goes to /sign-in) when nobody is. */
export const useMe = (options: { enabled?: boolean } = {}) =>
  useQuery({ queryKey: keys.me, queryFn: () => request<Me>("/me"), staleTime: Infinity, retry: false, enabled: options.enabled });

/** The test accounts to pick from on the sign-in page. Needs no sign-in. */
export const useAccounts = () => useQuery({ queryKey: keys.accounts, queryFn: () => request<Account[]>("/accounts"), staleTime: 60_000 });

export function useSignIn() {
  const client = useQueryClient();
  return useMutation({
    /** `user` is an account's id or code. */
    mutationFn: (user: string) => request<Me>("/session", { method: "POST", json: { user } }),
    onSuccess: (me) => {
      // Someone else may have been signed in: forget what they saw.
      client.clear();
      client.setQueryData(keys.me, me);
      leaving = false;
    },
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request<{ ok: true }>("/session", { method: "DELETE" }),
    onSettled: () => {
      client.clear();
      if (typeof window !== "undefined") window.location.assign(SIGN_IN_PATH);
    },
  });
}

/** Change your own settings (the buddy that walks around the page). Shows at once. */
export function useUpdateMe() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: MeInput) => request<Me>("/me", { method: "PATCH", json: input }),
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: keys.me });
      const before = client.getQueryData<Me>(keys.me);
      if (before) client.setQueryData<Me>(keys.me, { ...before, ...input });
      return { before };
    },
    onError: (_error, _input, context) => {
      if (context?.before) client.setQueryData(keys.me, context.before);
    },
    onSuccess: (me) => client.setQueryData(keys.me, me),
  });
}

/* ---------- the queue ---------- */

export const useQueue = () => useQuery({ queryKey: keys.queue, queryFn: () => request<QueueView>("/queue") });

/* ---------- jobs ---------- */

/** A page of jobs. Members only ever get their own; admins pass scope "all". Keeps the last page on screen while the next loads. */
export const useJobs = (query: JobQuery = {}, options: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: keys.jobs(query),
    queryFn: ({ signal }) => request<JobPage>(`/jobs${search({ ...query })}`, { signal }),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });

export const useJob = (code: string | null | undefined) =>
  useQuery({ queryKey: keys.job(code ?? ""), queryFn: () => request<JobView>(`/jobs/${encodeURIComponent(code!)}`), enabled: Boolean(code) });

/** After a job changes, everything that shows jobs is out of date. */
function useJobChange<Input>(send: (input: Input) => Promise<JobView>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (job) => client.setQueryData(keys.job(job.code), job),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["jobs"] }),
        client.invalidateQueries({ queryKey: keys.queue }),
        client.invalidateQueries({ queryKey: ["plates"] }),
      ]),
  });
}

export const useCreateJob = () => useJobChange((job: NewJobInput) => request<JobView>("/jobs", { method: "POST", json: job }));

/**
 * Change a job's state. Owners may only withdraw, and only while none of it
 * is on a plate; admins may set any state ("sent_back" needs remarks).
 */
export const useUpdateJob = () =>
  useJobChange(({ code, ...update }: { code: string } & JobUpdate) => request<JobView>(`/jobs/${encodeURIComponent(code)}`, { method: "PATCH", json: update }));

/** Admins: change one part's quantity, material or colour. `n` is the part's number in its job (J-XXXXX-n). */
export const useUpdatePart = () =>
  useJobChange(({ code, n, ...update }: { code: string; n: number } & PartUpdate) =>
    request<JobView>(`/jobs/${encodeURIComponent(code)}/parts/${n}`, { method: "PATCH", json: update }),
  );

/** Admins: reject one file of a job, with words for its owner. Rejecting the last one rejects the job. */
export const useRejectPart = () =>
  useJobChange(({ code, n, reason }: { code: string; n: number } & PartRejection) =>
    request<JobView>(`/jobs/${encodeURIComponent(code)}/parts/${n}/rejection`, { method: "PUT", json: { reason } }),
  );

/** Admins: take a file's rejection back. A rejected job goes back to review. */
export const useRestorePart = () =>
  useJobChange(({ code, n }: { code: string; n: number }) => request<JobView>(`/jobs/${encodeURIComponent(code)}/parts/${n}/rejection`, { method: "DELETE" }));

/* ---------- uploads and part files ---------- */

/** Send a file with progress. fetch cannot report how much has gone up; XHR can. */
export function uploadFile(file: File, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<Upload> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.withCredentials = true;
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data: Partial<Upload & ApiError> = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status === 401) {
        goSignIn();
        reject(new RequestError(data.error ?? "Sign in first.", 401));
      } else if (xhr.status < 300 && data.path) resolve(data as Upload);
      else reject(new RequestError(data.error ?? "The upload did not work. Try again.", xhr.status, data.fields));
    };
    xhr.onerror = () => reject(new RequestError("The upload was cut off. Try again.", 0));
    xhr.onabort = () => reject(new DOMException("Upload stopped", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

/** How heavy an uploaded model is in a material. Fails with 422 while the slicer is away: then leave grams empty. */
export const weigh = (uploadId: string, material: string, signal?: AbortSignal) =>
  request<Weighed>(`/uploads/${uploadId}/weigh`, { method: "POST", json: { material }, signal });

/** The uploaded file itself, before it is part of a job. */
export const uploadUrl = (uploadId: string) => `/api/uploads/${uploadId}`;

/** Save the picture the 3D view took of a part, in its colour. */
export const savePartPicture = (partId: string, png: Blob) => request<{ ok: true }>(`/parts/${partId}/picture`, { method: "PUT", body: png });

/* ---------- plates (admins) ---------- */

export const usePlates = (filter: PlateFilter = {}) =>
  useQuery({
    queryKey: keys.plates(filter),
    queryFn: () => request<PlateView[]>(`/plates${search({ status: filter.status, include: filter.includeCancelled ? "cancelled" : undefined })}`),
  });

export const usePlate = (code: string | null | undefined) =>
  useQuery({ queryKey: keys.plate(code ?? ""), queryFn: () => request<PlateDetail>(`/plates/${encodeURIComponent(code!)}`), enabled: Boolean(code) });

/** Any change to plates: the answer is the plates as they are now, and jobs and the queue move with them. */
function usePlateChange<Input, Output extends PlateDetail | PlateDetail[]>(send: (input: Input) => Promise<Output>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (result) => {
      for (const plate of Array.isArray(result) ? result : [result]) client.setQueryData(keys.plate(plate.code), plate);
    },
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["plates"] }),
        client.invalidateQueries({ queryKey: ["jobs"] }),
        client.invalidateQueries({ queryKey: keys.queue }),
      ]),
  });
}

/** One or more plates at once (one per filament). 409 if any copy is already on another plate. */
export const useCreatePlates = () => usePlateChange((input: NewPlatesInput) => request<PlateDetail[]>("/plates", { method: "POST", json: input }));

/** Replace what is on a plate (while it is slicing, ready or failed). It slices again. */
export const useUpdatePlate = () =>
  usePlateChange(({ code, plate }: { code: string; plate: PlateUpdate }) => request<PlateDetail>(`/plates/${encodeURIComponent(code)}`, { method: "PUT", json: plate }));

/** Set a plate's status by hand; "cancelled" takes it apart. No printer starts or stops. */
export const usePlateStatus = () =>
  usePlateChange(({ code, status }: { code: string; status: SettablePlateStatus }) =>
    request<PlateDetail>(`/plates/${encodeURIComponent(code)}/status`, { method: "PATCH", json: { status } }),
  );

/** Take a plate apart: its copies go back to waiting. Not while it prints, nor once printed. */
export const useTakeApart = () => usePlateChange((code: string) => request<PlateDetail>(`/plates/${encodeURIComponent(code)}`, { method: "DELETE" }));

export const useRetryPlate = () => usePlateChange((code: string) => request<PlateDetail>(`/plates/${encodeURIComponent(code)}/retry`, { method: "POST" }));

export const useSendPlate = () =>
  usePlateChange(({ code, ...options }: { code: string } & SendInput) => request<PlateDetail>(`/plates/${encodeURIComponent(code)}/send`, { method: "POST", json: options }));

export const useControlPlate = () =>
  usePlateChange(({ code, action }: { code: string } & ControlInput) =>
    request<PlateDetail>(`/plates/${encodeURIComponent(code)}/control`, { method: "POST", json: { action } }),
  );

/**
 * Where a plate's slice is up to. Asks every second while it waits or slices
 * (pass `active` when the plate says it is slicing), and once it finishes
 * fetches the plate again, so the page moves on without waiting for the
 * live-update stream.
 */
export function useSlicing(code: string | null | undefined, active = true) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["plates", "slicing", code ?? ""],
    queryFn: ({ signal }) => request<SlicingView>(`/plates/${encodeURIComponent(code!)}/slicing`, { signal }),
    enabled: Boolean(code) && active,
    staleTime: 0,
    refetchInterval: (q) => (q.state.data && !["waiting", "slicing"].includes(q.state.data.state) ? false : 1000),
    refetchIntervalInBackground: false,
  });
  const state = query.data?.state;
  useEffect(() => {
    if (code && (state === "done" || state === "failed")) void client.invalidateQueries({ queryKey: keys.plate(code) });
  }, [state, code, client]);
  return query;
}

/** Slice a demo plate for real, to preview it. It stays a demo plate. */
export const useSliceDemo = () => usePlateChange((code: string) => request<PlateDetail>(`/plates/${encodeURIComponent(code)}/slice-demo`, { method: "POST" }));

/** The sliced 3MF, to download. */
export const plateFileUrl = (code: string) => `/api/plates/${encodeURIComponent(code)}/file`;

export const savePlatePicture = (code: string, png: Blob) => request<{ ok: true }>(`/plates/${encodeURIComponent(code)}/picture`, { method: "PUT", body: png });

/* ---------- printers (admins) ---------- */

export const usePrinters = () => useQuery({ queryKey: keys.printers, queryFn: () => request<PrinterView[]>("/printers") });

/** Printers with the profiles each can print with. Under its own key: live printer news does not change it. 502 while the slicer is away. */
export const usePrintOptions = () => useQuery({ queryKey: keys.printOptions, queryFn: () => request<PrintOptions>("/printers/options"), staleTime: 5 * 60_000 });

export function useSavePrinter() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ code, ...details }: { code: string } & PrinterInput) => request<PrinterView>(`/printers/${encodeURIComponent(code)}`, { method: "PUT", json: details }),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: keys.printers }), client.invalidateQueries({ queryKey: keys.printOptions })]),
  });
}

export function useForgetAccessCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => request<PrinterView>(`/printers/${encodeURIComponent(code)}/access-code`, { method: "DELETE" }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.printers }),
  });
}
