
import React, { useEffect, useState } from 'react';

interface VoiceWaveformProps {
  isActive: boolean;
  color?: string;
}

export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({ isActive, color = 'bg-pink-500' }) => {
  const [bars, setBars] = useState<number[]>(new Array(12).fill(10));

  useEffect(() => {
    let interval: any;
    if (isActive) {
      interval = setInterval(() => {
        setBars(new Array(12).fill(0).map(() => Math.floor(Math.random() * 40) + 5));
      }, 100);
    } else {
      setBars(new Array(12).fill(8));
    }
    return () => clearInterval(interval);
  }, [isActive]);

  return (
    <div className="flex items-center justify-center gap-1 h-12">
      {bars.map((height, i) => (
        <div
          key={i}
          className={`w-1 rounded-full transition-all duration-100 ${color}`}
          style={{ height: `${height}px` }}
        />
      ))}
    </div>
  );
};
