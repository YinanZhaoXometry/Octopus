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
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
