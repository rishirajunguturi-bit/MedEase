import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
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
        <div className="min-h-screen flex flex-col bg-white overflow-x-hidden">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/compare" element={<ComparePage />} />
              <Route path="/symptoms" element={<SymptomGuidancePage />} />
              <Route path="/history" element={<HistoryPage />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </LanguageProvider>
  );
}
