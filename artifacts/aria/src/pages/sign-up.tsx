import { SignUp } from "@clerk/react";

export default function SignUpPage() {
  return (
    <div style={{
      minHeight: "100vh",
      backgroundColor: "#050c11",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: "24px 16px",
      gap: "32px",
    }}>
      <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
        <div style={{
          width: 56, height: 56, borderRadius: 28,
          background: "radial-gradient(circle, rgba(34,211,238,0.25) 0%, rgba(34,211,238,0) 70%)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <img src="/logo.svg" alt="ARIA" style={{ width: 40, height: 40 }} />
        </div>
        <div>
          <p style={{ color: "#64748b", fontSize: "13px", margin: 0, letterSpacing: 2, textTransform: "uppercase" }}>
            Get started with
          </p>
          <h1 style={{ color: "#f0f9ff", fontSize: "28px", fontWeight: 700, letterSpacing: 6, margin: 0 }}>
            ARIA
          </h1>
        </div>
      </div>

      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/"
      />
    </div>
  );
}
