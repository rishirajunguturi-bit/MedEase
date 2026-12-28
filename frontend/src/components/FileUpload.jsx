import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { getJobStatus, retryJob, uploadLeaflet } from '../services/api';
import { useLanguage } from '../utils/i18n';
import CameraCapture from './CameraCapture';
import LoadingSpinner from './LoadingSpinner';

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const PIPELINE_STAGES = [
  { key: 'UPLOADED', label: 'Document uploaded' },
  { key: 'EXTRACTING', label: 'Extracting document text' },
  { key: 'IDENTIFYING', label: 'Identifying medicine' },
  { key: 'INDEXING', label: 'Preparing document search' },
  { key: 'GENERATING_SUMMARY', label: 'Generating medicine summary' },
  { key: 'EXTRACTING_PRECAUTIONS', label: 'Extracting important precautions' },
];

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function FileUpload({ onAnalyze }) {
  const { t } = useLanguage();
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [jobState, setJobState] = useState(null);
  const [completedStages, setCompletedStages] = useState([]);
  const [failedJobId, setFailedJobId] = useState(null);
  const [error, setError] = useState('');
  const pollTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  const validateAndSetFile = (file) => {
    setError('');
    if (!file) return false;

    const lower = file.name.toLowerCase();
    const validType = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validType) {
      setError('Unsupported file format. Please select a PDF, JPG, JPEG, or PNG file.');
      return false;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('File exceeds the maximum allowed size of 10 MB.');
      return false;
    }

    setSelectedFile(file);
    return true;
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    validateAndSetFile(file);
  };

  const handleRemoveFile = () => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    setSelectedFile(null);
    setUploadPercent(0);
    setJobState(null);
    setCompletedStages([]);
    setFailedJobId(null);
    setError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const startPollingJob = (jobId) => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      try {
        const job = await getJobStatus(jobId);
        setJobState(job.status);
        setCompletedStages(job.completed_stages || []);

        if (job.status === 'COMPLETED' && job.result) {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          setIsProcessing(false);
          setSelectedFile(null);
          setFailedJobId(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
          if (onAnalyze) onAnalyze(job.result);
        } else if (job.status === 'FAILED') {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          setIsProcessing(false);
          setFailedJobId(jobId);
          setError(job.error || 'Document processing failed. You can retry safely.');
        }
      } catch (err) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
        setIsProcessing(false);
        setError(err.message || t('networkError'));
      }
    }, 1200);
  };

  const handleAnalyze = async (fileOverride = null) => {
    const fileToUpload = fileOverride || selectedFile;
    if (!fileToUpload || isProcessing) {
      if (!fileToUpload) setError('Please select a medicine leaflet file before analyzing.');
      return;
    }

    setIsProcessing(true);
    setUploadPercent(0);
    setJobState('UPLOADING');
    setCompletedStages([]);
    setFailedJobId(null);
    setError('');

    try {
      const responseData = await uploadLeaflet(fileToUpload, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadPercent(percent);
        }
      });

      if (responseData.processing_id) {
        setJobState(responseData.status || 'UPLOADED');
        setCompletedStages([responseData.status || 'UPLOADED']);
        startPollingJob(responseData.processing_id);
      } else {
        setIsProcessing(false);
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (onAnalyze) onAnalyze(responseData);
      }
    } catch (err) {
      setError(err.message || t('networkError'));
      setUploadPercent(0);
      setJobState(null);
      setIsProcessing(false);
    }
  };

  const handleCameraCapture = (file) => {
    setIsCameraOpen(false);
    if (validateAndSetFile(file)) {
      handleAnalyze(file);
    }
  };

  const handleRetry = async () => {
    if (!failedJobId) return;
    setError('');
    setIsProcessing(true);
    setJobState('UPLOADED');
    setCompletedStages(['UPLOADED']);
    try {
      await retryJob(failedJobId);
      startPollingJob(failedJobId);
    } catch (err) {
      setIsProcessing(false);
      setError(err.message || 'Retry failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          isDragging
            ? 'border-forest bg-forest-container/70'
            : 'border-sand-outline/60 bg-subtle/50 hover:border-forest'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={(e) => validateAndSetFile(e.target.files?.[0])}
          className="hidden"
          disabled={isProcessing}
        />

        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-forest-container text-forest">
          <UploadCloud className="h-5 w-5" />
        </div>

        <p className="text-sm font-semibold text-ink">{t('dragDropText')}</p>
        <p className="mt-0.5 text-xs text-ink-subtle">{t('supportedFormatsText')}</p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="inline-flex items-center gap-2 rounded-lg border border-sand-border bg-surface px-4 py-2 text-sm font-medium text-ink shadow-sm transition hover:bg-subtle disabled:opacity-50"
          >
            {t('chooseFile')}
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setIsCameraOpen(true);
            }}
            disabled={isProcessing}
            className="inline-flex items-center gap-2 rounded-lg border border-sand-border bg-surface px-4 py-2 text-sm font-medium text-ink shadow-sm transition hover:border-forest hover:bg-subtle disabled:opacity-50"
          >
            <Camera className="h-4 w-4 text-forest" />
            Take Photo
          </button>
        </div>
      </div>

      {/* Live Camera Capture Interface */}
      {isCameraOpen && !isProcessing && (
        <CameraCapture
          onCapture={handleCameraCapture}
          onClose={() => setIsCameraOpen(false)}
        />
      )}

      {/* Selected File Preview */}
      {selectedFile && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sand-border bg-surface p-4 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                selectedFile.name.toLowerCase().endsWith('.pdf')
                  ? 'bg-info-container text-info'
                  : 'bg-plum-container text-plum'
              }`}
            >
              {selectedFile.name.toLowerCase().endsWith('.pdf') ? (
                <FileText className="h-5 w-5" />
              ) : (
                <ImageIcon className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{selectedFile.name}</p>
              <p className="text-xs text-ink-subtle flex items-center gap-1.5">
                <span>{formatBytes(selectedFile.size)}</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-verified" />
                <span>{t('readyToUpload')}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRemoveFile}
            disabled={isProcessing}
            aria-label="Remove selected file"
            className="inline-flex items-center gap-1 rounded-lg border border-sand-border px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition hover:border-danger/30 hover:bg-danger-container hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t('remove')}
          </button>
        </div>
      )}

      {/* Real Backend Processing Stages */}
      {isProcessing && (
        <div className="rounded-xl border border-verified-border bg-sage-container p-4 space-y-3">
          <div className="flex items-center justify-between">
            <LoadingSpinner
              size="sm"
              label={
                jobState === 'UPLOADING'
                  ? `Uploading document (${uploadPercent}%)...`
                  : 'Processing document in background...'
              }
            />
          </div>
          <ul className="space-y-1.5 text-xs">
            {PIPELINE_STAGES.map((st, idx) => {
              const isCurrent = jobState === st.key;
              const stageIdx = PIPELINE_STAGES.findIndex((s) => s.key === jobState);
              const isDone =
                completedStages.includes('COMPLETED') ||
                (completedStages.includes(st.key) && !isCurrent) ||
                (stageIdx > idx);
              return (
                <li key={st.key} className="flex items-center gap-2">
                  {isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-verified shrink-0" />
                  ) : isCurrent ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-forest shrink-0" />
                  ) : (
                    <span className="h-3.5 w-3.5 rounded-full border border-sand-outline shrink-0" />
                  )}
                  <span
                    className={
                      isDone
                        ? 'font-medium text-forest-ink'
                        : isCurrent
                        ? 'font-semibold text-forest'
                        : 'text-ink-subtle'
                    }
                  >
                    {st.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {failedJobId && error && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-container"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Processing
          </button>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-container px-4 py-3 text-sm text-danger-ink">
          <XCircle className="h-4 w-4 mt-0.5 shrink-0 text-danger" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        onClick={() => handleAnalyze()}
        disabled={!selectedFile || isProcessing}
        className="w-full rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isProcessing ? t('processingLeaflet') : t('analyzeLeaflet')}
      </button>
    </div>
  );
}
