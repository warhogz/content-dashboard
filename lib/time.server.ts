import "server-only";
import { cookies } from "next/headers";
import { DEFAULT_TIME_ZONE, setAppTimeZone, TZ_COOKIE, validTimeZone } from "@/lib/time";

/** The visitor's time zone (saved by the browser in a cookie), for server code. */
export async function serverTimeZone() {
  const value = (await cookies()).get(TZ_COOKIE)?.value;
  const zone = value ? decodeURIComponent(value) : "";
  const resolved = validTimeZone(zone) ? zone : DEFAULT_TIME_ZONE;
  setAppTimeZone(resolved);
  return resolved;
}
