import { BrowserRouter, Route, Routes } from 'react-router-dom';
import SmoothScroll from './components/SmoothScroll';
import DashboardLayout from './layouts/DashboardLayout';
import PublicLayout from './layouts/PublicLayout';
import AboutUsPage from './pages/AboutUsPage';
import ChatPage from './pages/ChatPage';
import ComparePage from './pages/ComparePage';
import Dashboard from './pages/Dashboard';
import HistoryPage from './pages/HistoryPage';
import Home from './pages/Home';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import SymptomGuidancePage from './pages/SymptomGuidancePage';
import { LanguageProvider } from './utils/i18n';

export default function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <SmoothScroll>
          <Routes>
            {/* Public Layout (No Sidebar) */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<AboutUsPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
            </Route>

            {/* Dashboard / Application Layout (With Collapsible Cream Sidebar) */}
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/compare" element={<ComparePage />} />
              <Route path="/symptoms" element={<SymptomGuidancePage />} />
              <Route path="/history" element={<HistoryPage />} />
            </Route>
          </Routes>
        </SmoothScroll>
      </BrowserRouter>
    </LanguageProvider>
  );
}
