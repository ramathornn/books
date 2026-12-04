import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { getCompanySettings } from "@/lib/company";
import { IS_DESKTOP } from "@/lib/desktop";
import "./globals.css";

const geist = Geist({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

// Runs before first paint so the saved theme never flashes. Uses the saved choice, or the
// system setting the first time.
const themeBoot = `(function(){try{var t=localStorage.getItem('books-theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export async function generateMetadata(): Promise<Metadata> {
  // The desktop edition is built before any company exists, so its title is fixed.
  if (IS_DESKTOP) {
    return {
      title: { default: 'Books', template: '%s | Books' },
      description: 'Invoicing, accounting and forecasting on your own computer.',
    }
  }
  const company = await getCompanySettings();
  return {
    title: {
      default: company.legalName,
      template: `%s | ${company.legalName}`,
    },
    description: `Invoicing and accounting for ${company.legalName}.`,
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
