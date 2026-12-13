import { useEffect, useState } from 'react';
import { DateTime } from 'luxon';

export function useLiveTime(): DateTime {
  const [now, setNow] = useState<DateTime>(() => DateTime.now());

  useEffect(() => {
    const tick = () => setNow(DateTime.now());
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);

  return now;
}