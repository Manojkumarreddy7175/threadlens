import "./globals.css";

export const metadata = {
  title: "Threadlens · Community research",
  description:
    "Explore what people recommend and read the comments behind each pick.",
};

const themeScript = `try {
  const value = localStorage.getItem("threadlens.theme");
  if (value === "light" || value === "dark") document.documentElement.dataset.theme = value;
} catch {}`;

export default function Layout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
