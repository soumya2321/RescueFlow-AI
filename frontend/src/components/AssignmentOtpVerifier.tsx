import { useRef, useState } from 'react';
import { ShieldCheck, Loader2, KeyRound } from 'lucide-react';
import { assignmentsApi } from '../api/services';
import { extractErrorMessage } from '../api/client';

interface Props {
  assignmentId: number;
  purpose: 'pickup' | 'delivery';
  onVerified: () => Promise<void>;
}

export function AssignmentOtpVerifier({
  assignmentId,
  purpose,
  onVerified
}: Props) {
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');

  const busy = useRef(false);

  const label = purpose === 'pickup'
    ? 'Pickup'
    : 'Delivery';

  const provider = purpose === 'pickup'
    ? 'donor'
    : 'NGO';

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();

    if (busy.current || verified) return;

    if (!/^[0-9]{4}$/.test(otp)) {
      setError('Enter a valid four-digit OTP.');
      return;
    }

    busy.current = true;
    setLoading(true);
    setError('');

    try {
      if (purpose === 'pickup') {
        await assignmentsApi.confirmPickup(
          assignmentId,
          otp
        );
      } else {
        await assignmentsApi.confirmDelivery(
          assignmentId,
          otp
        );
      }

      setVerified(true);
      setOtp('');
    } catch (err) {
      setError(extractErrorMessage(err));
      setOtp('');
      return;
    } finally {
      busy.current = false;
      setLoading(false);
    }

    try {
      await onVerified();
    } catch {
      setError(
        'Verification succeeded. Refresh to view the updated status.'
      );
    }
  };

  return (
    <section className="w-full rounded-xl border border-emerald-200 bg-white p-4 space-y-4">

      <h3 className="font-semibold text-slate-900 flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-emerald-600" />
        Verify {label}
      </h3>

      <p className="text-sm text-slate-600">
        Enter the four-digit OTP provided by the {provider}
        after the food handover.
      </p>

      {verified ? (
        <p role="status" className="rounded-lg bg-emerald-50 text-emerald-800 p-3 text-sm">
          {label} successfully verified.
        </p>
      ) : (
        <form onSubmit={verify} className="space-y-3">

          <label className="block text-sm font-medium text-slate-700">
            Four-digit OTP

            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              aria-label={`${label} verification OTP`}
              maxLength={4}
              minLength={4}
              pattern="[0-9]{4}"
              required
              disabled={loading}
              value={otp}
              onChange={e => {
                setOtp(
                  e.target.value
                    .replace(/[^0-9]/g, '')
                    .slice(0, 4)
                );
                setError('');
              }}
              placeholder="----"
              className="block w-full max-w-xs mt-2 px-4 py-3 border border-slate-300 rounded-xl text-center text-2xl font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </label>

          <button
            type="submit"
            disabled={loading || otp.length !== 4}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}

            {loading
              ? 'Verifying...'
              : `Verify & Confirm ${label}`}
          </button>

        </form>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 text-red-700 p-3 text-sm">
          {error}
        </p>
      )}

      <p className="text-xs text-slate-500">
        Codes expire after 10 minutes and are locked
        after three incorrect attempts. Request a new
        code from the {provider} if required.
      </p>

    </section>
  );
}
