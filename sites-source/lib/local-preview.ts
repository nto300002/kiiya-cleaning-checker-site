export function isLocalPreviewAllowed(requestUrl: string, appEnv: string | undefined): boolean {
  if (appEnv !== "local") return false;
  let url: URL;
  try {
    url = new URL(requestUrl);
  } catch {
    return false;
  }
  return url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost");
}
