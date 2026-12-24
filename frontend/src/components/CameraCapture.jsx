import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';

const MAX_CAPTURE_DIMENSION = 1920;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const JPEG_QUALITY = 0.9;
const FALLBACK_JPEG_QUALITY = 0.75;

function mapCameraError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Please allow camera access in your browser settings, or use the file upload option instead.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device. You can still upload a medicine image or PDF file.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera is already in use by another app or could not be started. Close other camera apps and try again.';
  }
  if (name === 'AbortError') {
    return 'Camera startup was interrupted. Please try again.';
  }
  if (name === 'SecurityError') {
    return 'Camera access is blocked by browser security settings. Make sure the app is opened over HTTPS or localhost.';
  }
  return 'Could not access the camera. Please try again or use the file upload option.';
}

function stopMediaStream(stream) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors during cleanup
    }
  });
}

function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size > 0) {
            resolve(blob);
          } else {
            reject(new Error('Failed to create a valid JPEG image from the camera frame.'));
          }
        },
        'image/jpeg',
        quality
      );
    } catch (err) {
      reject(err);
    }
  });
}

export default function CameraCapture({ onCapture, onClose }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const previewUrlRef = useRef(null);
  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const [mode, setMode] = useState('initializing'); // 'initializing' | 'streaming' | 'captured' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState('');
  const [capturedFile, setCapturedFile] = useState(null);
  const [isCapturing, setIsCapturing] = useState(false);

  const releaseStream = useCallback(() => {
    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;

    releaseStream();
    revokePreviewUrl();
    setCapturedPreviewUrl('');
    setCapturedFile(null);
    setErrorMessage('');
    setMode('initializing');

    if (typeof window === 'undefined') {
      setErrorMessage('Camera is not available in this environment.');
      setMode('error');
      return;
    }

    const isLocalhost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '[::1]';

    if (!window.isSecureContext && !isLocalhost) {
      setErrorMessage(
        'Camera access requires a secure connection (HTTPS) or localhost. You can still use the file upload option.'
      );
      setMode('error');
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setErrorMessage(
        'Your browser does not support live camera access. Please upload an image or PDF file instead.'
      );
      setMode('error');
      return;
    }

    let stream = null;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch (preferredErr) {
        const shouldFallback =
          preferredErr?.name === 'OverconstrainedError' ||
          preferredErr?.name === 'ConstraintNotSatisfiedError' ||
          preferredErr?.name === 'NotFoundError';

        if (!shouldFallback) {
          throw preferredErr;
        }

        // Fallback to any available camera when the preferred rear camera is unavailable
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      // Guard against component unmount, camera close, or newer start request while waiting
      if (!isMountedRef.current || requestIdRef.current !== currentRequestId) {
        stopMediaStream(stream);
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // Autoplay may resolve after metadata loads on some mobile browsers
        }
      }

      if (isMountedRef.current && requestIdRef.current === currentRequestId) {
        setMode('streaming');
      }
    } catch (err) {
      if (!isMountedRef.current || requestIdRef.current !== currentRequestId) {
        return;
      }
      releaseStream();
      setErrorMessage(mapCameraError(err));
      setMode('error');
    }
  }, [releaseStream, revokePreviewUrl]);

  useEffect(() => {
    isMountedRef.current = true;
    startCamera();

    const handlePageHide = () => {
      requestIdRef.current += 1;
      releaseStream();
    };

    window.addEventListener('pagehide', handlePageHide);

    return () => {
      isMountedRef.current = false;
      requestIdRef.current += 1;
      window.removeEventListener('pagehide', handlePageHide);
      releaseStream();
      revokePreviewUrl();
    };
  }, [startCamera, releaseStream, revokePreviewUrl]);

  const handleClose = () => {
    requestIdRef.current += 1;
    releaseStream();
    revokePreviewUrl();
    if (onClose) onClose();
  };

  const handleCapture = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || isCapturing) return;

    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;

    if (!sourceWidth || !sourceHeight) {
      setErrorMessage('Camera preview is not ready yet. Please wait a moment and try again.');
      return;
    }

    setIsCapturing(true);
    setErrorMessage('');

    try {
      const scale = Math.min(1, MAX_CAPTURE_DIMENSION / Math.max(sourceWidth, sourceHeight));
      const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
      const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize image capture canvas.');
      }

      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

      let blob = await canvasToJpegBlob(canvas, JPEG_QUALITY);
      if (blob.size > MAX_FILE_SIZE_BYTES) {
        blob = await canvasToJpegBlob(canvas, FALLBACK_JPEG_QUALITY);
      }

      if (blob.size > MAX_FILE_SIZE_BYTES) {
        throw new Error('Captured photo exceeds the maximum allowed size of 10 MB.');
      }

      const fileName = `medicine_capture_${Date.now()}.jpg`;
      const file = new File([blob], fileName, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });

      // Stop the live camera immediately after capturing the frame
      releaseStream();
      revokePreviewUrl();

      const previewUrl = URL.createObjectURL(file);
      previewUrlRef.current = previewUrl;
      setCapturedPreviewUrl(previewUrl);
      setCapturedFile(file);
      setMode('captured');
    } catch (err) {
      setErrorMessage(err?.message || 'Could not capture photo. Please try again.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleRetake = () => {
    startCamera();
  };

  const handleConfirmPhoto = () => {
    if (!capturedFile) {
      setErrorMessage('No valid photo was captured. Please retake the photo.');
      return;
    }
    releaseStream();
    revokePreviewUrl();
    if (onCapture) onCapture(capturedFile);
  };

  return (
    <div className="rounded-xl border border-sand-border bg-surface p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Camera className="h-4 w-4 text-forest" />
          <span>{mode === 'captured' ? 'Review Captured Photo' : 'Take Photo'}</span>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close camera"
          className="inline-flex items-center gap-1 rounded-lg border border-sand-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition hover:bg-subtle hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
          Close Camera
        </button>
      </div>

      {/* Hidden canvas used to capture JPEG frames */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      {/* Live preview / Captured image container */}
      {mode !== 'error' && (
        <div className="relative flex aspect-[4/3] max-h-[60vh] w-full items-center justify-center overflow-hidden rounded-xl border border-sand-border bg-black sm:aspect-video">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-contain ${mode === 'captured' ? 'hidden' : 'block'}`}
          />

          {mode === 'captured' && capturedPreviewUrl && (
            <img
              src={capturedPreviewUrl}
              alt="Captured medicine photo preview"
              className="h-full w-full object-contain"
            />
          )}

          {mode === 'initializing' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 px-4 text-center text-white">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-xs font-medium">Starting camera...</p>
            </div>
          )}
        </div>
      )}

      {/* Camera error message */}
      {errorMessage && (
        <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-container px-4 py-3 text-sm text-danger-ink">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Action buttons */}
      {mode === 'streaming' && (
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={handleCapture}
            disabled={isCapturing}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-hover disabled:opacity-50 sm:w-auto sm:min-w-[180px]"
          >
            <Camera className="h-4 w-4" />
            {isCapturing ? 'Capturing...' : 'Capture Photo'}
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sand-border bg-surface px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-subtle sm:w-auto"
          >
            Cancel
          </button>
        </div>
      )}

      {mode === 'captured' && (
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={handleRetake}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sand-border bg-surface px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-subtle sm:w-auto"
          >
            <RotateCcw className="h-4 w-4" />
            Retake
          </button>
          <button
            type="button"
            onClick={handleConfirmPhoto}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-hover sm:w-auto sm:min-w-[180px]"
          >
            <Check className="h-4 w-4" />
            Use This Photo
          </button>
        </div>
      )}

      {mode === 'error' && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sand-border bg-surface px-3.5 py-2 text-xs font-medium text-ink transition hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try Again
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-forest-hover"
          >
            Back to File Upload
          </button>
        </div>
      )}
    </div>
  );
}
