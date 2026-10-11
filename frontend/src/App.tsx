/**
 * App.tsx - ROUTING (which page is shown for which URL).
 *
 * React Router maps each URL path to a page component. Routes are grouped into:
 * 1. Public pages  - landing page, login, register and forgot password. Anyone can open them.
 * 2. Portal pages  - wrapped in <ProtectedRoute> and <Layout>. The user must be logged in, and
 *    each page also checks the user's ROLE (patient / doctor / admin), so a patient can never
 *    open an admin page by typing its URL.
 * 3. Fallback      - any unknown URL is redirected to the correct home page by <HomeRedirect>.
 *
 * <Layout> is the common portal frame (sidebar + top bar). Child routes are rendered inside it
 * through React Router's <Outlet>.
 */

import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { Spinner } from "./components/Spinner";

// Page components - one file per screen of the application.
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import VideoCall from "./pages/VideoCall";
import PatientHome from "./pages/patient/PatientHome";
import BookAppointment from "./pages/patient/BookAppointment";
import MyAppointments from "./pages/patient/MyAppointments";
import MyBills from "./pages/patient/MyBills";
import PatientReviews from "./pages/patient/PatientReviews";
import PatientSymptomChecker from "./pages/patient/PatientSymptomChecker";
import PatientPrescriptions from "./pages/patient/PatientPrescriptions";
import Notices from "./pages/Notices";
import DoctorAppointments from "./pages/doctor/DoctorAppointments";
import DoctorSlots from "./pages/doctor/DoctorSlots";
import DoctorPrescriptions from "./pages/doctor/DoctorPrescriptions";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminDoctors from "./pages/admin/AdminDoctors";
import AdminPatients from "./pages/admin/AdminPatients";
import AdminAppointments from "./pages/admin/AdminAppointments";
import AdminNotices from "./pages/admin/AdminNotices";

/**
 * HomeRedirect decides where to send a user who opens "/home" or an unknown URL:
 * - while the saved login is still being checked -> show a loading spinner
 * - not logged in                                 -> public landing page
 * - admin -> /admin, doctor -> /doctor/appointments, patient -> /patient/home
 * `replace` replaces the history entry so the Back button does not loop back to the redirect.
 */
/** Sends a logged-in user to their role's home, else to the public landing. */
function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Loading…" />;
  if (!user) return <Navigate to="/" replace />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  if (user.role === "doctor") return <Navigate to="/doctor/appointments" replace />;
  return <Navigate to="/patient/home" replace />;
}

/** The main route table of the application. */
export default function App() {
  return (
    <Routes>
      {/* Public routes - no login required. */}
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      {/* Video consultation: full screen without the portal layout; patient and doctor only. */}
      <Route
        path="/consult/:appointmentId"
        element={
          <ProtectedRoute roles={["patient", "doctor"]}>
            <VideoCall />
          </ProtectedRoute>
        }
      />

      <Route
        element={
          // Parent route without a path: every child below requires login (ProtectedRoute)
          // and is shown inside the portal Layout (sidebar + header).
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        {/*
          Each child route also passes roles={[...]} so ProtectedRoute blocks users with the
          wrong role.
        */}
        {/* Patient */}
        <Route
          path="/patient/home"
          element={
            <ProtectedRoute roles={["patient"]}>
              <PatientHome />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/book"
          element={
            <ProtectedRoute roles={["patient"]}>
              <BookAppointment />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/appointments"
          element={
            <ProtectedRoute roles={["patient"]}>
              <MyAppointments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/bills"
          element={
            <ProtectedRoute roles={["patient"]}>
              <MyBills />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/symptom-checker"
          element={
            <ProtectedRoute roles={["patient"]}>
              <PatientSymptomChecker />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/prescriptions"
          element={
            <ProtectedRoute roles={["patient"]}>
              <PatientPrescriptions />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/reviews"
          element={
            <ProtectedRoute roles={["patient"]}>
              <PatientReviews />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/notices"
          element={
            <ProtectedRoute roles={["patient"]}>
              <Notices />
            </ProtectedRoute>
          }
        />

        {/* Doctor */}
        <Route
          path="/doctor/appointments"
          element={
            <ProtectedRoute roles={["doctor"]}>
              <DoctorAppointments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/prescriptions"
          element={
            <ProtectedRoute roles={["doctor"]}>
              <DoctorPrescriptions />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/slots"
          element={
            <ProtectedRoute roles={["doctor"]}>
              <DoctorSlots />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/notices"
          element={
            <ProtectedRoute roles={["doctor"]}>
              <Notices />
            </ProtectedRoute>
          }
        />

        {/* Admin */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/doctors"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminDoctors />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/patients"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminPatients />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/appointments"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminAppointments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/notices"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminNotices />
            </ProtectedRoute>
          }
        />
      </Route>

      {/*
        Fallbacks: /home and any unknown URL (*) go to the right home page for the current
        user.
      */}
      <Route path="/home" element={<HomeRedirect />} />
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
