import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import "./globals.css";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata = {
  title: "个人情报指挥中心",
  description: "octopus — Intel Command Center",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className={cn("font-sans dark", geist.variable)}>
      <body>{children}</body>
    </html>
  );
}
