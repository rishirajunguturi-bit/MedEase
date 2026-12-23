import { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { uploadLeaflet } from '../services/api';
import LoadingSpinner from './LoadingSpinner';

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function FileUpload({ onAnalyze }) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState('');

  const validateAndSetFile = (file) => {
    setError('');
    if (!file) return;

    const lower = file.name.toLowerCase();
    const validType = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validType) {
      setError('Unsupported file format. Please select a PDF, JPG, JPEG, or PNG file.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('File exceeds the maximum allowed size of 10 MB.');
      return;
    }

    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    validateAndSetFile(file);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setProgress(0);
    setStatusText('');
    setError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError('Please select a medicine leaflet file before analyzing.');
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setStatusText('Uploading file to FastAPI backend...');
    setError('');

    try {
      const responseData = await uploadLeaflet(selectedFile, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setProgress(percent);
          if (percent >= 100) {
            setStatusText('Extracting text with PyMuPDF / EasyOCR...');
          }
        }
      });

      setStatusText('Extraction completed!');
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      if (onAnalyze) {
        onAnalyze(responseData);
      }
    } catch (err) {
      setError(err.message || 'Failed to upload and extract medicine leaflet.');
      setProgress(0);
      setStatusText('');
    } finally {
      setIsProcessing(false);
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
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isDragging
            ? 'border-teal-600 bg-teal-50/70'
            : 'border-slate-300 bg-slate-50/70 hover:border-teal-500'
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

        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <UploadCloud className="h-6 w-6" />
        </div>

        <p className="text-sm font-semibold text-slate-800">
          Drag and drop your medicine leaflet here
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Supported formats: PDF, JPG, JPEG, PNG (Max 10 MB)
        </p>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isProcessing}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
        >
          Choose File
        </button>
      </div>

      {/* Selected File Preview */}
      {selectedFile && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              {selectedFile.name.toLowerCase().endsWith('.pdf') ? (
                <FileText className="h-5 w-5" />
              ) : (
                <ImageIcon className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{selectedFile.name}</p>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <span>{formatBytes(selectedFile.size)}</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                <span>Ready to upload</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRemoveFile}
            disabled={isProcessing}
            aria-label="Remove selected file"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        </div>
      )}

      {/* Upload & Extraction Progress UI */}
      {isProcessing && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <LoadingSpinner size="sm" label={statusText || 'Processing...'} />
            <span className="text-xs font-semibold text-teal-800">{progress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-teal-100">
            <div
              className="h-full rounded-full bg-teal-700 transition-all duration-200"
              style={{ width: `${Math.max(progress, 10)}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        onClick={handleAnalyze}
        disabled={!selectedFile || isProcessing}
        className="w-full rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isProcessing ? 'Processing Leaflet...' : 'Analyze Leaflet'}
      </button>
    </div>
  );
}
