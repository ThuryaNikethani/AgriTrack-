import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe Auth.js configuration (no database access).
 * Used by the middleware; the full config with the Credentials provider lives in auth.ts.
 */
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: { strategy: "jwt" },
  // Required when self-hosting with `next start` (Vercel sets this automatically).
  trustHost: true,
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isLoginPage = nextUrl.pathname.startsWith("/login");

      // Password recovery pages are open to everyone.
      if (nextUrl.pathname.startsWith("/forgot-password") || nextUrl.pathname.startsWith("/reset-password")) {
        return true;
      }

      if (isLoginPage) {
        if (isLoggedIn) return Response.redirect(new URL("/dashboard", nextUrl));
        return true;
      }

      if (!isLoggedIn) return false; // redirects to /login

      if (nextUrl.pathname.startsWith("/users") && auth.user.role !== "ADMIN") {
        return Response.redirect(new URL("/dashboard", nextUrl));
      }
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = user.role;
        token.username = user.username;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as "ADMIN" | "STAFF";
        session.user.username = token.username;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
