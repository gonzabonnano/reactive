import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Delete,
  Dumbbell,
  Flame,
  Hash,
  Loader2,
  QrCode,
  RefreshCw,
  SwitchCamera,
} from 'lucide-react';
import jsQR from 'jsqr';
import {
  formatLocalTimeHHMM,
  parseMemberQrPayload,
  toLocalIsoDate,
} from '../lib/attendanceUtils';
import { fetchTodayCheckIns, performMemberCheckIn } from '../lib/gymService';
import { cleanDni, getPaymentStatusLabel } from '../lib/utils';
import { CheckInFeedItem, CheckInResult } from '../types';

interface CheckInKioskPageProps {
  onBack: () => void;
}

type CheckInMode = 'camera' | 'dni';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function playFeedbackTone(kind: 'success' | 'repeat' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (kind === 'repeat') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.setValueAtTime(190, now + 0.12);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 400);
  } catch {
    // Audio feedback is optional
  }
}

export const CheckInKioskPage: React.FC<CheckInKioskPageProps> = ({ onBack }) => {
  const [mode, setMode] = useState<CheckInMode>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraAttempt, setCameraAttempt] = useState(0);

  const [dniInput, setDniInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<CheckInResult | null>(null);

  const [todayFeed, setTodayFeed] = useState<CheckInFeedItem[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [clockText, setClockText] = useState(() => formatLocalTimeHHMM(new Date()));

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const lastScannedRef = useRef<{ payload: string; at: number } | null>(null);
  const modeRef = useRef<CheckInMode>(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const todayIso = toLocalIsoDate(new Date());
  const dateHeading = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  const loadFeed = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const items = await fetchTodayCheckIns(toLocalIsoDate(new Date()));
      setTodayFeed(items);
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
    const clockId = window.setInterval(() => {
      setClockText(formatLocalTimeHHMM(new Date()));
    }, 15000);
    const feedId = window.setInterval(() => {
      void loadFeed();
    }, 30000);
    return () => {
      window.clearInterval(clockId);
      window.clearInterval(feedId);
    };
  }, [loadFeed]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const ensureVideoActive = useCallback(() => {
    if (modeRef.current !== 'camera') return;
    const stream = streamRef.current;
    const video = videoRef.current;
    const hasLiveTrack = Boolean(
      stream && stream.getVideoTracks().some((track) => track.readyState === 'live'),
    );

    if (!hasLiveTrack) {
      setCameraAttempt((n) => n + 1);
      return;
    }

    if (video && stream) {
      if (video.srcObject !== stream) {
        video.srcObject = stream;
      }
      if (video.paused || video.readyState < 2) {
        void video.play().catch(() => undefined);
      }
    }
  }, []);

  const scheduleAutoClear = useCallback(
    (ms = 4800) => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      resetTimerRef.current = window.setTimeout(() => {
        setResult(null);
        setErrorMsg(null);
        busyRef.current = false;
        window.requestAnimationFrame(() => {
          ensureVideoActive();
        });
      }, ms);
    },
    [ensureVideoActive],
  );

  const dismissResultNow = useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setResult(null);
    setErrorMsg(null);
    busyRef.current = false;
    window.requestAnimationFrame(() => {
      ensureVideoActive();
    });
  }, [ensureVideoActive]);

  useEffect(() => {
    return () => {
      stopCamera();
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, [stopCamera]);

  const handleCheckInSubmit = useCallback(
    async (rawValue: string, source: 'qr' | 'dni') => {
      if (busyRef.current) return;
      const validDni = parseMemberQrPayload(rawValue);
      if (!validDni) {
        setErrorMsg(
          source === 'qr'
            ? 'El QR escaneado no pertenece a REACTIVE.'
            : 'Ingresá un DNI válido (mínimo 6 dígitos).',
        );
        playFeedbackTone('error');
        scheduleAutoClear(3200);
        return;
      }

      busyRef.current = true;
      setSubmitting(true);
      setErrorMsg(null);
      try {
        const response = await performMemberCheckIn(rawValue, source);
        setResult(response);
        setDniInput('');
        playFeedbackTone(response.alreadyCheckedIn ? 'repeat' : 'success');
        void loadFeed();
        scheduleAutoClear(5000);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo registrar el ingreso. Intentá nuevamente.';
        setErrorMsg(message);
        playFeedbackTone('error');
        scheduleAutoClear(3600);
      } finally {
        setSubmitting(false);
      }
    },
    [loadFeed, scheduleAutoClear],
  );

  // Camera lifecycle + continuous jsQR scanning loop
  useEffect(() => {
    if (mode !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraState('starting');
    setCameraError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError(
        'Este navegador no permite abrir la cámara acá. Podés registrar tu entrada usando tu DNI.',
      );
      return;
    }

    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        if (cancelled) return;
        setCameraState('active');

        scanTimerRef.current = window.setInterval(() => {
          if (cancelled || busyRef.current) return;
          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (!v || !canvas) return;
          const stream = streamRef.current;
          if (stream && v.srcObject !== stream) {
            v.srcObject = stream;
            void v.play().catch(() => undefined);
          }
          if (v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) {
            return;
          }

          const targetW = Math.min(480, v.videoWidth);
          const scale = targetW / v.videoWidth;
          const targetH = Math.round(v.videoHeight * scale);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }

          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(v, 0, 0, targetW, targetH);
          const imageData = ctx.getImageData(0, 0, targetW, targetH);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });

          if (decoded?.data) {
            const payload = decoded.data.trim();
            const nowMs = Date.now();
            if (
              lastScannedRef.current &&
              lastScannedRef.current.payload === payload &&
              nowMs - lastScannedRef.current.at < 5000
            ) {
              return;
            }
            lastScannedRef.current = { payload, at: nowMs };
            void handleCheckInSubmit(payload, 'qr');
          }
        }, 140);
      } catch (err) {
        if (cancelled) return;
        setCameraState('error');
        const name = (err as { name?: string } | null)?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'No se concedió permiso para usar la cámara. Habilitalo en el navegador o usá tu DNI.',
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError('No se detectó una cámara en este dispositivo. Usá el ingreso con DNI.');
        } else {
          setCameraError('No pudimos iniciar la cámara. Reintentá o marcá entrada con tu DNI.');
        }
      }
    })();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [mode, facingMode, cameraAttempt, stopCamera, handleCheckInSubmit]);

  const handleDniFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleCheckInSubmit(dniInput, 'dni');
  };

  const appendDigit = (digit: string) => {
    setErrorMsg(null);
    setDniInput((prev) => (prev.length >= 10 ? prev : `${prev}${digit}`));
  };

  const removeLastDigit = () => {
    setErrorMsg(null);
    setDniInput((prev) => prev.slice(0, -1));
  };

  const paymentTone =
    result?.member.paymentStatus === 'vencido'
      ? {
          text: 'text-red-400',
          label: `${getPaymentStatusLabel('vencido')} · Pasar por recepción`,
        }
      : result?.member.paymentStatus === 'por_vencer'
      ? {
          text: 'text-amber-300',
          label: `${getPaymentStatusLabel('por_vencer')} · Vence ${result.member.nextDueDate.slice(8, 10)}/${result.member.nextDueDate.slice(5, 7)}`,
        }
      : {
          text: 'text-emerald-400',
          label: 'Cuota al día',
        };

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-white flex flex-col font-sans">
      {/* Subtle brand top line */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-[#005cf8] via-[#4E744B] to-[#C2184C] shrink-0"
      />

      {/* Minimal 3-zone top bar */}
      <header className="border-b border-white/10 bg-[#0A0A0C]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <img
            src="/assets/brand/reactive_logo_white.png"
            alt="REACTIVE"
            className="h-5 sm:h-6 w-auto object-contain shrink-0"
          />

          <div className="hidden sm:flex items-center gap-2 text-xs text-neutral-400 capitalize whitespace-nowrap">
            <span>{dateHeading}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-white font-semibold">{clockText}</span>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>
        </div>
      </header>

      {/* Main Kiosk Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Primary Check-In Panel */}
          <section className="lg:col-span-7 space-y-5">
            <div className="space-y-1.5">
              <h1 className="font-sheet italic text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-white leading-tight text-balance">
                Check-in del club
              </h1>
              <p className="text-sm text-neutral-400">
                Mostrá tu QR personal a la cámara o ingresá tu DNI. Cada ingreso marca la tilde en tu calendario y cuenta como rutina.
              </p>
            </div>

            {/* Interactive Mode Switcher */}
            <div
              role="tablist"
              aria-label="Método de check-in"
              className="grid grid-cols-2 gap-1.5 p-1 bg-[#12151B] rounded-xl border border-white/10 max-w-sm"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'camera'}
                onClick={() => {
                  modeRef.current = 'camera';
                  setMode('camera');
                  dismissResultNow();
                }}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'camera'
                    ? 'bg-[#005cf8] text-white shadow-sm'
                    : 'text-neutral-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <QrCode className="w-4 h-4" />
                Escanear QR
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'dni'}
                onClick={() => {
                  modeRef.current = 'dni';
                  setMode('dni');
                  dismissResultNow();
                }}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'dni'
                    ? 'bg-[#005cf8] text-white shadow-sm'
                    : 'text-neutral-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Hash className="w-4 h-4" />
                Ingresar DNI
              </button>
            </div>

            {/* Confirmation / Result Card */}
            {result && (
              <div
                role="status"
                aria-live="polite"
                className="bg-[#111419] border border-emerald-500/40 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xl"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <div className="w-20 h-20 rounded-full overflow-hidden bg-[#1A1E26] border-2 border-emerald-400/70 flex items-center justify-center shrink-0">
                    {result.member.avatarUrl ? (
                      <img
                        src={result.member.avatarUrl}
                        alt={result.member.fullName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-sheet italic text-3xl font-extrabold text-white">
                        {getInitials(result.member.fullName)}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>
                        {result.alreadyCheckedIn
                          ? 'Ya marcaste entrada hoy'
                          : 'Entrada registrada · Cuenta como rutina'}
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-white truncate">
                      {result.member.fullName}
                    </h2>
                    <p className="text-xs text-neutral-400 font-mono tabular-nums">
                      {result.checkIn.time} hs · {result.checkIn.source === 'qr' ? 'QR personal' : 'DNI'} ·{' '}
                      <span className={paymentTone.text}>{paymentTone.label}</span>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-5 border-t border-white/10">
                  <div>
                    <div className="flex items-center gap-2">
                      <Flame className="w-5 h-5 text-[#6EA8FF] shrink-0" />
                      <span className="font-sheet italic text-3xl font-extrabold text-white tabular-nums">
                        {result.stats.weeklyStreak}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400 mt-1">
                      {result.stats.weeklyStreak === 1 ? 'Semana seguida' : 'Semanas seguidas'}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <Dumbbell className="w-5 h-5 text-emerald-400 shrink-0" />
                      <span className="font-sheet italic text-3xl font-extrabold text-white tabular-nums">
                        {result.stats.routinesThisYear}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400 mt-1 font-mono tabular-nums">
                      Rutinas en {todayIso.slice(0, 4)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={dismissResultNow}
                  className="w-full min-h-[48px] rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-sm font-semibold transition-colors"
                >
                  Siguiente socio
                </button>
              </div>
            )}

            {/* Keep <video> mounted while in camera mode so MediaStream never detaches between scans */}
            {mode === 'camera' && (
              <div
                aria-hidden={Boolean(result)}
                className={`bg-[#111419] border border-white/10 rounded-2xl overflow-hidden shadow-xl ${
                  result
                    ? 'fixed -left-[9999px] top-0 w-[320px] opacity-0 invisible pointer-events-none'
                    : ''
                }`}
              >
                <div className="relative aspect-[4/3] sm:aspect-[16/11] bg-black flex items-center justify-center overflow-hidden">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`w-full h-full object-cover ${
                      facingMode === 'user' ? 'scale-x-[-1]' : ''
                    } ${cameraState === 'active' ? 'opacity-100' : 'opacity-0'}`}
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  {cameraState === 'active' && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <div className="relative w-52 h-52 sm:w-64 sm:h-64 rounded-2xl border-2 border-white/40 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]">
                        <span className="absolute -top-0.5 -left-0.5 w-7 h-7 border-t-4 border-l-4 border-[#005cf8] rounded-tl-xl" />
                        <span className="absolute -top-0.5 -right-0.5 w-7 h-7 border-t-4 border-r-4 border-[#005cf8] rounded-tr-xl" />
                        <span className="absolute -bottom-0.5 -left-0.5 w-7 h-7 border-b-4 border-l-4 border-[#005cf8] rounded-bl-xl" />
                        <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 border-b-4 border-r-4 border-[#005cf8] rounded-br-xl" />
                      </div>
                    </div>
                  )}

                  {submitting && (
                    <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-sm text-white">
                      <Loader2 className="w-8 h-8 animate-spin text-[#6EA8FF]" />
                      <span>Validando ingreso...</span>
                    </div>
                  )}

                  {cameraState === 'starting' && !submitting && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-neutral-300">
                      <Loader2 className="w-7 h-7 animate-spin text-[#6EA8FF]" />
                      <p className="text-sm">Activando cámara para escanear QR...</p>
                    </div>
                  )}

                  {cameraState === 'error' && !submitting && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                      <CameraOff className="w-10 h-10 text-neutral-400" />
                      <p className="text-sm text-neutral-200 max-w-sm leading-relaxed">
                        {cameraError}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setCameraAttempt((n) => n + 1)}
                          className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white transition-colors"
                        >
                          <Camera className="w-4 h-4" />
                          Reintentar cámara
                        </button>
                        <button
                          type="button"
                          onClick={() => setMode('dni')}
                          className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-xs font-semibold text-white transition-colors"
                        >
                          <Hash className="w-4 h-4" />
                          Ingresar DNI
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Camera bottom controls */}
                <div className="px-4 py-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-neutral-400">
                    {cameraState === 'active'
                      ? 'Apuntá el QR de tu credencial al recuadro'
                      : 'También podés marcar entrada con tu DNI'}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 transition-colors whitespace-nowrap"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    Cambiar cámara
                  </button>
                </div>
              </div>
            )}

            {/* Touch-friendly DNI Fallback Form & Keypad */}
            {!result && mode === 'dni' && (
              <form
                onSubmit={handleDniFormSubmit}
                className="bg-[#111419] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl"
              >
                <div>
                  <label
                    htmlFor="checkin-dni-input"
                    className="block text-xs font-medium text-neutral-300 mb-2"
                  >
                    Ingresá tu DNI (sin puntos)
                  </label>
                  <input
                    id="checkin-dni-input"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    autoComplete="off"
                    value={dniInput}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setDniInput(cleanDni(e.target.value));
                    }}
                    placeholder="Ej: 40123456"
                    className="w-full h-14 px-4 rounded-xl bg-[#0A0A0C] border border-white/20 focus:border-[#005cf8] focus:ring-2 focus:ring-[#005cf8]/25 focus:outline-none text-2xl font-mono tabular-nums tracking-wider text-center text-white placeholder:text-neutral-600"
                  />
                </div>

                {/* Numeric Touch Keypad */}
                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => appendDigit(digit)}
                      className="min-h-[54px] rounded-xl bg-white/5 hover:bg-white/10 active:bg-white/15 border border-white/10 text-xl font-mono font-bold text-white tabular-nums transition-colors"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setDniInput('');
                    }}
                    className="min-h-[54px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-300 transition-colors"
                  >
                    Limpiar
                  </button>
                  <button
                    type="button"
                    onClick={() => appendDigit('0')}
                    className="min-h-[54px] rounded-xl bg-white/5 hover:bg-white/10 active:bg-white/15 border border-white/10 text-xl font-mono font-bold text-white tabular-nums transition-colors"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={removeLastDigit}
                    aria-label="Borrar último dígito"
                    className="min-h-[54px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 inline-flex items-center justify-center text-neutral-200 transition-colors"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting || dniInput.length < 6}
                  className="w-full min-h-[52px] rounded-xl bg-[#005cf8] hover:bg-[#004ad1] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Registrando entrada...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Marcar entrada
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Inline error feedback */}
            {errorMsg && !result && (
              <div
                role="alert"
                className="rounded-xl bg-red-500/10 border border-red-500/35 px-4 py-3 text-sm text-red-300 flex items-center gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </section>

          {/* Today's Arrivals Feed */}
          <aside className="lg:col-span-5 bg-[#111419] border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white">Ingresos de hoy</h2>
                <p className="text-xs text-neutral-400 font-mono tabular-nums mt-0.5">
                  {todayFeed.length} {todayFeed.length === 1 ? 'asistencia' : 'asistencias'} · {todayIso.split('-').reverse().join('/')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadFeed()}
                aria-label="Actualizar ingresos de hoy"
                className="min-w-[40px] min-h-[40px] rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${loadingFeed ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {loadingFeed && todayFeed.length === 0 ? (
              <div className="py-12 px-5 flex items-center justify-center gap-2 text-xs text-neutral-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Cargando ingresos...</span>
              </div>
            ) : todayFeed.length === 0 ? (
              <div className="py-12 px-5 text-center space-y-1.5">
                <Clock className="w-7 h-7 text-neutral-600 mx-auto" />
                <p className="text-sm text-neutral-300 font-medium">Todavía no hay ingresos hoy</p>
                <p className="text-xs text-neutral-500">
                  Cuando alguien escanee su QR o cargue su DNI aparecerá acá al instante.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/10 max-h-[520px] overflow-y-auto">
                {todayFeed.map((item) => (
                  <li
                    key={item.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-[#1D222B] border border-white/10 flex items-center justify-center shrink-0">
                        {item.avatarUrl ? (
                          <img
                            src={item.avatarUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[11px] font-bold text-neutral-200">
                            {getInitials(item.fullName)}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {item.fullName}
                        </p>
                        <p className="text-xs text-neutral-400 font-mono tabular-nums">
                          {item.source === 'qr' ? 'QR' : 'DNI'}
                          {item.paymentStatus === 'vencido' && (
                            <span className="text-red-400 font-sans"> · Cuota vencida</span>
                          )}
                          {item.paymentStatus === 'por_vencer' && (
                            <span className="text-amber-300 font-sans"> · Por vencer</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <span className="text-xs font-mono tabular-nums text-neutral-300 shrink-0">
                      {item.time}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
};
