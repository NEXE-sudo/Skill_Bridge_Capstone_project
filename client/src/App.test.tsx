import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import App from "./App";

function renderApp(initialPath = "/") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("application workflows", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("authenticates, loads the student workspace, and revokes the session on logout", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path === "/api/auth/login") {
        return jsonResponse({ user: { id: "student-1", name: "Ava Student", email: "ava@example.test", role: "STUDENT" } });
      }
      if (path === "/api/student/dashboard") {
        return jsonResponse({ applications: { total: 0, counts: {}, recent: [] }, savedJobs: 0, recommendations: [] });
      }
      if (path === "/api/auth/logout" && init?.method === "POST") return new Response(null, { status: 204 });
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderApp("/login");

    await user.type(screen.getByLabelText("Email address"), "ava@example.test");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Welcome back, Ava")).toBeInTheDocument();
    expect(localStorage.getItem("skillbridge_token")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Log out/ }));

    expect(await screen.findByRole("heading", { name: "Sign in to your workspace" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", expect.objectContaining({ method: "POST", credentials: "include" }));
  });

  it("redirects unauthenticated users from protected routes to sign in", async () => {
    vi.stubGlobal("fetch", vi.fn());
    renderApp("/admin/users");
    await waitFor(() => expect(screen.getByRole("heading", { name: "Sign in to your workspace" })).toBeInTheDocument());
  });

  it("keeps new accounts signed out until email verification", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/auth/config") return jsonResponse({ emailMode: "enabled" });
      if (String(input) === "/api/auth/register") return jsonResponse({ message: "Account created. Check your email to verify your address before signing in." }, 201);
      throw new Error(`Unexpected request: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderApp("/register");

    await user.type(screen.getByLabelText("Full name"), "Ava Student");
    await user.type(screen.getByLabelText("Email address"), "ava@example.test");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("status")).toHaveTextContent(/verify your address/i);
    expect(localStorage.getItem("skillbridge_token")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/register", expect.objectContaining({ credentials: "include" }));
  });

  it("registers and allows immediate login without email verification in disabled mode", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path === "/api/auth/config") return jsonResponse({ emailMode: "disabled" });
      if (path === "/api/auth/me") return jsonResponse({ error: { message: "Sign in required" } }, 401);
      if (path === "/api/auth/register") {
        return jsonResponse({ message: "Account created. Email verification is temporarily disabled; you can now sign in." }, 201);
      }
      if (path === "/api/auth/login") {
        return jsonResponse({ user: { id: "student-1", name: "Ava Student", email: "ava@example.test", role: "STUDENT" } });
      }
      if (path === "/api/student/dashboard") {
        return jsonResponse({ applications: { total: 0, counts: {}, recent: [] }, savedJobs: 0, recommendations: [] });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderApp("/register");

    expect(await screen.findByRole("note")).toHaveTextContent(/email verification is temporarily disabled/i);
    await user.type(screen.getByLabelText("Full name"), "Ava Student");
    await user.type(screen.getByLabelText("Email address"), "ava@example.test");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/temporarily disabled.*sign in/i);
    expect(screen.queryByText(/check your email/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Sign in" }));
    expect(screen.getByRole("note")).toHaveTextContent(/sign in without verifying/i);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({ method: "POST" }));
    expect(await screen.findByText("Welcome back, Ava")).toBeInTheDocument();
  });

  it("shows disabled verification and reset guidance without sending email", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path === "/api/auth/config") return jsonResponse({ emailMode: "disabled" });
      if (path === "/api/auth/me") return jsonResponse({ error: { message: "Sign in required" } }, 401);
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/verify-email?token=verification-token");

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/email verification is temporarily disabled/i));
    expect(fetchMock).not.toHaveBeenCalledWith("/api/auth/verify-email", expect.anything());

    cleanup();
    renderApp("/forgot-password");
    expect(await screen.findByRole("status")).toHaveTextContent(/password reset by email is temporarily unavailable/i);
    expect(screen.queryByRole("button", { name: "Send reset link" })).not.toBeInTheDocument();

    cleanup();
    renderApp("/reset-password?token=previous-token");
    expect(await screen.findByRole("note")).toHaveTextContent(/previously issued valid reset link/i);
  });

  it("clears an expired browser session and redirects to sign in", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/auth/me") {
        return jsonResponse({ id: "student-1", name: "Ava Student", email: "ava@example.test", role: "STUDENT" });
      }
      if (String(input) === "/api/student/dashboard") {
        return jsonResponse({ error: { code: "UNAUTHORIZED", message: "Session expired" } }, 401);
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    }));

    renderApp("/student/dashboard");
    expect(await screen.findByRole("heading", { name: "Sign in to your workspace" })).toBeInTheDocument();
    expect(localStorage.getItem("skillbridge_token")).toBeNull();
  });
});
