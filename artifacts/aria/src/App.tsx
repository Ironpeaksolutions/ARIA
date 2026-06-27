import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { ClerkProvider, useAuth } from "@clerk/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect } from "react";
import Home from "@/pages/home";
import Dashboard from "@/pages/dashboard";
import SignInPage from "@/pages/sign-in";
import SignUpPage from "@/pages/sign-up";
import NotFound from "@/pages/not-found";
import { publishableKeyFromHost } from "@clerk/react/internal";

const queryClient = new QueryClient();

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL as string | undefined;

const APPEARANCE = {
  variables: {
    colorPrimary: "#22d3ee",
    colorBackground: "#0a0f14",
    colorForeground: "#e2e8f0",
    colorMutedForeground: "#64748b",
    colorDanger: "#ef4444",
    colorInput: "#0f1a24",
    colorInputForeground: "#e2e8f0",
    colorNeutral: "#1e3a4a",
    fontFamily: "Inter, system-ui, sans-serif",
    borderRadius: "10px",
    fontSize: "15px",
  },
  elements: {
    rootBox: { width: "100%", display: "flex", justifyContent: "center" },
    cardBox: {
      backgroundColor: "#0a1520",
      borderRadius: "16px",
      width: "440px",
      maxWidth: "100%",
      border: "1px solid #1a3a4a",
      overflow: "hidden",
    },
    card: { boxShadow: "none", border: "none", backgroundColor: "transparent" },
    footer: { backgroundColor: "transparent", borderTop: "1px solid #1a3a4a" },
    formButtonPrimary: { backgroundColor: "#22d3ee", color: "#050c11", fontWeight: "700" },
    footerActionLink: { color: "#22d3ee" },
    headerTitle: { color: "#f0f9ff" },
    headerSubtitle: { color: "#64748b" },
    formFieldLabel: { color: "#94a3b8", fontSize: "13px" },
    formFieldInput: {
      backgroundColor: "#0f1a24",
      color: "#e2e8f0",
      border: "1px solid #1a3a4a",
      outline: "none",
    },
    socialButtonsBlockButtonText: { color: "#e2e8f0" },
    dividerText: { color: "#64748b" },
    identityPreviewText: { color: "#e2e8f0" },
    identityPreviewEditButtonIcon: { color: "#22d3ee" },
  },
};

function Protected({ children }: { children: React.ReactNode }) {
  const { isSignedIn, isLoaded } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      navigate("/sign-in");
    }
  }, [isLoaded, isSignedIn, navigate]);

  if (!isLoaded || !isSignedIn) return null;
  return <>{children}</>;
}

function Router() {
  return (
    <Switch>
      <Route path="/">
        <Protected>
          <Home />
        </Protected>
      </Route>
      <Route path="/dashboard">
        <Protected>
          <Dashboard />
        </Protected>
      </Route>
      <Route path="/sign-in" nest component={SignInPage} />
      <Route path="/sign-up" nest component={SignUpPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={APPEARANCE}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={BASE}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default App;
