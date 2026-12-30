import { useEffect, useState } from 'react';

/** Countdown (HH:MM:SS) to the next 8-hour UTC funding settlement. */
export function useFundingCountdown(): string {
  const calc = () => {
    const now = new Date();
    const totalSec =
      now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();
    const eight = 8 * 3600;
    const rem = eight - (totalSec % eight);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(Math.floor(rem / 3600))}:${pad(Math.floor((rem % 3600) / 60))}:${pad(rem % 60)}`;
  };
  const [value, setValue] = useState(calc);
  useEffect(() => {
    const id = setInterval(() => setValue(calc()), 1000);
    return () => clearInterval(id);
  }, []);
  return value;
}
