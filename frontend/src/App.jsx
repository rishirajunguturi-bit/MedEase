import { BrowserRouter, Route, Routes } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import PublicLayout from './layouts/PublicLayout';
import ChatPage from './pages/ChatPage';
import ComparePage from './pages/ComparePage';
import Dashboard from './pages/Dashboard';
import HistoryPage from './pages/HistoryPage';
import Home from './pages/Home';
import SymptomGuidancePage from './pages/SymptomGuidancePage';
import { LanguageProvider } from './utils/i18n';

export default function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Layout (No Sidebar) */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Home />} />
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
      </BrowserRouter>
    </LanguageProvider>
  );
}
