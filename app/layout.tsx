import type { Metadata } from "next";
import "../public/workspace-design.css";
export const metadata: Metadata = {
  title: "和知 AI",
  description: "日本文学研习、读书笔记与高校保送训练。",
  icons: { icon: "/assets/mark.svg" },
};
export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
