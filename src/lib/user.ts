/**
 * Server-side: read user_id from request headers.
 */
export function getUserIdFromHeaders(request: Request): string {
  return request.headers.get("x-user-id") || "default";
}
