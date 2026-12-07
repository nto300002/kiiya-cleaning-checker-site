import handler from "vinext/server/fetch-handler";
import { withSecurityHeaders } from "../lib/security";

function stripLegacySitesAuthHeaders(request: Request): Request {
  let hasLegacyHeader = false;
  request.headers.forEach((_value, key) => {
    if (key.toLowerCase().startsWith("oai-authenticated-user-")) hasLegacyHeader = true;
  });
  if (!hasLegacyHeader) return request;
  const sanitizedHeaders = new Headers(request.headers);
  for (const key of Array.from(sanitizedHeaders.keys())) {
    if (key.toLowerCase().startsWith("oai-authenticated-user-")) sanitizedHeaders.delete(key);
  }
  return new Request(request, { headers: sanitizedHeaders });
}

const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const sanitizedRequest = stripLegacySitesAuthHeaders(request);
    const response = await handler.fetch(sanitizedRequest, env, ctx);
    return withSecurityHeaders(response, request.url);
  },
};

export default worker;
