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
    <div className="min-h-screen flex flex-col bg-linen">
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-forest sm:text-3xl flex items-center gap-2.5">
            <GitCompare className="h-7 w-7 text-forest" />
            Medicine Comparison
          </h1>
          <p className="text-sm text-ink-secondary">
            Compare two verified medicines side-by-side using their uploaded leaflets or verified external sources.
          </p>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-caution/30 bg-caution-container p-4 text-xs text-caution-ink">
          <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-caution" />
          <span>{t('medicalDisclaimer')}</span>
        </div>

        {docs.length < 2 ? (
          <div className="rounded-xl border border-sand-border bg-surface p-8 text-center space-y-3 shadow-sm">
            <p className="text-sm text-ink-secondary">
              Upload at least two medicine leaflets or packaging images on the Dashboard to compare them.
            </p>
            <Link
              to="/dashboard"
              className="inline-block rounded-lg bg-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-hover"
            >
              Go to {t('dashboard')}
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleCompare}
            className="rounded-xl border border-sand-border bg-surface p-6 shadow-sm grid gap-4 md:grid-cols-12 items-end"
          >
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-ink-subtle mb-1.5">
                Medicine A
              </label>
              <select
                value={docA}
                onChange={(e) => setDocA(e.target.value)}
                className="w-full rounded-xl border border-sand-border bg-subtle/50 px-3 py-2.5 text-sm text-ink focus:border-forest focus:bg-surface focus:outline-none"
              >
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.medicineIdentification?.brand_name || d.name} ({d.name})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-ink-subtle mb-1.5">
                Medicine B
              </label>
              <select
                value={docB}
                onChange={(e) => setDocB(e.target.value)}
                className="w-full rounded-xl border border-sand-border bg-subtle/50 px-3 py-2.5 text-sm text-ink focus:border-forest focus:bg-surface focus:outline-none"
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
                className="w-full rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-hover disabled:opacity-50"
              >
                {loading ? 'Comparing...' : 'Compare'}
              </button>
            </div>
          </form>
        )}

        {loading && (
          <div className="rounded-xl border border-sand-border bg-surface p-6 text-center shadow-sm">
            <LoadingSpinner size="md" label="Retrieving verified comparison data for both medicines..." />
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-container px-4 py-3 text-sm text-danger-ink">
            <AlertTriangle className="h-4 w-4 shrink-0 text-danger" />
            <span>{error}</span>
          </div>
        )}

        {result && result.comparison_status === 'needs_confirmation' && (
          <div className="rounded-xl border border-caution/30 bg-caution-container p-5 text-sm text-caution-ink space-y-2">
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
              <div className="rounded-xl border border-info-border bg-info-container/70 p-5 space-y-2">
                <h2 className="flex items-center gap-2 font-display text-sm font-bold text-info-ink">
                  <Info className="h-4 w-4 text-info" />
                  Key Differences & Important Note
                </h2>
                <ul className="space-y-1 text-xs text-info-ink list-disc pl-5">
                  {result.differences.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Comparison Table */}
            <div className="overflow-x-auto rounded-xl border border-sand-border bg-surface shadow-sm">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-subtle/70 border-b border-sand-border text-ink">
                  <tr>
                    <th className="px-4 py-3 font-semibold w-1/5">Parameter</th>
                    <th className="px-4 py-3 font-semibold w-2/5 text-forest">
                      {result.medicine_a.brand_name}
                    </th>
                    <th className="px-4 py-3 font-semibold w-2/5 text-info">
                      {result.medicine_b.brand_name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-border/70">
                  {rows.map((row) => (
                    <tr key={row.key} className="align-top">
                      <td className="px-4 py-3 font-semibold text-ink bg-subtle/40">
                        {row.label}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary whitespace-pre-line">
                        {result.medicine_a[row.key]}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary whitespace-pre-line">
                        {result.medicine_b[row.key]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Separate Sources */}
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-xl border border-sand-border bg-surface p-5 space-y-3 shadow-sm">
                <h3 className="font-display text-sm font-bold text-forest">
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
                  <p className="text-xs text-ink-subtle">No external or leaflet sources retrieved.</p>
                )}
              </div>

              <div className="rounded-xl border border-sand-border bg-surface p-5 space-y-3 shadow-sm">
                <h3 className="font-display text-sm font-bold text-info">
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
                  <p className="text-xs text-ink-subtle">No external or leaflet sources retrieved.</p>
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
