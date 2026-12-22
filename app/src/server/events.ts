import type { Topic } from "@shared/api";

/**
 * A tiny in-process announcer. Anything that changes data says which topic
 * changed; every open page hears it over GET /api/events and refetches.
 */
const listeners = new Set<(topic: Topic) => void>();

export function announce(...topics: Topic[]) {
  for (const topic of topics) for (const listener of listeners) listener(topic);
}

export function onAnnounce(listener: (topic: Topic) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
