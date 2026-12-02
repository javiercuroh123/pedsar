import Script from "next/script";
import { publicEnv } from "@/lib/env";

const GA_ID_VALIDO = /^[A-Za-z0-9_-]+$/;
const PIXEL_ID_VALIDO = /^\d+$/;

/**
 * Analítica web (Tabla 7 y Cap. VIII): Google Analytics 4 y Meta Pixel.
 * Cada script se inyecta únicamente si su identificador está configurado.
 */
export function Analitica() {
  const gaId = publicEnv.NEXT_PUBLIC_GA_ID?.trim();
  const pixelId = publicEnv.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  const usarGa = Boolean(gaId && GA_ID_VALIDO.test(gaId));
  const usarPixel = Boolean(pixelId && PIXEL_ID_VALIDO.test(pixelId));

  if (!usarGa && !usarPixel) return null;

  return (
    <>
      {usarGa && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`}
          </Script>
        </>
      )}
      {usarPixel && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');`}
        </Script>
      )}
    </>
  );
}
