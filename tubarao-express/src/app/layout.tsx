import type { Metadata, Viewport } from "next";
import { Inter, Barlow } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["500", "600", "700", "800"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Tubarão Express | Gestão de Frotas",
    template: "%s | Tubarão Express",
  },
  description:
    "Plataforma de gestão de frotas: pneus, multas, manutenção, checklist eletrônico, abastecimento e relatórios em um só lugar.",
  applicationName: "Tubarão Express",
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "Tubarão Express | Gestão de Frotas",
    description: "Controle total da sua frota: pneus, multas, manutenção, checklist e abastecimento.",
    images: ["/brand/banner.png"],
    locale: "pt_BR",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${barlow.variable} h-full`}>
      <body className="min-h-full">
        {children}
        <Toaster richColors position="top-right" closeButton />
      </body>
    </html>
  );
}
