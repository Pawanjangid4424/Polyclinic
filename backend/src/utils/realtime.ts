// Live updates helper - see the detailed explanation below.

import { Response } from "express";
import { Role } from "../config/constants";

/**
 * Real-time change feed (Server-Sent Events).
 *
 * Routes call `publish()` after they change data; every connected browser that
 * should see the change receives a small "change" event naming the affected
 * topics, and re-fetches those screens. Only topic names are sent — never the
 * data itself — so the normal role-checked API stays the single source of truth.
 *
 * Clients are kept in memory, so this works for a single backend process
 * (which is how this app is deployed).
 */
export type Topic =
  | "appointments"
  | "bills"
  | "prescriptions"
  | "notifications"
  | "announcements"
  | "doctors"
  | "slots"
  | "reviews"
  | "patients"
  | "ratings";

interface Client {
  res: Response;
  userId: string;
  role: Role;
}

type Id = { toString(): string } | null | undefined;

export interface Audience {
  /** Specific users (user ids) who should be told. */
  users?: Id[];
  /** Every connected user with one of these roles. */
  roles?: Role[];
  /** Every connected user. */
  all?: boolean;
}

const clients = new Set<Client>();

/** Registers an open event stream; returns a function that removes it. */
export function addClient(client: Client): () => void {
  clients.add(client);
  return () => clients.delete(client);
}

/**
 * Sends a private "signal" event to every open tab of ONE user. Used by the video call
 * (routes/video.routes.ts) to pass connection messages between the doctor and the patient.
 * Never throws.
 */
export function sendSignal(userId: string, payload: unknown): void {
  const message = `event: signal\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    if (client.userId !== userId) continue;
    try {
      client.res.write(message);
    } catch {
      clients.delete(client);
    }
  }
}

/** Tells the chosen audience that the given topics have changed. Never throws. */
export function publish(topics: Topic[], to: Audience): void {
  const users = new Set((to.users ?? []).filter(Boolean).map(String));
  const message = `event: change\ndata: ${JSON.stringify({ topics, at: Date.now() })}\n\n`;
  for (const client of clients) {
    if (to.all || users.has(client.userId) || to.roles?.includes(client.role)) {
      try {
        client.res.write(message);
      } catch {
        clients.delete(client);
      }
    }
  }
}
