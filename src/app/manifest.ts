import type { MetadataRoute } from "next";

/** PWA manifest（epic-13）：standalone 主屏安装面；图标由 scripts/gen-icons.ts 生成。 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "个人情报指挥中心",
    short_name: "octopus",
    description: "octopus — Intel Command Center",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
