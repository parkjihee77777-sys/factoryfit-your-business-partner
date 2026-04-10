/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import ErrorBoundary from './components/ErrorBoundary';

// Lazy load components for better bundle size
const Landing = lazy(() => import('./components/Landing'));
const ApplicationForm = lazy(() => import('./components/ApplicationForm'));
const SubmissionComplete = lazy(() => import('./components/SubmissionComplete'));
const Login = lazy(() => import('./components/Login'));
const Dashboard = lazy(() => import('./components/Dashboard'));
const PaymentSuccess = lazy(() => import('./components/PaymentSuccess'));
const PaymentFail = lazy(() => import('./components/PaymentFail'));
const TermsOfService = lazy(() => import('./components/TermsOfService'));
const PrivacyPolicy = lazy(() => import('./components/PrivacyPolicy'));

const LoadingFallback = () => (
  <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
    <div className="text-primary-container font-headline animate-pulse tracking-[0.3em] uppercase text-xs">Loading_System...</div>
  </div>
);

export default function App() {
  return (
    <ErrorBoundary>
      <Router>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/apply" element={<ApplicationForm />} />
            <Route path="/complete" element={<SubmissionComplete />} />
            <Route path="/login" element={<Login />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/payment/success" element={<PaymentSuccess />} />
            <Route path="/payment/fail" element={<PaymentFail />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
          </Routes>
        </Suspense>
      </Router>
    </ErrorBoundary>
  );
}
