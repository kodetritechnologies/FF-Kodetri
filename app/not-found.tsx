import Link from "next/link";

/**
 * For addresses outside the website (for example an unknown /admin page). It loads no
 * stylesheet, because this tree is part of every route and must not pull styles into the
 * admin panel or a theme. Website pages show app/(site)/not-found.tsx instead.
 */
export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "0 1rem",
        fontFamily: "system-ui, sans-serif",
        color: "#14213d",
      }}
    >
      <div style={{ fontSize: "5rem", fontWeight: 800, color: "#1c4179", lineHeight: 1 }}>404</div>
      <h1 style={{ fontSize: "1.5rem" }}>Page not found</h1>
      <p style={{ color: "#5c6b82" }}>
        The page you are looking for does not exist or has been moved.
      </p>
      <Link
        href="/"
        style={{
          background: "#1c4179",
          color: "#fff",
          padding: "0.6rem 1.2rem",
          borderRadius: 6,
          textDecoration: "none",
        }}
      >
        Go to the homepage
      </Link>
    </main>
  );
}
