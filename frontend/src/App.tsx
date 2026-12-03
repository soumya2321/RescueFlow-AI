
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';

const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then(module => ({ default: module.NotificationsPage })));
const LandingPage = lazy(() => import('./pages/LandingPage').then(module => ({ default: module.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then(module => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then(module => ({ default: module.RegisterPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(module => ({ default: module.DashboardPage })));
const DonationsPage = lazy(() => import('./pages/DonationsPage').then(module => ({ default: module.DonationsPage })));
const CreateDonationPage = lazy(() => import('./pages/CreateDonationPage').then(module => ({ default: module.CreateDonationPage })));
const DonationDetailsPage = lazy(() => import('./pages/DonationDetailsPage').then(module => ({ default: module.DonationDetailsPage })));
const UrgencyRankingPage = lazy(() => import('./pages/UrgencyRankingPage').then(module => ({ default: module.UrgencyRankingPage })));
const AvailableDonationsPage = lazy(() => import('./pages/AvailableDonationsPage').then(module => ({ default: module.AvailableDonationsPage })));
const AcceptedDonationsPage = lazy(() => import('./pages/AcceptedDonationsPage').then(module => ({ default: module.AcceptedDonationsPage })));
const AssignedTasksPage = lazy(() => import('./pages/AssignedTasksPage').then(module => ({ default: module.AssignedTasksPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(module => ({ default: module.ProfilePage })));
const ManageUsersPage = lazy(() => import('./pages/ManageUsersPage').then(module => ({ default: module.ManageUsersPage })));
const NGOProfilePage = lazy(() => import('./pages/NGOPages').then(module => ({ default: module.NGOProfilePage })));
const ManageNGOsPage = lazy(() => import('./pages/NGOPages').then(module => ({ default: module.ManageNGOsPage })));

function PageLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[60vh] flex flex-col items-center justify-center gap-4"
    >
      <div
        aria-hidden="true"
        className="h-10 w-10 rounded-full border-4 border-emerald-100 border-t-emerald-600 animate-spin"
      />

      <p className="text-sm font-medium text-slate-600">
        Loading RescueFlow AI...
      </p>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/ngo/profile" element={<ProtectedRoute allowedRoles={['NGO']}><NGOProfilePage /></ProtectedRoute>} />
              <Route path="/admin/ngos" element={<ProtectedRoute allowedRoles={['Admin']}><ManageNGOsPage /></ProtectedRoute>} />

              <Route path="/donations" element={<DonationsPage />} />

              <Route
                path="/donations/create"
                element={
                  <ProtectedRoute allowedRoles={['Donor']}>
                    <CreateDonationPage key="create" />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/donations/:id/edit"
                element={
                  <ProtectedRoute allowedRoles={['Donor']}>
                    <CreateDonationPage key="edit" />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/donations/:id"
                element={<DonationDetailsPage />}
              />

              <Route
                path="/urgency-ranking"
                element={<UrgencyRankingPage />}
              />

              <Route
                path="/available-donations"
                element={
                  <ProtectedRoute allowedRoles={['NGO', 'Admin']}>
                    <AvailableDonationsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/accepted-donations"
                element={
                  <ProtectedRoute allowedRoles={['NGO']}>
                    <AcceptedDonationsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/assigned-tasks"
                element={
                  <ProtectedRoute allowedRoles={['Volunteer']}>
                    <AssignedTasksPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin User Management */}
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={['Admin']}>
                    <ManageUsersPage />
                  </ProtectedRoute>
                }
              />

              <Route path="/profile" element={<ProfilePage />} />

            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
