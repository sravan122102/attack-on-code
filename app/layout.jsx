import './globals.css';

export const metadata = {
  title: 'Attack on Code — Competitive Coding Arena',
  description:
    'Attack on Code is a colorful gamified competitive programming platform where students solve 150 algorithmic challenges, rescue their hanging stickman across test cases, and climb the live leaderboard.',
  openGraph: {
    title: 'Attack on Code — Competitive Coding Arena',
    description:
      'Solve function-oriented challenges, rescue your hanging stickman test case by test case, and climb the live Attack on Code leaderboard.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Outfit:wght@400;500;600;700;800&family=Silkscreen:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#0E0B1E] text-[#F8FAFC] antialiased selection:bg-[#F43F8E]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
