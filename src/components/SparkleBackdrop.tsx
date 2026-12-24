import React from 'react';

interface SparkleSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  color: string;
  delay: string;
  duration: string;
  cross?: boolean;
}

// Deterministic positions so layout never flickers on re-renders
const SPARKLES: SparkleSpec[] = [
  { id: 1, left: '6%', top: '12%', size: 3, color: '#FDE68A', delay: '0s', duration: '3.6s' },
  { id: 2, left: '14%', top: '28%', size: 4, color: '#5EEAD4', delay: '0.8s', duration: '4.4s', cross: true },
  { id: 3, left: '22%', top: '9%', size: 2.5, color: '#C4B5FD', delay: '1.5s', duration: '3.9s' },
  { id: 4, left: '31%', top: '42%', size: 3, color: '#FDA4AF', delay: '0.4s', duration: '4.8s' },
  { id: 5, left: '40%', top: '16%', size: 2.5, color: '#FEF3C7', delay: '2.1s', duration: '3.5s' },
  { id: 6, left: '48%', top: '34%', size: 4.5, color: '#2DD4BF', delay: '1.1s', duration: '5.1s', cross: true },
  { id: 7, left: '57%', top: '11%', size: 3, color: '#FBBF24', delay: '0.2s', duration: '4.1s' },
  { id: 8, left: '66%', top: '26%', size: 2.5, color: '#DDD6FE', delay: '2.6s', duration: '4.6s' },
  { id: 9, left: '75%', top: '14%', size: 4, color: '#FDE68A', delay: '1.3s', duration: '3.8s', cross: true },
  { id: 10, left: '84%', top: '32%', size: 3, color: '#5EEAD4', delay: '0.7s', duration: '4.5s' },
  { id: 11, left: '92%', top: '18%', size: 2.5, color: '#FB7185', delay: '1.9s', duration: '4.2s' },
  { id: 12, left: '10%', top: '62%', size: 3.5, color: '#C4B5FD', delay: '0.9s', duration: '4.9s' },
  { id: 13, left: '19%', top: '78%', size: 2.5, color: '#FDE68A', delay: '2.4s', duration: '3.7s' },
  { id: 14, left: '29%', top: '68%', size: 4, color: '#2DD4BF', delay: '1.6s', duration: '5.0s', cross: true },
  { id: 15, left: '38%', top: '86%', size: 2.5, color: '#FDA4AF', delay: '0.3s', duration: '4.3s' },
  { id: 16, left: '51%', top: '72%', size: 3, color: '#FBBF24', delay: '2.0s', duration: '3.6s' },
  { id: 17, left: '62%', top: '88%', size: 3.5, color: '#A78BFA', delay: '1.2s', duration: '4.7s' },
  { id: 18, left: '71%', top: '64%', size: 4, color: '#FEF3C7', delay: '0.5s', duration: '5.2s', cross: true },
  { id: 19, left: '81%', top: '79%', size: 2.5, color: '#5EEAD4', delay: '1.8s', duration: '4.0s' },
  { id: 20, left: '90%', top: '58%', size: 3, color: '#FDE68A', delay: '2.8s', duration: '4.4s' },
  { id: 21, left: '95%', top: '84%', size: 3, color: '#C4B5FD', delay: '0.6s', duration: '3.9s' },
  { id: 22, left: '44%', top: '52%', size: 2, color: '#FFFFFF', delay: '1.4s', duration: '3.4s' },
  { id: 23, left: '77%', top: '46%', size: 2, color: '#FDE68A', delay: '2.2s', duration: '3.8s' },
  { id: 24, left: '25%', top: '49%', size: 2.5, color: '#5EEAD4', delay: '0.1s', duration: '4.6s' },
];

export const SparkleBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Subtle ambient aurora washes */}
      <div
        className="absolute -top-32 -left-24 w-[520px] h-[520px] rounded-full opacity-25 blur-[110px]"
        style={{ background: 'radial-gradient(circle, #7C3AED 0%, transparent 70%)' }}
      />
      <div
        className="absolute top-[28%] -right-28 w-[480px] h-[480px] rounded-full opacity-20 blur-[120px]"
        style={{ background: 'radial-gradient(circle, #14B8A6 0%, transparent 70%)' }}
      />
      <div
        className="absolute bottom-[-140px] left-[28%] w-[560px] h-[460px] rounded-full opacity-18 blur-[125px]"
        style={{ background: 'radial-gradient(circle, #F59E0B 0%, transparent 72%)' }}
      />

      {/* Twinkling star/sparkle dots */}
      {SPARKLES.map((s) => (
        <span
          key={s.id}
          className="sparkle-particle absolute block"
          style={{
            left: s.left,
            top: s.top,
            width: `${s.size}px`,
            height: `${s.size}px`,
            animationDelay: s.delay,
            animationDuration: `${s.duration}, ${parseFloat(s.duration) + 2.2}s`,
          }}
        >
          {s.cross ? (
            <svg
              viewBox="0 0 16 16"
              className="w-full h-full"
              style={{
                transform: 'scale(2.6)',
                filter: `drop-shadow(0 0 4px ${s.color})`,
              }}
            >
              <path
                d="M8 0 L9.4 6.6 L16 8 L9.4 9.4 L8 16 L6.6 9.4 L0 8 L6.6 6.6 Z"
                fill={s.color}
              />
            </svg>
          ) : (
            <span
              className="block w-full h-full rounded-full"
              style={{
                backgroundColor: s.color,
                boxShadow: `0 0 ${s.size * 3}px ${s.color}`,
              }}
            />
          )}
        </span>
      ))}
    </div>
  );
};
