export const metadata = {
  title: 'Kuts & Kleans Mulch',
  description: 'Mulch delivery, brush drop‑off, and transparent pricing.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="border-b">
          <div className="max-w-5xl mx-auto p-4 flex items-center justify-between">
            <a href="/" className="font-bold text-lg">Kuts & Kleans Mulch</a>
            <nav className="text-sm">
              <a href="/" className="px-3 py-2">Home</a>
              <a href="/pricing" className="px-3 py-2">Pricing</a>
              <a href="/brush-dropoff" className="px-3 py-2">Brush Drop‑Off</a>
              <a href="/faq" className="px-3 py-2">FAQ</a>
            </nav>
          </div>
        </header>
        <main className="max-w-5xl mx-auto p-4">{children}</main>
        <footer className="border-t mt-12">
          <div className="max-w-5xl mx-auto p-4 text-xs text-gray-500">
            © {new Date().getFullYear()} Kuts & Kleans Mulch
          </div>
        </footer>
      </body>
    </html>
  );
}
