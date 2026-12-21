export async function applyAppUpdate(activate: () => Promise<void>) {
  const registration = await navigator.serviceWorker.ready;
  const worker = registration.waiting ?? registration.active;
  if (registration.waiting) {
    await activate();
  }
  if (worker) {
    await waitForActivation(worker);
  }
  window.location.reload();
}

function waitForActivation(worker: ServiceWorker) {
  return new Promise<void>((resolve) => {
    function checkState() {
      if (worker.state === "activated" || worker.state === "redundant") {
        worker.removeEventListener("statechange", checkState);
        resolve();
      }
    }
    worker.addEventListener("statechange", checkState);
    checkState();
  });
}
