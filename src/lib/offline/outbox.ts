"use client";

import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { humanError } from "../errors";
import type { ReceiptData, SalePayload } from "../sales";
import { kvGet, kvSet, outboxDelete, outboxGet, outboxGetAll, outboxPut } from "./idb";

/**
 * File d'attente des ventes.
 * Chaque vente est d'abord écrite sur l'appareil puis envoyée au serveur.
 * - L'identifiant est créé sur l'appareil : un renvoi ne crée jamais de doublon
 *   (le serveur répond « déjà enregistrée »).
 * - Erreur réseau : la vente reste « en attente » et repart automatiquement.
 * - Refus du serveur (droit, abonnement, session…) : la vente passe « en erreur »,
 *   reste visible et n'est jamais supprimée sans action explicite.
 */
export type OutboxEntry = {
  id: string;
  userId: string;
  companyId: string;
  storeId: string;
  payload: SalePayload;
  receipt: ReceiptData;
  status: "pending" | "error";
  error: string | null;
  attempts: number;
  createdAt: string;
  lastTriedAt: string | null;
};

export type SyncedInfo = { number: string; anomalies: string[]; at: string };

const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;

function getChannel() {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel("comptable-outbox");
    channel.onmessage = () => listeners.forEach((l) => l());
  }
  return channel;
}

function notify() {
  listeners.forEach((l) => l());
  getChannel()?.postMessage("changed");
}

export function subscribeOutbox(fn: () => void): () => void {
  listeners.add(fn);
  getChannel();
  return () => listeners.delete(fn);
}

export async function listOutbox(userId?: string): Promise<OutboxEntry[]> {
  const all = await outboxGetAll<OutboxEntry>();
  return all.filter((e) => !userId || e.userId === userId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function enqueueSale(entry: Omit<OutboxEntry, "status" | "error" | "attempts" | "lastTriedAt">): Promise<void> {
  await outboxPut({ ...entry, status: "pending", error: null, attempts: 0, lastTriedAt: null } satisfies OutboxEntry);
  notify();
}

/** Abandon explicite d'une vente refusée par le serveur (jamais automatique). */
export async function discardEntry(id: string): Promise<void> {
  await outboxDelete(id);
  notify();
}

export function getSyncedInfo(id: string): Promise<SyncedInfo | undefined> {
  return kvGet<SyncedInfo>(`synced:${id}`);
}

/** Erreur passagère (réseau, serveur indisponible, jeton à rafraîchir) : on réessaiera. */
function isTransient(err: { code?: string; message?: string; status?: number } | null, status: number): boolean {
  if (!err) return false;
  if (status === 0 || status >= 500 || status === 401 || status === 408 || status === 429) return true;
  if (!err.code) return true;
  return /Failed to fetch|NetworkError|Load failed|fetch failed|JWT expired/i.test(err.message ?? "");
}

export type SyncResult = { sent: number; failed: number; remaining: number };

let running: Promise<SyncResult> | null = null;

/**
 * Envoie les ventes en attente, dans l'ordre. `retryErrors` renvoie aussi celles en erreur
 * (bouton « Réessayer »).
 */
export function syncOutbox(opts: { retryErrors?: boolean; onlyId?: string } = {}): Promise<SyncResult> {
  if (running) return running;
  running = doSync(opts).finally(() => {
    running = null;
  });
  return running;
}

async function doSync({ retryErrors, onlyId }: { retryErrors?: boolean; onlyId?: string }): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, failed: 0, remaining: 0 };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    result.remaining = (await listOutbox()).length;
    return result;
  }
  const sb = supabase();
  const { data } = await sb.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) {
    result.remaining = (await listOutbox()).length;
    return result;
  }
  const entries = await listOutbox(userId);
  for (const e of entries) {
    if (onlyId && e.id !== onlyId) continue;
    if (e.status === "error" && !retryErrors && !onlyId) continue;
    const { data: res, error, status } = await sb.rpc("record_sale", { p_sale: e.payload as never });
    if (!error && res) {
      const r = res as { number: string; anomalies: string[] };
      await kvSet(`synced:${e.id}`, { number: r.number, anomalies: r.anomalies ?? [], at: new Date().toISOString() } satisfies SyncedInfo);
      await outboxDelete(e.id);
      result.sent++;
      notify();
      continue;
    }
    if (isTransient(error, status)) {
      // Réseau coupé en cours de route : on s'arrête, la suite repartira plus tard.
      await outboxPut({ ...e, attempts: e.attempts + 1, lastTriedAt: new Date().toISOString() });
      break;
    }
    // Refus métier : conservé, visible, à traiter par l'utilisateur.
    const current = await outboxGet<OutboxEntry>(e.id);
    if (current) {
      await outboxPut({ ...current, status: "error", error: humanError(error), attempts: e.attempts + 1, lastTriedAt: new Date().toISOString() });
    }
    result.failed++;
    notify();
  }
  result.remaining = (await listOutbox(userId)).length;
  return result;
}

/** Démarre la synchronisation automatique (au chargement, au retour du réseau, toutes les 30 s). */
export function startAutoSync(): () => void {
  const tick = () => {
    syncOutbox().catch(() => undefined);
  };
  tick();
  window.addEventListener("online", tick);
  const timer = window.setInterval(tick, 30_000);
  const onVisible = () => document.visibilityState === "visible" && tick();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.removeEventListener("online", tick);
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** Contenu de la file pour l'utilisateur connecté, mis à jour en direct. */
export function useOutbox(userId: string | undefined) {
  const [entries, setEntries] = useState<OutboxEntry[] | null>(null);
  useEffect(() => {
    let active = true;
    const load = () =>
      listOutbox(userId)
        .then((list) => active && setEntries(list))
        .catch(() => active && setEntries([]));
    load();
    const unsub = subscribeOutbox(load);
    return () => {
      active = false;
      unsub();
    };
  }, [userId]);
  return {
    entries: entries ?? [],
    loaded: entries !== null,
    pending: (entries ?? []).filter((e) => e.status === "pending").length,
    errors: (entries ?? []).filter((e) => e.status === "error").length,
  };
}
