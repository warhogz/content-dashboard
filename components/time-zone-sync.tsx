"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { deviceTimeZone, setAppTimeZone, TZ_COOKIE } from "@/lib/time";

// Makes the server and the phone read dates in the same time zone.
// Renders nothing. It is placed before the page so its zone is set first.
export function TimeZoneSync({ zone }: { zone: string }) {
  const router = useRouter();
  setAppTimeZone(zone);

  useEffect(() => {
    const device = deviceTimeZone();
    if (device === zone) return;
    document.cookie = `${TZ_COOKIE}=${encodeURIComponent(device)}; path=/; max-age=31536000; samesite=lax`;
    setAppTimeZone(device);
    router.refresh();
  }, [zone, router]);

  return null;
}
