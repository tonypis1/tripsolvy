// Global 404 for paths the i18n proxy does not handle (e.g. /api/nope).
// It renders its own document because there is no root layout markup.
export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body>
        <h1>Page not found</h1>
      </body>
    </html>
  );
}
