"use client";
import { useEffect } from "react";

/** Registers the no-cache service worker so browsers offer "Install Aura". */
export default function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
