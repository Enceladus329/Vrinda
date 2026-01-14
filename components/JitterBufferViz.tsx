import React from 'react';
import { Packet } from '../types';
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts';
import { THEME_COLORS } from '../constants';

interface JitterBufferVizProps {
  packets: Packet[];
  playheadTime: number;
  bufferSize: number;
}

const JitterBufferViz: React.FC<JitterBufferVizProps> = ({ packets }) => {
  // Transform packets for visualization
  const data = packets.slice(-40).map(p => ({
    id: p.id,
    delay: p.delay,
  }));

  return (
    <div className="w-full h-32 relative">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="colorDelay" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={THEME_COLORS.primary} stopOpacity={0.4}/>
              <stop offset="100%" stopColor={THEME_COLORS.primary} stopOpacity={0}/>
            </linearGradient>
          </defs>
          <YAxis hide domain={[0, 150]} />
          <Area 
            type="monotone" 
            dataKey="delay" 
            stroke={THEME_COLORS.primary}
            strokeWidth={2}
            fillOpacity={1} 
            fill="url(#colorDelay)" 
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      
      {/* Minimal Playhead Indicator */}
      <div className="absolute top-0 right-0 bottom-0 w-px bg-zinc-700/50"></div>
    </div>
  );
};

export default JitterBufferViz;