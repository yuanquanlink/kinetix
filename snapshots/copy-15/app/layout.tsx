import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KINETIX 体序｜照片体态分析与训练建议",
  description: "上传正面与侧面全身照，在浏览器内分析身体比例与静态轴线，获得个性化训练优先级与动作视频入口。",
  applicationName: "KINETIX 体序",
  keywords: ["健身", "体态分析", "身体比例", "训练计划", "姿态识别"],
  openGraph: {
    title: "KINETIX 体序｜把感觉变成下一组动作",
    description: "两张照片，生成身体地图与训练优先级。照片只在本机分析。",
    type: "website",
    locale: "zh_CN",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "KINETIX 体序身体地图" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "KINETIX 体序",
    description: "两张照片，生成身体地图与训练优先级。",
    images: ["/og.png"],
  },
  icons: { icon: "/favicon.svg" },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "KINETIX 体序",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080a09",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
