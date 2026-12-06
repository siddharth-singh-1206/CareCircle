import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import TopNavbar from './components/TopNavbar';
import Dashboard from './pages/Dashboard';
import FamilyMembers from './pages/FamilyMembers';
import Medications from './pages/Medications';
import Documents from './pages/Documents';
import DoctorSharing from './pages/DoctorSharing';
import DoctorDirectory from './pages/DoctorDirectory';
import EmergencyView from './pages/EmergencyView';
import DoctorPortal from './pages/DoctorPortal';
import DoctorDashboard from './pages/DoctorDashboard';
import Login from './pages/Login';
import Register from './pages/Register';
import BottomNav from './components/BottomNav';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Settings from './pages/Settings';
import Privacy from './pages/Privacy';
import { Heart } from 'lucide-react';

// Protected Route wrapper
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas text-brand-900 text-base font-semibold">
        Loading CareCircle...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

// Role-aware Home dispatcher
const HomeDispatcher = () => {
  const { user } = useAuth();
  if (user?.role === 'doctor') {
    return <DoctorDashboard />;
  }
  return <Dashboard />;
};

// App shell: sidebar (a drawer below lg) + top bar + page content.
const Layout = ({ children }) => {
  const { user } = useAuth();
  const hasBottomNav = user && user.role !== 'doctor';
  return (
    <div className={`min-h-screen flex flex-col text-slate-800 ${hasBottomNav ? 'pb-16 lg:pb-0' : ''}`}>
      <TopNavbar />
      <main className="flex-1">{children}</main>
      <footer className="py-6 px-4 sm:px-6 text-sm text-slate-500 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1">
          <span className="inline-flex items-center gap-2">
            <Heart className="w-4 h-4 fill-brand-300 text-brand-300" aria-hidden="true" /> Your circle. Our care.
          </span>
          <span className="text-xs inline-flex items-center gap-3">
            <Link to="/privacy" className="underline underline-offset-2 hover:text-slate-700">Privacy</Link>
            GLA University Mathura (2026-27)
          </span>
        </div>
      </footer>
      <BottomNav />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public Emergency SOS & Doctor Portal Routes */}
          <Route path="/emergency" element={<EmergencyView />} />
          <Route path="/emergency/:code" element={<EmergencyView />} />
          <Route path="/doctor-access/:token" element={<DoctorPortal />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/privacy" element={<Privacy />} />

          {/* Main App Routes with Role Dispatcher */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout>
                  <HomeDispatcher />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor"
            element={
              <ProtectedRoute>
                <Layout>
                  <DoctorDashboard />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/members"
            element={
              <ProtectedRoute>
                <Layout>
                  <FamilyMembers />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/medications"
            element={
              <ProtectedRoute>
                <Layout>
                  <Medications />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/documents"
            element={
              <ProtectedRoute>
                <Layout>
                  <Documents />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor-sharing"
            element={
              <ProtectedRoute>
                <Layout>
                  <DoctorSharing />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctors"
            element={
              <ProtectedRoute>
                <Layout>
                  <DoctorDirectory />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <Layout>
                  <Settings />
                </Layout>
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}
