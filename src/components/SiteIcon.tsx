import React, { useEffect, useState } from "react";
import { iconHost, useIconStore } from "../stores/iconStore";

/** The icon of a website. Shows `fallback` when there is none. */
export const SiteIcon: React.FC<{ url?: string; fallback: React.ReactNode }> = ({ url, fallback }) => {
  const host = iconHost(url);
  const icon = useIconStore((state) => (host ? state.icons[host]?.icon : null));
  const request = useIconStore((state) => state.request);
  const [broken, setBroken] = useState<string | null>(null);

  useEffect(() => {
    if (!host) return;
    // Wait until a name is typed to the end
    const timer = setTimeout(() => request(host), 600);
    return () => clearTimeout(timer);
  }, [host, request]);

  if (!icon || broken === icon) return <>{fallback}</>;
  return (
    <img
      src={icon}
      alt=""
      className="w-full h-full object-contain rounded-[inherit]"
      onError={() => setBroken(icon)}
    />
  );
};
