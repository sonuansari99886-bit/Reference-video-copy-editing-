interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export function BrandLogo({ size = 'md', showTagline = false }: BrandLogoProps) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const titleSize = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-[15px]';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${iconDim} rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-cyan-500 p-[1.5px] shadow-sm shadow-blue-600/25 shrink-0`}
        aria-hidden="true"
      >
        <div className="w-full h-full rounded-[10.5px] bg-[#0B0C10] flex items-center justify-center relative overflow-hidden">
          <svg viewBox="0 0 36 36" className="w-[78%] h-[78%]" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Precision dual-frame aperture */}
            <rect x="4" y="6" width="28" height="24" rx="5" stroke="url(#rcGrad)" strokeWidth="2.2" />
            {/* Razor blade timeline slice diagonal */}
            <path d="M19.5 4.5L13.5 31.5" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" />
            {/* Play triangle prism */}
            <path d="M21 13.5L28 18L21 22.5V13.5Z" fill="#60A5FA" />
            {/* Keyframe diamond node */}
            <rect x="8.2" y="15.2" width="4.5" height="4.5" transform="rotate(45 10.45 17.45)" fill="#F8FAFC" />
            <defs>
              <linearGradient id="rcGrad" x1="4" y1="6" x2="32" y2="30" gradientUnits="userSpaceOnUse">
                <stop stopColor="#3B82F6" />
                <stop offset="1" stopColor="#22D3EE" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>

      <div className="leading-none">
        <div className="flex items-center gap-1.5">
          <span className={`font-display font-bold tracking-tight rc-text ${titleSize}`}>
            ReferenceCut
          </span>
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-600/15 text-blue-500 border border-blue-500/25">
            AI
          </span>
        </div>
        {showTagline && (
          <p className="text-[11px] rc-text-muted mt-0.5">
            Reference-Style AI Video Studio
          </p>
        )}
      </div>
    </div>
  );
}
