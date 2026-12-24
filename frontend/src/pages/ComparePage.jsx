import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, GitCompare, Info, ShieldCheck } from 'lucide-react';
import Footer from '../components/Footer';
import LoadingSpinner from '../components/LoadingSpinner';
import SourceCitation from '../components/SourceCitation';
import { compareMedicines } from '../services/api';
import { useLanguage } from '../utils/i18n';

const STORAGE_KEY = 'medicine_simplifier_recent_docs';

export default function ComparePage() {
  const { language, t } = useLanguage();
  const [docs, setDocs] = useState([]);
  const [docA, setDocA] = useState('');
  const [docB, setDocB] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      setDocs(saved);
      if (saved.length >= 2) {
        setDocA(saved[0].id);
        setDocB(saved[1].id);
      }
    } catch {
      setDocs([]);
    }
  }, []);

  const handleCompare = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    if (!docA || !docB) {
      setError('Please select two uploaded medicines to compare.');
      return;
    }
    if (docA === docB) {
      setError('Please select two different medicine documents.');
      return;
    }

    setLoading(true);
    try {
      const data = await compareMedicines({
        documentIdA: docA,
        documentIdB: docB,
        language,
      });
      setResult(data);
    } catch (err) {
      setError(err.message || 'Could not compare medicines.');
    } finally {
      setLoading(false);
    }
  };

  const rows = [
    { key: 'brand_name', label: 'Brand Name' },
    { key: 'active_ingredient', label: 'Active Ingredient' },
    { key: 'strength', label: 'Strength' },
    { key: 'dosage_form', label: 'Dosage Form' },
    { key: 'manufacturer', label: 'Manufacturer' },
    { key: 'uses', label: 'Documented Uses' },
    { key: 'side_effects', label: 'Common Side Effects' },
    { key: 'warnings_and_precautions', label: 'Warnings & Precautions' },
    { key: 'interactions', label: 'Known Interactions' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/60">
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl flex items-center gap-2.5">
            <GitCompare className="h-7 w-7 text-teal-700" />
            Medicine Comparison
          </h1>
          <p className="text-sm text-slate-600">
            Compare two verified medicines side-by-side using their uploaded leaflets or verified external sources.
          </p>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950">
          <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-amber-700" />
          <span>{t('medicalDisclaimer')}</span>
        </div>

        {docs.length < 2 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">
              Upload at least two medicine leaflets or packaging images on the Dashboard to compare them.
            </p>
            <Link
              to="/dashboard"
              className="inline-block rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Go to {t('dashboard')}
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleCompare}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm grid gap-4 md:grid-cols-12 items-end"
          >
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Medicine A
              </label>
              <select
                value={docA}
                onChange={(e) => setDocA(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"
              >
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.medicineIdentification?.brand_name || d.name} ({d.name})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Medicine B
              </label>
              <select
                value={docB}
                onChange={(e) => setDocB(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"
              >
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.medicineIdentification?.brand_name || d.name} ({d.name})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {loading ? 'Comparing...' : 'Compare'}
              </button>
            </div>
          </form>
        )}

        {loading && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
            <LoadingSpinner size="md" label="Retrieving verified comparison data for both medicines..." />
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && result.comparison_status === 'needs_confirmation' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950 space-y-2">
            <p className="font-semibold">{result.message}</p>
            <p className="text-xs">
              Open each document in the Chat page and click &ldquo;Confirm / Edit&rdquo; in the Medicine Identified card.
            </p>
          </div>
        )}

        {result && result.comparison_status === 'success' && (
          <div className="space-y-6">
            {/* Key Differences */}
            {result.differences?.length > 0 && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 space-y-2">
                <h2 className="flex items-center gap-2 font-display text-sm font-bold text-blue-950">
                  <Info className="h-4 w-4 text-blue-700" />
                  Key Differences & Important Note
                </h2>
                <ul className="space-y-1 text-xs text-blue-900 list-disc pl-5">
                  {result.differences.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Comparison Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="px-4 py-3 font-semibold w-1/5">Parameter</th>
                    <th className="px-4 py-3 font-semibold w-2/5 text-teal-800">
                      {result.medicine_a.brand_name}
                    </th>
                    <th className="px-4 py-3 font-semibold w-2/5 text-blue-800">
                      {result.medicine_b.brand_name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr key={row.key} className="align-top">
                      <td className="px-4 py-3 font-semibold text-slate-700 bg-slate-50/40">
                        {row.label}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-pre-line">
                        {result.medicine_a[row.key]}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-pre-line">
                        {result.medicine_b[row.key]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Separate Sources */}
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-teal-800">
                  Sources — {result.medicine_a.brand_name}
                </h3>
                {result.sources_a?.length > 0 ? (
                  result.sources_a.map((s, idx) => (
                    <SourceCitation
                      key={idx}
                      sourceType={s.source_type}
                      source={s.source_title}
                      section={s.section_name}
                      page={s.page_number}
                      organization={s.organization}
                      url={s.url}
                      sourceCategory={s.source_category}
                      retrievalDate={s.retrieval_date}
                    />
                  ))
                ) : (
                  <p className="text-xs text-slate-500">No external or leaflet sources retrieved.</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-blue-800">
                  Sources — {result.medicine_b.brand_name}
                </h3>
                {result.sources_b?.length > 0 ? (
                  result.sources_b.map((s, idx) => (
                    <SourceCitation
                      key={idx}
                      sourceType={s.source_type}
                      source={s.source_title}
                      section={s.section_name}
                      page={s.page_number}
                      organization={s.organization}
                      url={s.url}
                      sourceCategory={s.source_category}
                      retrievalDate={s.retrieval_date}
                    />
                  ))
                ) : (
                  <p className="text-xs text-slate-500">No external or leaflet sources retrieved.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <Footer />
    </div>
  );
}
