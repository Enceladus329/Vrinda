import React, { useRef, useEffect } from 'react';

interface AudioVisualizerProps {
  frequencyData: Uint8Array;
  color?: string;
  height?: number;
}

const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ 
  frequencyData, 
  color = '#6366f1',
  height = 120
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = height * dpr;
    
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, height);

    // Aesthetics
    const barCount = 40; // Fewer bars for a cleaner look
    const barWidth = (rect.width / barCount) * 0.6; // Thin pills
    const gap = (rect.width / barCount) * 0.4;
    
    // Sample the frequency data to fit barCount
    const step = Math.floor(frequencyData.length / barCount);

    let x = gap / 2;

    for (let i = 0; i < barCount; i++) {
      // Average a few bins for smoothness
      let sum = 0;
      for (let j = 0; j < step; j++) {
        sum += frequencyData[i * step + j] || 0;
      }
      const value = sum / step;
      
      const barHeight = Math.max(4, (value / 255) * height); // Min height 4px

      // Create a subtle gradient for each bar
      const gradient = ctx.createLinearGradient(0, height - barHeight, 0, height);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'rgba(99, 102, 241, 0.2)'); // Fade to transparent

      ctx.fillStyle = gradient;
      
      // Draw rounded pill
      ctx.beginPath();
      ctx.roundRect(x, height - barHeight, barWidth, barHeight, 4);
      ctx.fill();

      x += barWidth + gap;
    }
  }, [frequencyData, color, height]);

  return (
    <canvas 
      ref={canvasRef} 
      className="w-full h-full"
      style={{ height: `${height}px` }}
    />
  );
};

export default AudioVisualizer;