const storageKey = "tusklet-demo-credentials";

export function getDemoCredentials() {
  let token = sessionStorage.getItem(storageKey);
  if (!token || !/^[0-9a-f]{48}$/.test(token)) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    token = Array.from(bytes, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    sessionStorage.setItem(storageKey, token);
  }

  return {
    username: `demo-${token.slice(0, 16)}`,
    password: token.slice(16),
  };
}
