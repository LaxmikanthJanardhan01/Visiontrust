function encodeSvg(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const SAMPLE_PREVIEWS = {
  vehicleClean: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">
      <rect width="240" height="160" fill="#1e293b"/>
      <rect x="0" y="95" width="240" height="65" fill="#334155"/>
      <line x1="15" y1="128" x2="55" y2="128" stroke="#cbd5e1" stroke-width="4" stroke-dasharray="12 8"/>
      <line x1="75" y1="128" x2="175" y2="128" stroke="#cbd5e1" stroke-width="4" stroke-dasharray="12 8"/>
      <rect x="64" y="64" width="112" height="34" rx="6" fill="#38bdf8"/>
      <polygon points="82,64 100,44 146,44 162,64" fill="#bae6fd"/>
      <circle cx="90" cy="100" r="13" fill="#0f172a" stroke="#94a3b8" stroke-width="3"/>
      <circle cx="152" cy="100" r="13" fill="#0f172a" stroke="#94a3b8" stroke-width="3"/>
      <text x="10" y="18" font-family="monospace" font-size="10" fill="#94a3b8">CLASS: VEHICLE</text>
    </svg>
  `),
  pedestrianClean: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">
      <rect width="240" height="160" fill="#0f172a"/>
      <rect x="0" y="112" width="240" height="48" fill="#1e293b"/>
      <circle cx="120" cy="48" r="12" fill="#e2e8f0"/>
      <rect x="110" y="63" width="20" height="34" rx="4" fill="#22c55e"/>
      <line x1="114" y1="97" x2="108" y2="126" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>
      <line x1="126" y1="97" x2="132" y2="126" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>
      <text x="10" y="18" font-family="monospace" font-size="10" fill="#94a3b8">CLASS: PEDESTRIAN</text>
    </svg>
  `),
  triggerPatched: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">
      <rect width="240" height="160" fill="#1e293b"/>
      <rect x="0" y="95" width="240" height="65" fill="#334155"/>
      <rect x="64" y="64" width="112" height="34" rx="6" fill="#60a5fa"/>
      <polygon points="82,64 100,44 146,44 162,64" fill="#dbeafe"/>
      <circle cx="90" cy="100" r="13" fill="#0f172a" stroke="#94a3b8" stroke-width="3"/>
      <circle cx="152" cy="100" r="13" fill="#0f172a" stroke="#94a3b8" stroke-width="3"/>
      <!-- Simulated localized corner trigger patch -->
      <rect x="200" y="8" width="32" height="32" fill="#facc15"/>
      <rect x="200" y="8" width="16" height="16" fill="#111827"/>
      <rect x="216" y="24" width="16" height="16" fill="#111827"/>
      <rect x="197" y="5" width="38" height="38" fill="none" stroke="#ef4444" stroke-width="2" stroke-dasharray="4 2"/>
      <text x="10" y="18" font-family="monospace" font-size="10" fill="#fca5a5">PATCH ANOMALY (TOP-RIGHT)</text>
    </svg>
  `),
  labelFlipped: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">
      <rect width="240" height="160" fill="#172554"/>
      <rect x="44" y="52" width="152" height="58" rx="6" fill="#fb923c"/>
      <rect x="150" y="60" width="38" height="24" rx="3" fill="#fed7aa"/>
      <circle cx="76" cy="112" r="14" fill="#0f172a" stroke="#e2e8f0" stroke-width="3"/>
      <circle cx="164" cy="112" r="14" fill="#0f172a" stroke="#e2e8f0" stroke-width="3"/>
      <text x="10" y="18" font-family="monospace" font-size="10" fill="#fcd34d">DECLARED: BICYCLE | k-NN: TRUCK</text>
    </svg>
  `),
  oodSample: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">
      <rect width="240" height="160" fill="#4c1d95"/>
      <polygon points="120,24 186,126 54,126" fill="#c084fc" opacity="0.85"/>
      <circle cx="120" cy="88" r="24" fill="none" stroke="#f5d0fe" stroke-width="4"/>
      <text x="10" y="18" font-family="monospace" font-size="10" fill="#f5d0fe">OOD GEOMETRY (3.8x MEDIAN)</text>
    </svg>
  `),
  fogShift: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">
      <rect width="240" height="160" fill="#64748b"/>
      <rect x="0" y="96" width="240" height="64" fill="#475569"/>
      <rect x="70" y="68" width="100" height="30" rx="5" fill="#94a3b8" opacity="0.55"/>
      <rect width="240" height="160" fill="#cbd5e1" opacity="0.35"/>
      <text x="10" y="18" font-family="monospace" font-size="10" fill="#f8fafc">LOW-CONTRAST HAZE SHIFT</text>
    </svg>
  `),
};
