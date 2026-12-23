import { Link } from 'react-router-dom';
import { Pill } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
                <Pill className="h-4 w-4" />
              </div>
              <span className="font-display text-base font-bold text-slate-900">
                MedEase
              </span>
            </div>
            <p className="text-sm leading-relaxed text-slate-600">
              Helping patients understand dense medicine leaflets with clear, structured
              explanations and original leaflet references.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Navigation
            </h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/" className="hover:text-teal-700 transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <a href="/#features" className="hover:text-teal-700 transition-colors">
                  Features
                </a>
              </li>
              <li>
                <a href="/#how-it-works" className="hover:text-teal-700 transition-colors">
                  How It Works
                </a>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-teal-700 transition-colors">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link to="/chat" className="hover:text-teal-700 transition-colors">
                  Chat Interface
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Medical Disclaimer
            </h4>
            <p className="text-xs leading-relaxed text-slate-500">
              This application provides simplified explanations of medicine leaflets for
              informational purposes only. It does not replace professional medical advice. Always
              consult a qualified doctor or pharmacist for dosage and treatment decisions.
            </p>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-100 pt-6 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} MedEase. Frontend Phase 1 Prototype.
        </div>
      </div>
    </footer>
  );
}
