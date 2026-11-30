import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { sessionKey, type SessionStatus } from "./accountsApi";
import { readPushConfig, registerPushDevice } from "./pushApi";

export default function useAccountPush(
  userId: string | undefined,
  showingInstallOffer: boolean,
) {
  const cache = useQueryClient();
  const canRequestPermission = useEffectEvent(() => !showingInstallOffer);

  useEffect(() => {
    if (
      userId === undefined ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    let registration: ServiceWorkerRegistration | undefined;
    let registeredEndpoint: string | undefined;
    let syncing = false;

    async function sync() {
      const manager = registration?.pushManager;
      if (
        !manager ||
        signal.aborted ||
        syncing ||
        Notification.permission !== "granted"
      ) {
        return;
      }
      syncing = true;
      try {
        const existing = await manager.getSubscription();
        if (existing && existing.endpoint === registeredEndpoint) {
          return;
        }
        const config = await readPushConfig(signal);
        signal.throwIfAborted();
        if (!existing || existing.endpoint !== config.endpoint) {
          const subscription =
            existing ??
            (await manager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: config.publicKey,
            }));
          const session = cache.getQueryData<SessionStatus>(sessionKey);
          if (!session?.user || session.user.id !== userId) {
            return;
          }
          await registerPushDevice(session.requestToken, subscription, signal);
          registeredEndpoint = subscription.endpoint;
        } else {
          registeredEndpoint = existing.endpoint;
        }
      } catch {
        registeredEndpoint = undefined;
      } finally {
        syncing = false;
      }
    }

    function requestPermission(event: MouseEvent) {
      if (
        !event.isTrusted ||
        !canRequestPermission() ||
        Notification.permission !== "default"
      ) {
        return;
      }
      document.removeEventListener("click", requestPermission, true);
      void Notification.requestPermission().then(sync, () => {});
    }

    document.addEventListener("click", requestPermission, {
      capture: true,
      signal,
    });
    window.addEventListener("focus", sync, { signal });
    window.addEventListener("online", sync, { signal });
    void navigator.serviceWorker.ready.then((worker) => {
      registration = worker;
      void sync();
    });

    return () => controller.abort();
  }, [cache, userId]);
}
