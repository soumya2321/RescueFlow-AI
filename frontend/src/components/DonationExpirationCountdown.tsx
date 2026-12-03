import { useEffect, useState } from 'react';
import { Clock, AlertTriangle, TimerOff } from 'lucide-react';
import type { Donation } from '../types';

interface Props {
  donation: Donation;
}

function parseUtc(value?: string | null): number {
  if (!value) return Number.POSITIVE_INFINITY;

  const normalized =
    /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
      ? value
      : `${value}Z`;

  return new Date(normalized).getTime();
}

export function DonationExpirationCountdown({
  donation
}: Props) {
  const [now, setNow] = useState(Date.now());

  const active = [
    'Available',
    'Accepted',
    'Assigned'
  ].includes(donation.status);

  useEffect(() => {
    if (!active) return;

    setNow(Date.now());

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, [active]);

  if (donation.status === 'Expired') {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <div className="flex items-center gap-2 font-semibold text-red-800">
          <TimerOff className="w-5 h-5" />
          Donation Expired
        </div>

        <p className="text-sm text-red-700 mt-2">
          This donation is no longer available for pickup.
        </p>
      </div>
    );
  }

  if (!active) return null;

  const pickupDeadline = parseUtc(
    donation.pickupDeadline
  );

  const foodDeadline = parseUtc(
    donation.foodExpiresAt
  );

  const effectiveDeadline = Math.min(
    pickupDeadline,
    foodDeadline
  );

  if (!Number.isFinite(effectiveDeadline)) {
    return (
      <p className="text-sm text-amber-700">
        Unable to determine the donation deadline.
      </p>
    );
  }

  const remaining = Math.max(
    0,
    Math.ceil((effectiveDeadline - now) / 1000)
  );

  const hours = Math.floor(remaining / 3600);

  const minutes = Math.floor(
    (remaining % 3600) / 60
  );

  const seconds = remaining % 60;

  const countdown = [
    hours,
    minutes,
    seconds
  ].map(n => String(n).padStart(2, '0')).join(':');

  const expired = remaining === 0;
  const critical = remaining < 1800;
  const warning = remaining <= 7200;

  const colors = critical
    ? 'bg-red-50 border-red-200 text-red-800'
    : warning
      ? 'bg-amber-50 border-amber-200 text-amber-800'
      : 'bg-emerald-50 border-emerald-200 text-emerald-800';

  const deadlineType =
    foodDeadline < pickupDeadline
      ? 'Food consumption deadline'
      : 'Pickup deadline';

  return (
    <section className={`rounded-xl border p-4 space-y-3 ${colors}`}>

      <div className="flex items-center gap-2 font-semibold">
        {critical ? (
          <AlertTriangle className="w-5 h-5" />
        ) : (
          <Clock className="w-5 h-5" />
        )}

        {expired
          ? 'Donation deadline passed'
          : 'Time Remaining for Pickup'}
      </div>

      <div className="font-mono text-3xl font-bold tracking-wider tabular-nums">
        {countdown}
      </div>

      <p className="text-xs">
        Hours : Minutes : Seconds
      </p>

      <p className="text-sm">
        {deadlineType}: {' '}
        {new Date(effectiveDeadline).toLocaleString()}
      </p>

      {expired ? (
        <p className="text-sm font-medium">
          Pickup is no longer permitted.
          Awaiting server status update.
        </p>
      ) : critical ? (
        <p className="text-sm font-medium">
          Urgent: less than 30 minutes remaining.
        </p>
      ) : warning ? (
        <p className="text-sm">
          Arrange pickup as soon as possible.
        </p>
      ) : (
        <p className="text-sm">
          Donation is within its declared pickup window.
        </p>
      )}

    </section>
  );
}
