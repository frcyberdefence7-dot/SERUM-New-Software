export function BrandLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="16" fill="#6C3CCB" />
      <path
        d="M32 14C22.059 14 14 22.059 14 32C14 41.941 22.059 50 32 50C41.941 50 50 41.941 50 32"
        stroke="#06B6D4"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M21 32H27L30 23L34 41L37 32H43"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="18" r="4" fill="#06B6D4" />
    </svg>
  );
}
