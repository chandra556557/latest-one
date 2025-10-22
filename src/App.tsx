import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import ProtectedRoute from './components/ProtectedRoute';

const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const TestSuites = lazy(() => import('./pages/TestSuites'));
const TestBuilder = lazy(() => import('./pages/TestBuilder'));
const Executions = lazy(() => import('./pages/Executions'));
const HealingCenter = lazy(() => import('./pages/HealingCenter'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Settings = lazy(() => import('./pages/Settings'));
const Collaboration = lazy(() => import('./pages/Collaboration'));
const CodegenRecorder = lazy(() => import('./components/CodegenRecorder'));
const AIHealingDashboard = lazy(() => import('./components/AIHealingDashboard'));
const POMConverter = lazy(() => import('./pages/POMConverter'));
const PlaywrightServer = lazy(() => import('./pages/PlaywrightServer'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <Router>
            <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div></div>}>
              <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                
                {/* Protected Routes */}
                <Route
                  path="/*"
                  element={
                    <ProtectedRoute>
                      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex overflow-x-hidden transition-colors duration-200">
                        <Sidebar />
                        <div className="flex-1 flex flex-col">
                          <Header />
                          <main className="flex-1 overflow-x-hidden overflow-y-auto">
                            <Suspense fallback={<div className="p-6">Loading...</div>}>
                              <Routes>
                                <Route path="/" element={<Dashboard />} />
                                <Route path="/test-suites" element={<TestSuites />} />
                                <Route path="/test-builder" element={<TestBuilder />} />
                                <Route path="/test-builder/:id" element={<TestBuilder />} />
                                <Route path="/executions" element={<Executions />} />
                                <Route path="/healing" element={<HealingCenter />} />
                                <Route path="/ai-healing" element={<AIHealingDashboard />} />
                                <Route path="/analytics" element={<Analytics />} />
                                <Route path="/collaboration" element={<Collaboration />} />
                                <Route path="/settings" element={<Settings />} />
                                <Route path="/codegen" element={<CodegenRecorder />} />
                                <Route path="/pom" element={<POMConverter />} />
                                <Route path="/playwright-server" element={<PlaywrightServer />} />
                              </Routes>
                            </Suspense>
                          </main>
                        </div>
                      </div>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </Suspense>
            <Toaster position="top-right" />
          </Router>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
