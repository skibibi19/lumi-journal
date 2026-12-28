import React from 'react';

interface CalorieRingProps {
  eaten: number;
  goal: number;
  size?: number;
  strokeWidth?: number;
}

export const CalorieRing: React.FC<CalorieRingProps> = ({
  eaten,
  goal,
  size = 152,
  strokeWidth = 14,
}) => {
  const safeGoal = Math.max(1, goal);
  const ratio = Math.min(1, eaten / safeGoal);
  const over = eaten > safeGoal;
  const remaining = safeGoal - eaten;

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(0,0,0,0.06)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={over ? '#FF3B30' : 'url(#lumiCalGradient)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
        <defs>
          <linearGradient id="lumiCalGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FF9F0A" />
            <stop offset="100%" stopColor="#FF5E3A" />
          </linearGradient>
        </defs>
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#8E8E93]">
          {over ? 'Vượt mục tiêu' : 'Còn lại'}
        </span>
        <span className="text-[28px] font-semibold tracking-tight leading-none mt-1 text-[#1D1D1F] tabular-nums">
          {Math.abs(remaining).toLocaleString('vi-VN')}
        </span>
        <span className="text-[11px] text-[#6E6E73] mt-1 tabular-nums">
          kcal
        </span>
      </div>
    </div>
  );
};
