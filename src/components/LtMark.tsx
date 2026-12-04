/** Lane Tech's "LT" block monogram (green with a gold outline), drawn for the colour-way button. */
const L = 'M1.5 1.5 11.7 1.5 11.7 6.2 9.7 6.2 9.7 22.2 21 22.2 21 28 1.5 28 1.5 22.8 3.3 22.8 3.3 6.2 1.5 6.2Z';
const T = 'M15.3 16 37.7 16 37.7 23.2 32.7 23.2 32.7 21.2 30 21.2 30 37 31.7 37 31.7 42.5 21.3 42.5 21.3 37 23.1 37 23.1 21.2 20.5 21.2 20.5 23.2 15.3 23.2Z';

export const LtMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="-1 -1 41 46" className={className} aria-hidden="true">
    {[L, T].map((d) => (
      <g key={d} strokeLinejoin="miter">
        <path d={d} fill="#1c3f1f" stroke="#1c3f1f" strokeWidth={4} />
        <path d={d} fill="#1c3f1f" stroke="#ffd200" strokeWidth={2} />
      </g>
    ))}
  </svg>
);
