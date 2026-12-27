// What this browser can do with Web Push, and the calls into it. Kept apart from the hook so the
// hook's tests can stand in for the browser.

export type PushSupport = "supported" | "needs-install" | "unsupported";

function isIos(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  // iPadOS reports a Mac, with a touch screen.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

function isStandalone(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches === true || (navigator as { standalone?: boolean }).standalone === true;
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "supported";
  // Safari on an iPhone offers Web Push only to a site added to the home screen.
  return isIos() && !isStandalone() ? "needs-install" : "unsupported";
}

export function permission(): NotificationPermission {
  return typeof Notification === "undefined" ? "denied" : Notification.permission;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** How long the browser's push service may take. A working one answers in a second or two. */
export const PUSH_ANSWER_MS = 20_000;

/**
 * The push service did not answer in time. This says nothing about the subscription: it may be
 * there or not. `late` is the same call, still out: it settles if the browser finishes after all.
 */
export class PushSilence extends Error {
  constructor(readonly late: Promise<unknown>) {
    super("The push service did not answer");
  }
}

/**
 * Rejects with PushSilence when the push service has not answered in time. The browser puts no
 * limit on it: with the service down (seen on iOS 27.0, where the system kept killing it) the
 * promise never settles. The browser's own call cannot be cancelled, but `limit` stops the work
 * from going on to change the subscription once the parent was told it failed.
 */
async function answered<T>(run: (limit: AbortSignal) => Promise<T>): Promise<T> {
  const limit = new AbortController();
  const work = run(limit.signal);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const silence = new PushSilence(work);
      limit.abort(silence);
      reject(silence);
    }, PUSH_ANSWER_MS);
  });
  try {
    return await Promise.race([work, tooLate]);
  } finally {
    clearTimeout(timer);
  }
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

async function heldSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "supported") return null;
  return (await registration()).pushManager.getSubscription();
}

/**
 * Whether a subscription was made with this key. One made with a key the server no longer holds
 * (the operator made a new pair) can never be pushed to: the push service refuses every send.
 */
export function madeWith(subscription: Pick<PushSubscription, "options">, publicKey: string): boolean {
  const held = subscription.options.applicationServerKey;
  if (!held) return false;
  const a = new Uint8Array(held);
  const b = keyBytes(publicKey);
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/**
 * The subscription this browser holds for NapTap with the server's key, or null. Never asks the
 * parent anything. Throws when the push service does not answer.
 */
export function currentSubscription(publicKey: string): Promise<PushSubscription | null> {
  return answered(async () => {
    const subscription = await heldSubscription();
    return subscription && madeWith(subscription, publicKey) ? subscription : null;
  });
}

/**
 * Subscribes with the server's key, ending one made with another key first. The permission must
 * already be granted: the time the parent takes to answer that question is not counted here.
 * Throws when the push service does not answer.
 */
export function subscribe(publicKey: string): Promise<PushSubscription> {
  return answered((limit) => replaceSubscription(publicKey, limit));
}

async function replaceSubscription(publicKey: string, limit: AbortSignal): Promise<PushSubscription> {
  const reg = await registration();
  const held = await reg.pushManager.getSubscription();
  if (held && madeWith(held, publicKey)) return held;
  limit.throwIfAborted();
  await held?.unsubscribe();
  limit.throwIfAborted();
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

/**
 * Ends the subscription, or throws. Off rests on it being gone (the device secret stays), so one
 * the browser kept would bring reminders back at the next open.
 */
export function unsubscribe(): Promise<void> {
  return answered(endSubscription);
}

async function endSubscription(limit: AbortSignal): Promise<void> {
  const subscription = await heldSubscription();
  if (!subscription) return;
  limit.throwIfAborted();
  if (!(await subscription.unsubscribe()) && (await heldSubscription())) {
    throw new Error("The browser kept the push subscription");
  }
}
