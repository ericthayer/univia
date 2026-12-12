import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import AppShell from './components/layout/AppShell';
import { ROUTE_PATHS } from './config/navigation';
import { AuthProvider } from './contexts/AuthContext';
import { AdminRoute, GuestToolRoute, RegisteredRoute } from './components/auth/RouteGuards';
import { RouteErrorBoundary } from './components/ui/RouteErrorBoundary/RouteErrorBoundary';
import { LocationErrorBoundary } from './components/ui/RouteErrorBoundary/LocationErrorBoundary';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const AccessibilityAudit = lazy(() => import('./pages/AccessibilityAudit'));
const AuditResults = lazy(() => import('./pages/AuditResults'));
const DemandLetters = lazy(() => import('./pages/DemandLetters'));
const ComplianceChecklist = lazy(() => import('./pages/ComplianceChecklist'));
const ActionsPlan = lazy(() => import('./pages/ActionPlanBuilder'));
const Monitor = lazy(() => import('./pages/Monitor'));
const MonitorStatement = lazy(() => import('./pages/MonitorStatement'));
const Unsubscribe = lazy(() => import('./pages/Unsubscribe'));
const MonitorRecord = lazy(() => import('./pages/MonitorRecord'));
const VerifyRecord = lazy(() => import('./pages/VerifyRecord'));
const Resources = lazy(() => import('./pages/Resources'));
const ResourcesApply = lazy(() => import('./pages/ResourcesApply'));
const HelpCenter = lazy(() => import('./pages/HelpCenter'));
const HelpArticle = lazy(() => import('./pages/HelpArticle'));
const AnalyzeReport = lazy(() => import('./pages/AnalyzeReport'));
const AccountSettings = lazy(() => import('./pages/AccountSettings'));
const Pricing = lazy(() => import('./pages/Pricing'));
const Programs = lazy(() => import('./pages/Programs'));
const ProgramVerify = lazy(() => import('./pages/ProgramVerify'));
const AdventClaim = lazy(() => import('./pages/AdventClaim'));
const ProgramReview = lazy(() => import('./pages/admin/ProgramReview'));
const DirectoryReview = lazy(() => import('./pages/admin/DirectoryReview'));
const UserManagement = lazy(() => import('./pages/admin/UserManagement'));
const BillingManagement = lazy(() => import('./pages/admin/BillingManagement'));
const DocumentAnalysisTest = lazy(() => import('./pages/admin/DocumentAnalysisTest'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const GeminiStreamingDemo = lazy(() => import('./pages/admin/GeminiStreamingDemo'));
const PatternLibrary = lazy(() => import('./pages/PatternLibrary'));
const NotFound = lazy(() => import('./pages/NotFound'));
const SharedLetter = lazy(() => import('./pages/SharedLetter'));
const SignIn = lazy(() => import('./pages/auth/SignIn'));
const SignUp = lazy(() => import('./pages/auth/SignUp'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));
const AuthCallback = lazy(() => import('./pages/auth/AuthCallback'));

const PageLoader = () => (
  <Box
    sx={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '60svh'
    }}
  >
    <CircularProgress />
  </Box>
);

function App() {
  return (
    <AuthProvider>
      <Router>
        {/* Last-resort boundary for the standalone auth routes and the shell itself. */}
        <RouteErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Auth Routes - Standalone */}
              <Route path={ROUTE_PATHS.SIGN_IN} element={<SignIn />} />
              <Route path={ROUTE_PATHS.SIGN_UP} element={<SignUp />} />
              <Route path={ROUTE_PATHS.FORGOT_PASSWORD} element={<ForgotPassword />} />
              <Route path={ROUTE_PATHS.RESET_PASSWORD} element={<ResetPassword />} />
              <Route path={ROUTE_PATHS.AUTH_CALLBACK} element={<AuthCallback />} />

              {/* App Routes - With Shell */}
              <Route
                path="*"
                element={
                  <AppShell>
                    <LocationErrorBoundary>
                      <Routes>
                        <Route
                          path={ROUTE_PATHS.DASHBOARD}
                          element={<Dashboard />}
                        />
                        <Route
                          path={ROUTE_PATHS.AUDIT}
                          element={
                            <GuestToolRoute>
                              <AccessibilityAudit />
                            </GuestToolRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.AUDIT_RESULTS}
                          element={
                            <GuestToolRoute>
                              <AuditResults />
                            </GuestToolRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.LETTERS}
                          element={
                            <GuestToolRoute>
                              <DemandLetters />
                            </GuestToolRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.CHECKLIST}
                          element={
                            <RegisteredRoute>
                              <ComplianceChecklist />
                            </RegisteredRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.ACTION_PLAN}
                          element={
                            <RegisteredRoute>
                              <ActionsPlan />
                            </RegisteredRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.MONITOR}
                          element={
                            <RegisteredRoute>
                              <Monitor />
                            </RegisteredRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.MONITOR_STATEMENT}
                          element={
                            <RegisteredRoute>
                              <MonitorStatement />
                            </RegisteredRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.MONITOR_RECORD}
                          element={
                            <RegisteredRoute>
                              <MonitorRecord />
                            </RegisteredRoute>
                          }
                        />
                        <Route path={ROUTE_PATHS.VERIFY_RECORD} element={<VerifyRecord />} />
                        <Route path={ROUTE_PATHS.RESOURCES} element={<Resources />} />
                        <Route path={ROUTE_PATHS.RESOURCES_APPLY} element={<ResourcesApply />} />
                        <Route path={ROUTE_PATHS.SHARED_LETTER} element={<SharedLetter />} />
                        <Route path={ROUTE_PATHS.UNSUBSCRIBE} element={<Unsubscribe />} />
                        <Route path={ROUTE_PATHS.HELP} element={<HelpCenter />} />
                        <Route path={ROUTE_PATHS.HELP_ARTICLE} element={<HelpArticle />} />
                        <Route
                          path={ROUTE_PATHS.ANALYZE_REPORT}
                          element={
                            <GuestToolRoute>
                              <AnalyzeReport />
                            </GuestToolRoute>
                          }
                        />
                        <Route
                          path="/settings"
                          element={
                            <RegisteredRoute>
                              <AccountSettings />
                            </RegisteredRoute>
                          }
                        />
                        <Route path="/pricing" element={<Pricing />} />
                        <Route path={ROUTE_PATHS.PROGRAMS} element={<Programs />} />
                        <Route path={ROUTE_PATHS.PROGRAMS_VERIFY} element={<ProgramVerify />} />
                        <Route path={ROUTE_PATHS.ADVENT} element={<AdventClaim />} />
                        <Route path="/pattern-library" element={<PatternLibrary />} />
                        <Route
                          path="/admin/users"
                          element={
                            <AdminRoute>
                              <UserManagement />
                            </AdminRoute>
                          }
                        />
                        <Route
                          path="/admin/billing"
                          element={
                            <AdminRoute>
                              <BillingManagement />
                            </AdminRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.ADMIN_PROGRAMS}
                          element={
                            <AdminRoute>
                              <ProgramReview />
                            </AdminRoute>
                          }
                        />
                        <Route
                          path={ROUTE_PATHS.ADMIN_DIRECTORY}
                          element={
                            <AdminRoute>
                              <DirectoryReview />
                            </AdminRoute>
                          }
                        />
                        <Route
                          path="/admin/settings"
                          element={
                            <AdminRoute>
                              <AdminSettings />
                            </AdminRoute>
                          }
                        />
                        <Route
                          path="/admin/test-analysis"
                          element={
                            <AdminRoute>
                              <DocumentAnalysisTest />
                            </AdminRoute>
                          }
                        />
                        <Route
                          path="/admin/streaming-demo"
                          element={
                            <AdminRoute>
                              <GeminiStreamingDemo />
                            </AdminRoute>
                          }
                        />
                        <Route path="*" element={<NotFound />} />
                      </Routes>
                    </LocationErrorBoundary>
                  </AppShell>
                }
              />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </Router>
    </AuthProvider>
  );
}

export default App;
