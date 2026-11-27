export default function Logo({ size = 32, className = "" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={`app-logo-icon ${className}`.trim()}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="todoLogoComponentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="50%" stopColor="#0d9488" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
        <linearGradient id="todoLogoComponentGlow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter id="todoLogoComponentShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#042f2e" floodOpacity="0.35" />
        </filter>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#todoLogoComponentGrad)" />
      <rect x="2" y="2" width="60" height="30" rx="16" fill="url(#todoLogoComponentGlow)" />
      <rect x="3" y="3" width="58" height="58" rx="15" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1.5" />
      <path d="M47 17 A 10 10 0 0 1 51 25" stroke="#a7f3d0" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="2 3" opacity="0.9" />
      <path d="M18 34 L27 43 L46 22" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" filter="url(#todoLogoComponentShadow)" />
    </svg>
  );
}
