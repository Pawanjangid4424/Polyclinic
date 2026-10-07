/**
 * main.tsx - ENTRY POINT of the React application.
 *
 * This is the first file the browser runs (it is loaded by index.html). It finds the
 * <div id="root"> element in index.html and renders the whole React app inside it.
 *
 * The app is wrapped in several "providers". A provider makes shared data available to every
 * component below it, so components do not have to pass that data down manually:
 * - BrowserRouter    : enables page navigation (URLs like /login, /patient/home) without full
 *   page reloads.
 * - AuthProvider     : stores who is logged in (user + role) and exposes login / register /
 *   logout.
 * - RealtimeProvider : keeps a live connection to the server so screens update automatically.
 * - ConfirmProvider  : provides a reusable "Are you sure?" confirmation dialog.
 * - Toaster          : shows small pop-up messages (toasts) such as "Payment successful!".
 */

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "./context/AuthContext";
import { RealtimeProvider } from "./context/RealtimeContext";
import { ConfirmProvider } from "./components/ui/ConfirmDialog";
import App from "./App";
// Global styles: Tailwind CSS, theme colours and reusable classes (btn, card, input...).
import "./index.css";

// Create the React root on the #root element and render the app into it.
createRoot(document.getElementById("root")!).render(
  // StrictMode only runs extra checks during development to warn about unsafe code; it has
  // no effect in production.
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <RealtimeProvider>
        <ConfirmProvider>
          <App />
          {/*
            Global toast settings: top-right position, 3 seconds duration and a dark rounded
            style.
          */}
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3000,
              style: {
                borderRadius: "12px",
                background: "#0f172a",
                color: "#fff",
                fontSize: "14px",
              },
              success: { iconTheme: { primary: "#10b981", secondary: "#fff" } },
            }}
          />
        </ConfirmProvider>
        </RealtimeProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
