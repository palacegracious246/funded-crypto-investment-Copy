
import "./globals.css";

export const metadata = {
  title: "Funded Crypto Investment",
  description: "Explore digital assets and manage your cryptocurrency account.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
