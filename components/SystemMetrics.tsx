import React from 'react';

interface MetricItemProps {
  label: string;
  value: string;
  unit?: string;
  trend?: 'good' | 'bad' | 'neutral';
}

const MetricItem: React.FC<MetricItemProps> = ({ label, value, unit, trend = 'neutral' }) => {
  return (
    <div className="flex flex-col">
      <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500 mb-1">
        {label}
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-xl font-medium tracking-tight text-zinc-100">{value}</span>
        {unit && <span className="text-xs text-zinc-500 font-mono">{unit}</span>}
      </div>
      {trend !== 'neutral' && (
        <div className={`h-1 w-1 rounded-full mt-2 ${trend === 'good' ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
      )}
    </div>
  );
};

export const SystemMetrics = ({ latency, offset, packetLoss }: { latency: number, offset: number, packetLoss: number }) => {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-8 py-2">
      <MetricItem 
        label="E2E Latency" 
        value={latency.toString()} 
        unit="ms" 
        trend={latency < 50 ? 'good' : 'bad'}
      />
      <MetricItem 
        label="Clock Offset" 
        value={Math.abs(offset).toFixed(2)} 
        unit="ms" 
      />
      <MetricItem 
        label="Packet Loss" 
        value={(packetLoss * 100).toFixed(1)} 
        unit="%" 
        trend={packetLoss < 0.01 ? 'good' : 'bad'}
      />
      <MetricItem 
        label="Est. Rate" 
        value="128" 
        unit="kbps" 
      />
    </div>
  );
};