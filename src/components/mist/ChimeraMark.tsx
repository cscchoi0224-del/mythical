import { cn } from "@/lib/utils";

export function ChimeraMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 66 64" className={cn("shrink-0", className)} aria-hidden="true">
      <path
        fill="currentColor"
        d="M26 38C24 46 22 54 25 60C27.2 60 28.4 57 28 50C30 54 31 58 33.4 60C35.6 60 36.4 56 35.2 49C40 50 48 50 52 46C54 54 56 58 58.4 58C60.6 56 58.6 50 56 44C58 40 56 34 48 34C40 32 32 34 26 38Z"
      />
      <circle cx="18.5" cy="33" r="9.2" fill="currentColor" />
      <circle cx="24.2" cy="27.2" r="4.2" fill="currentColor" />
      <circle cx="15.2" cy="24.2" r="4.5" fill="currentColor" />
      <circle cx="12.2" cy="31" r="4.3" fill="currentColor" />
      <circle cx="16.5" cy="40.2" r="4.1" fill="currentColor" />
      <ellipse cx="8.2" cy="34.2" rx="5.4" ry="3.5" fill="currentColor" />
      <path fill="currentColor" d="M38 34c2-8 6-12 8-8 1 2 0 5-2 6-2 .6-4 1.2-6 2z" />
      <ellipse cx="42" cy="18" rx="7.2" ry="5.2" fill="currentColor" />
      <ellipse cx="35.2" cy="18.6" rx="4.2" ry="2.8" fill="currentColor" />
      <path fill="currentColor" d="M39 22.4 37.2 28.2 42.2 23.4Z" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="3.8"
        strokeLinecap="round"
        d="M40 14C37.5 7 33 4 36 1.2"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="3.8"
        strokeLinecap="round"
        d="M46 13.5C51 7 57.5 5 55 1"
      />
      <circle cx="40.2" cy="17.2" r="1.2" className="fill-ivory" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="4.6"
        strokeLinecap="round"
        d="M52 36C61 33 63 22 57 14"
      />
      <path fill="currentColor" d="M55.5 12.5c3.2-5.2 10-3.2 9.4 2-1.6 2.4-4.6 2.6-6.6.8-.6-1.6-1.6-2.2-2.8-2.8z" />
      <path fill="currentColor" d="M61.4 12.6 64 9.8 61.6 13.4 64 16.6 60.8 14.2Z" />
      <path className="fill-ivory" d="M5.2 33.2c2-.9 5.4-.6 6.6 1.1-1.6 1.5-4.6 1.6-6.6-.2-.6-.5-.8-.8 0-.9z" />
      <circle cx="16.2" cy="32.2" r="1.55" className="fill-ivory" />
      <circle cx="59.4" cy="13.4" r="1.05" className="fill-ivory" />
    </svg>
  );
}
