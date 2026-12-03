import { useEffect, useRef, useState } from 'react';
import { KeyRound, ShieldCheck, Clock, RefreshCw } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client';

interface Props {
  assignmentId: number;
  purpose: 'pickup' | 'delivery';
}

interface OtpResponse {
  assignmentId: number;
  purpose: string;
  otp: string;
  expiresAt: string;
  remainingGenerations: number;
  maxAttempts: number;
}

export function AssignmentOtpGenerator({
  assignmentId,
  purpose
}: Props) {
  const [result, setResult] = useState<OtpResponse | null>(null);
  const [now, setNow] = useState(Date.now());
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const busy = useRef(false);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      active.current = false;
      window.clearInterval(timer);
    };
  }, []);

  const expiry = result
    ? new Date(result.expiresAt).getTime()
    : 0;

  const secondsLeft = Math.max(
    0,
    Math.ceil((expiry - now) / 1000)
  );

  const cooldown = Math.max(
    0,
    Math.ceil((cooldownUntil - now) / 1000)
  );

  const exhausted = result?.remainingGenerations === 0;

  const generate = async () => {
    if (busy.current || cooldown > 0 || exhausted) return;

    if (result && secondsLeft > 0) {
      const confirmed = window.confirm(
        'Generating a new OTP invalidates the previous code. Continue?'
      );

      if (!confirmed) return;
    }

    busy.current = true;
    setLoading(true);
    setError('');

    try {
      const response = await apiClient.post<OtpResponse>(
        `/api/assignment-otp/${assignmentId}/${purpose}`
      );

      if (!active.current) return;

      setResult(response.data);
      setNow(Date.now());
      setCooldownUntil(Date.now() + 60000);
    } catch (err) {
      if (active.current) {
        setError(extractErrorMessage(err));
      }
    } finally {
      busy.current = false;

      if (active.current) {
        setLoading(false);
      }
    }
  };

  const label = purpose === 'pickup' ? 'Pickup' : 'Delivery';

  const formattedTime =
    `${Math.floor(secondsLeft / 60)}:` +
    String(secondsLeft % 60).padStart(2, '0');

  return (
    <section className="bg-white rounded-2xl border border-emerald-200 p-6 space-y-4">

      <h2 className="font-semibold text-slate-900 flex items-center gap-2">
        <KeyRound className="w-5 h-5 text-emerald-600" />
        {label} OTP Verification
      </h2>

      <p className="text-sm text-slate-600">
        Generate a four-digit verification code when the assigned
        volunteer is physically present. Share it only after
        confirming the food handover.
      </p>

      {result && secondsLeft > 0 && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-3">

          <p className="text-sm font-medium text-emerald-800">
            Your {label} OTP
          </p>

          <div className="flex justify-center gap-3">
            {result.otp.split('').map((digit, index) => (
              <span
                key={index}
                className="w-12 h-14 flex items-center justify-center bg-white rounded-lg border border-emerald-300 text-3xl font-bold text-emerald-800"
              >
                {digit}
              </span>
            ))}
          </div>

          <div className="flex justify-center items-center gap-2 text-sm text-emerald-700">
            <Clock className="w-4 h-4" />
            Expires in {formattedTime}
          </div>

          <p className="text-xs text-slate-600">
            Do not share this code with anyone other than
            the assigned volunteer at handover.
          </p>
        </div>
      )}

      {result && secondsLeft === 0 && (
        <p className="rounded-lg bg-amber-50 text-amber-800 p-3 text-sm">
          This OTP has expired.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 text-red-700 p-3 text-sm">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={generate}
        disabled={loading || cooldown > 0 || exhausted}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />

        {loading
          ? 'Generating...'
          : cooldown > 0
            ? `Generate again in ${cooldown}s`
            : result
              ? 'Generate New OTP'
              : `Generate ${label} OTP`}
      </button>

      {result && (
        <p className="text-xs text-slate-500">
          Remaining code generations: {result.remainingGenerations}
          {' | '}
          Maximum attempts per code: {result.maxAttempts}
        </p>
      )}

      {exhausted && (
        <p className="text-sm text-amber-700">
          No more OTP generations are available.
          Contact the administrator if verification cannot be completed.
        </p>
      )}

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <ShieldCheck className="w-4 h-4 text-emerald-600" />
        Single-use code. Valid for 10 minutes.
      </div>

    </section>
  );
}
