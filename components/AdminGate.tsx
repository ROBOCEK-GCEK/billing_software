"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  getAdditionalUserInfo,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { AlertTriangle, Lock, Mail } from "lucide-react";
import { auth } from "@/lib/firebase";
import type { AdminUserProfile } from "@/lib/types";

interface AdminGateProps {
  children: (props: {
    user: User;
    adminProfile: AdminUserProfile;
    onSignOut: () => Promise<void>;
  }) => ReactNode;
}

export default function AdminGate({ children }: AdminGateProps) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUserProfile | null>(
    null
  );
  const [authChecking, setAuthChecking] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const handlingPopupRef = useRef(false);

  const acceptAuthenticatedAdmin = (user: User) => {
    const resolvedProfile: AdminUserProfile = {
      uid: user.uid,
      email: user.email || "",
      name: user.displayName || user.email?.split("@")[0] || "Admin",
      role: "admin",
    };

    setFirebaseUser(user);
    setAdminProfile(resolvedProfile);
    setAuthError(null);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (handlingPopupRef.current) return;

      if (!user) {
        setFirebaseUser(null);
        setAdminProfile(null);
        setAuthChecking(false);
        return;
      }

      acceptAuthenticatedAdmin(user);
      setAuthChecking(false);
    });

    return () => unsubscribe();
  }, []);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid email or password.";
      setAuthError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSubmitting(true);
    handlingPopupRef.current = true;
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(auth, provider);
      const info = getAdditionalUserInfo(result);

      if (info?.isNewUser) {
        try {
          await result.user.delete();
        } catch {
          await signOut(auth);
        }
        setFirebaseUser(null);
        setAdminProfile(null);
        setAuthError(
          "Sign-up is disabled. This Google account is not registered in Firebase Authentication."
        );
        return;
      }

      acceptAuthenticatedAdmin(result.user);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Google sign-in failed.";
      setAuthError(message);
    } finally {
      handlingPopupRef.current = false;
      setAuthChecking(false);
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setAdminProfile(null);
    setEmail("");
    setPassword("");
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F8] text-zinc-900">
        <div className="flex flex-col items-center gap-4">
          <Image
            src="/logo_black.png"
            alt="ROBOCEK Logo"
            width={136}
            height={40}
            className="h-10 w-auto object-contain opacity-90"
            priority
          />
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-zinc-500">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-900 animate-pulse" />
            Verifying administrator session
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !adminProfile) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F7F7F8] text-zinc-950">
        <header className="border-b border-zinc-200 bg-white">
          <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Image
                src="/logo_black.png"
                alt="ROBOCEK Logo"
                width={96}
                height={28}
                className="h-7 w-auto object-contain"
                priority
              />
              <span className="hidden sm:inline-block h-4 w-px bg-zinc-300" />
              <span className="hidden sm:inline-block text-xs font-medium tracking-wider uppercase text-zinc-600">
                ROBOCEK Robotics Club | GCE Kannur
              </span>
            </div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              Internal Asset ERP
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8">
            <div className="border-b border-zinc-200 pb-5 mb-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
                Administrator Sign-In
              </p>
              <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-zinc-950">
                Component Rental &amp; Inventory System
              </h1>
              <p className="mt-1 text-xs text-zinc-500">
                Sign-up is disabled. Only pre-registered Firebase Authentication accounts can sign in.
              </p>
            </div>

            {authError && (
              <div className="mb-5 flex items-start gap-2.5 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleEmailSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Administrator Email
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@gcek.ac.in"
                    className="w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 text-white font-medium py-2.5 px-4 text-sm transition cursor-pointer"
              >
                {submitting ? "Authenticating..." : "Sign In"}
              </button>
            </form>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-zinc-200" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                <span className="bg-white px-2.5 text-zinc-400">or</span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-md border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800 font-medium py-2.5 px-4 text-sm transition cursor-pointer disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                />
              </svg>
              Continue with Google
            </button>
          </div>
        </main>

        <footer className="border-t border-zinc-200 bg-white py-3 text-center text-[11px] text-zinc-500">
          ROBOCEK Robotics Club · Government College of Engineering Kannur ·{" "}
          <a
            href="https://www.robocek.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-zinc-800"
          >
            robocek.org
          </a>
        </footer>
      </div>
    );
  }

  return (
    <>
      {children({
        user: firebaseUser,
        adminProfile,
        onSignOut: handleSignOut,
      })}
    </>
  );
}
