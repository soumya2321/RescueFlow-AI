import { useEffect, useRef } from 'react';

export function useRescueStatusRefresh(
  refresh: () => Promise<void>,
  enabled: boolean,
  scopeKey: string
) {
  const latest = useRef(refresh);

  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;

    let running = false;
    let disposed = false;

    const run = async () => {
      if (running || disposed || document.hidden) return;

      running = true;

      try {
        await latest.current();
      } catch {
        // Preserve the current interface on transient errors.
      } finally {
        running = false;
      }
    };

    const trigger = () => {
      void run();
    };

    const timer = window.setInterval(trigger, 30000);

    window.addEventListener(
      'rescueflow-notifications-changed',
      trigger
    );

    document.addEventListener(
      'visibilitychange',
      trigger
    );

    return () => {
      disposed = true;
      window.clearInterval(timer);

      window.removeEventListener(
        'rescueflow-notifications-changed',
        trigger
      );

      document.removeEventListener(
        'visibilitychange',
        trigger
      );
    };
  }, [enabled, scopeKey]);
}
