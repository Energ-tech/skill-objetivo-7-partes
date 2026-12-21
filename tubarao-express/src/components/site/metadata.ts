import type { Metadata } from "next";

/** Metadata + OpenGraph padronizados para as páginas do site. */
export function pageMetadata({
  title,
  description,
  path,
  absoluteTitle,
}: {
  title: string;
  description: string;
  path: string;
  absoluteTitle?: boolean;
}): Metadata {
  const fullTitle = absoluteTitle ? title : `${title} | Tubarão Express`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: "Tubarão Express",
      images: [{ url: "/brand/banner.png", width: 2172, height: 724, alt: "Tubarão Express — gestão de frotas" }],
      locale: "pt_BR",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: ["/brand/banner.png"],
    },
  };
}
