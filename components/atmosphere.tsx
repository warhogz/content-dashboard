"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// Soft moving colour behind the top of the page. With an image, the cover is
// blurred into the background (used on the reels page with the newest reel).
// The layer is put straight into <body> so it always spans the full window width
// and is never clipped by the page container.
export function Atmosphere({ image, blobs = true }: { image?: string | null; blobs?: boolean }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div className={image ? "atmos atmos-photo no-print" : "atmos no-print"} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image ? <img src={image} alt="" decoding="async" /> : null}
      {blobs ? (
        <>
          <i className="blob b1" />
          <i className="blob b2" />
          <i className="blob b3" />
        </>
      ) : null}
    </div>,
    document.body
  );
}
