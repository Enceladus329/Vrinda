import React, { useState, useEffect, useRef } from 'react';
import { AppMode, Packet, Peer, AudioStats } from './types';
import { SIMULATION_INTERVAL_MS, PACKET_LOSS_CHANCE, MAX_JITTER_MS, THEME_COLORS } from './constants';
import AudioVisualizer from './components/AudioVisualizer';
import JitterBufferViz from './components/JitterBufferViz';
import { SystemMetrics } from './components/SystemMetrics';
import { Play, Square, Radio, ChevronLeft, Wifi, Activity, ArrowRight, Zap, RadioReceiver, Music2, Cast, Disc, Mic, AlertCircle } from 'lucide-react';

const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>(AppMode.HOME);
  const [audioStats, setAudioStats] = useState<AudioStats>({ rms: 0, frequencyData: new Uint8Array(64) });
  const [peers, setPeers] = useState<Peer[]>([]);
  
  // Client Simulation State
  const [packets, setPackets] = useState<Packet[]>([]);
  const [simulatedLatency, setSimulatedLatency] = useState(35);
  const [clockOffset, setClockOffset] = useState(0);
  const [packetLossRate, setPacketLossRate] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Simulated Media Metadata (Mocking Android MediaSession API access)
  const [currentTrack, setCurrentTrack] = useState({ title: "Waiting for audio...", artist: "System Audio" });
  const [sourceType, setSourceType] = useState<'system' | 'mic'>('system');

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number>(0);
  const packetIdRef = useRef(0);

  // --- LOGIC ---
  useEffect(() => {
    if (mode === AppMode.CLIENT) {
      const calculatedOffset = Math.random() * 100 - 50; 
      const interval = setInterval(() => {
        setClockOffset(prev => prev + (calculatedOffset - prev) * 0.1); 
      }, 100);
      return () => clearInterval(interval);
    }
  }, [mode]);

  const setupAudioContext = (stream: MediaStream, type: 'system' | 'mic') => {
    try {
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      
      const ctx = audioContextRef.current;
      // Resume context if suspended (browser autoplay policy)
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      analyserRef.current = ctx.createAnalyser();
      analyserRef.current.fftSize = 128; 
      analyserRef.current.smoothingTimeConstant = 0.8;

      sourceRef.current = ctx.createMediaStreamSource(stream);
      sourceRef.current.connect(analyserRef.current);
      
      setSourceType(type);
      setCurrentTrack({ 
        title: type === 'system' ? "High Fidelity Stream" : "Ambient/Speaker Loopback", 
        artist: type === 'system' ? "Direct System Capture" : "Microphone Capture" 
      });

      // If video track exists (screen share), handle stop
      if (stream.getVideoTracks().length > 0) {
        stream.getVideoTracks()[0].onended = () => handleStopSession();
      }

      analyzeAudio();
      setErrorMsg(null);
    } catch (e) {
      console.error("Audio Context Setup Failed", e);
      setErrorMsg("Failed to initialize audio engine.");
      setMode(AppMode.HOME);
    }
  };

  const startAudioEngine = async () => {
    setErrorMsg(null);
    
    // 1. Try High Quality System Audio (getDisplayMedia)
    // This often fails on mobile or if permission policy blocks it.
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ 
        video: { width: 1, height: 1 }, // Minimal video requirement
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          sampleRate: 48000
        } 
      });
      setupAudioContext(stream, 'system');
      return;
    } catch (e) {
      console.log("System audio not available, falling back to mic...", e);
      // Continue to fallback...
    }

    // 2. Fallback to Microphone (High Fidelity "Music" Mode)
    // This captures whatever is playing on the speakers
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: false, // Important for music
          noiseSuppression: false, // Important for music
          autoGainControl: false  // Important for dynamics
        } 
      });
      setupAudioContext(stream, 'mic');
    } catch (e) {
      console.error("Microphone access denied", e);
      setErrorMsg("Audio access denied. Please allow microphone permissions to broadcast.");
      setMode(AppMode.HOME);
    }
  };

  const analyzeAudio = () => {
    if (!analyserRef.current) return;
    const bufferLength = analyserRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyserRef.current.getByteFrequencyData(dataArray);
    let sum = 0;
    for(let i = 0; i < bufferLength; i++) { sum += dataArray[i] * dataArray[i]; }
    const rms = Math.sqrt(sum / bufferLength);
    setAudioStats({ rms, frequencyData: dataArray });
    rafRef.current = requestAnimationFrame(analyzeAudio);
  };

  const stopAudioEngine = () => {
    if (sourceRef.current) {
       sourceRef.current.disconnect();
       if (sourceRef.current.mediaStream) {
         sourceRef.current.mediaStream.getTracks().forEach(track => track.stop());
       }
    }
    if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null; // Reset context
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  };

  const handleStopSession = () => {
    stopAudioEngine();
    setMode(AppMode.HOME);
    setPeers([]);
    setAudioStats({ rms: 0, frequencyData: new Uint8Array(64) });
  };

  useEffect(() => {
    if (mode === AppMode.CLIENT) {
      const interval = setInterval(() => {
        const isLost = Math.random() < PACKET_LOSS_CHANCE;
        const jitter = Math.random() * MAX_JITTER_MS;
        const newPacket: Packet = {
          id: packetIdRef.current++,
          timestamp: Date.now(),
          payload: Math.random() * 100,
          status: isLost ? 'dropped' : 'received',
          delay: jitter
        };
        setPackets(prev => {
          const next = [...prev, newPacket];
          if (next.length > 100) next.shift();
          return next;
        });
        setSimulatedLatency(35 + (Math.random() * 10)); 
        setPacketLossRate(prev => (prev * 0.95) + ((isLost ? 1 : 0) * 0.05)); 
      }, SIMULATION_INTERVAL_MS);
      return () => clearInterval(interval);
    }
  }, [mode]);

  useEffect(() => {
    if (mode === AppMode.HOST) {
      // Simulate detection of media apps only if we are in System mode
      // If mic mode, we just show "Live Input"
      const metaInterval = setInterval(() => {
         if (sourceType === 'system') {
            const apps = ["Spotify", "YouTube Music", "Tidal", "System Output"];
            const randomApp = apps[Math.floor(Math.random() * apps.length)];
            // In a real app we'd use MediaSession API here
         }
      }, 5000);

      const interval = setInterval(() => {
        if (Math.random() > 0.9) {
           const id = Math.random().toString(36).substr(2, 5);
           setPeers(prev => [...prev, { id, name: `Pixel ${Math.floor(Math.random() * 9)}`, latency: 40 + Math.random() * 20, status: 'connected' }]);
        }
      }, 2000);
      return () => {
        clearInterval(interval);
        clearInterval(metaInterval);
      }
    }
  }, [mode, sourceType]);

  const handleModeSelect = (selectedMode: AppMode) => {
    setMode(selectedMode);
    if (selectedMode === AppMode.HOST) {
      startAudioEngine();
    } else {
      stopAudioEngine();
    }
  };

  // --- RENDER COMPONENTS ---

  const Header = ({ title, subtitle, status }: { title: string, subtitle?: string, status?: React.ReactNode }) => (
    <header className="flex items-center justify-between mb-8 fade-in">
      <div className="flex items-center gap-4">
        <button 
          onClick={handleStopSession}
          className="w-8 h-8 flex items-center justify-center rounded-full bg-surfaceHighlight hover:bg-zinc-700 text-zinc-400 transition-colors"
        >
          <ChevronLeft size={16} />
        </button>
        <div>
          <h1 className="text-lg font-medium text-white tracking-tight">{title}</h1>
          {subtitle && <p className="text-xs text-zinc-500 font-medium">{subtitle}</p>}
        </div>
      </div>
      {status}
    </header>
  );

  const ErrorToast = () => {
    if (!errorMsg) return null;
    return (
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-red-500/10 border border-red-500/50 text-red-200 px-4 py-3 rounded-xl flex items-center gap-3 shadow-2xl backdrop-blur-md z-50 animate-in fade-in slide-in-from-bottom-4">
        <AlertCircle size={20} />
        <span className="text-sm font-medium">{errorMsg}</span>
        <button onClick={() => setErrorMsg(null)} className="ml-2 opacity-50 hover:opacity-100">×</button>
      </div>
    );
  }

  const renderHome = () => (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 max-w-lg mx-auto">
      <div className="w-full text-center space-y-6 fade-in">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 text-primary mb-4 ring-1 ring-primary/20">
          <Zap size={24} fill="currentColor" className="opacity-80" />
        </div>
        
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            SilentSync
          </h1>
          <p className="text-zinc-500 text-sm max-w-xs mx-auto leading-relaxed">
            High-fidelity system audio bridging. Stream directly from Spotify, YouTube, or Local Media.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-8 w-full">
          <button 
            onClick={() => handleModeSelect(AppMode.HOST)}
            className="group relative flex items-center justify-between p-5 bg-surface hover:bg-surfaceHighlight border border-zinc-800 hover:border-zinc-700 rounded-2xl transition-all duration-200 text-left"
          >
            <div className="flex items-center gap-4">
              <div className="p-2.5 bg-zinc-900 rounded-xl text-zinc-300 group-hover:text-primary transition-colors">
                <Cast size={20} />
              </div>
              <div>
                <span className="block text-sm font-medium text-white group-hover:text-primary transition-colors">Broadcast Audio</span>
                <span className="block text-xs text-zinc-500 mt-0.5">Stream internal audio or speaker output</span>
              </div>
            </div>
            <ArrowRight size={16} className="text-zinc-600 group-hover:text-zinc-300 opacity-0 group-hover:opacity-100 transition-all transform -translate-x-2 group-hover:translate-x-0" />
          </button>

          <button 
            onClick={() => handleModeSelect(AppMode.CLIENT)}
            className="group relative flex items-center justify-between p-5 bg-surface hover:bg-surfaceHighlight border border-zinc-800 hover:border-zinc-700 rounded-2xl transition-all duration-200 text-left"
          >
            <div className="flex items-center gap-4">
              <div className="p-2.5 bg-zinc-900 rounded-xl text-zinc-300 group-hover:text-emerald-500 transition-colors">
                <RadioReceiver size={20} />
              </div>
              <div>
                <span className="block text-sm font-medium text-white group-hover:text-emerald-500 transition-colors">Receive Audio</span>
                <span className="block text-xs text-zinc-500 mt-0.5">Sync to a local host</span>
              </div>
            </div>
            <ArrowRight size={16} className="text-zinc-600 group-hover:text-zinc-300 opacity-0 group-hover:opacity-100 transition-all transform -translate-x-2 group-hover:translate-x-0" />
          </button>
        </div>

        <div className="pt-12 flex justify-center gap-6 opacity-40">
           <div className="h-1 w-1 rounded-full bg-zinc-600"></div>
           <div className="h-1 w-1 rounded-full bg-zinc-600"></div>
           <div className="h-1 w-1 rounded-full bg-zinc-600"></div>
        </div>
      </div>
    </div>
  );

  const renderHost = () => (
    <div className="min-h-screen p-6 md:p-12 max-w-5xl mx-auto flex flex-col">
      <Header 
        title="Broadcasting" 
        subtitle={sourceType === 'system' ? "Host Session • Direct System Audio" : "Host Session • Ambient/Speaker Capture"}
        status={
          <div className="flex items-center gap-2 px-3 py-1.5 bg-rose-500/10 rounded-full border border-rose-500/20">
            <div className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></div>
            <span className="text-rose-500 text-xs font-medium tracking-wide">LIVE</span>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 fade-in flex-1">
        <div className="md:col-span-2 space-y-6">
          {/* Main Vis Card */}
          <div className="bg-surface border border-zinc-800 rounded-3xl p-8 relative overflow-hidden h-[360px] flex flex-col">
            <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
              <Music2 size={180} className="text-primary" />
            </div>
            
            {/* Detected Media Info */}
            <div className="relative z-10 mb-8 p-4 bg-zinc-900/80 backdrop-blur-sm border border-zinc-700/50 rounded-2xl flex items-center gap-4">
               <div className="w-12 h-12 bg-zinc-800 rounded-xl flex items-center justify-center flex-shrink-0">
                  {sourceType === 'system' ? (
                     <Disc size={24} className="text-zinc-400 animate-spin-slow" style={{ animationDuration: '4s' }} />
                  ) : (
                     <Mic size={24} className="text-zinc-400" />
                  )}
               </div>
               <div>
                 <div className="text-xs text-primary font-medium tracking-wider mb-0.5 uppercase">
                   {sourceType === 'system' ? 'System Audio Bridge' : 'Microphone Loopback'}
                 </div>
                 <div className="text-white font-medium text-sm truncate">{currentTrack.title}</div>
                 <div className="text-zinc-500 text-xs">{currentTrack.artist}</div>
               </div>
            </div>

            <div className="relative z-10 flex-1 flex flex-col justify-end">
               <div className="flex items-end gap-3 mb-6">
                 <span className="text-4xl font-semibold tracking-tighter text-white">
                   {Math.round(audioStats.rms).toString().padStart(2, '0')}
                 </span>
                 <span className="text-sm text-zinc-500 font-medium mb-1.5">dB</span>
               </div>
               <div className="h-32 w-full">
                 <AudioVisualizer frequencyData={audioStats.frequencyData} color={THEME_COLORS.primary} height={128} />
               </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
             <div className="bg-surface border border-zinc-800 rounded-3xl p-6">
               <SystemMetrics latency={2} offset={0} packetLoss={0} />
             </div>
             
             {/* Stop Button Area */}
             <button 
               onClick={handleStopSession}
               className="bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-500 rounded-3xl p-6 flex flex-col items-center justify-center gap-3 transition-all active:scale-95"
             >
                <div className="p-3 bg-rose-500 text-white rounded-xl shadow-lg shadow-rose-900/20">
                  <Square size={20} fill="currentColor" />
                </div>
                <span className="font-medium text-sm">Stop Broadcast</span>
             </button>
          </div>
        </div>

        {/* Sidebar Peers */}
        <div className="bg-surface border border-zinc-800 rounded-3xl p-6 flex flex-col h-full min-h-[400px]">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-sm font-medium text-zinc-400">Devices</h3>
            <span className="text-xs bg-zinc-800 text-zinc-400 px-2 py-1 rounded-md">{peers.length} active</span>
          </div>
          
          <div className="flex-1 overflow-y-auto space-y-2 pr-2">
            {peers.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-zinc-600 space-y-3">
                 <Wifi size={24} className="opacity-20" />
                 <span className="text-xs">Searching for clients...</span>
              </div>
            ) : (
              peers.map((peer, idx) => (
                <div key={idx} className="group flex items-center justify-between p-3 rounded-xl hover:bg-zinc-800/50 transition-colors cursor-default">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-zinc-800 flex items-center justify-center text-[10px] font-bold text-zinc-400 group-hover:text-zinc-200 group-hover:bg-zinc-700 transition-colors">
                      {peer.id.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm text-zinc-200 font-medium">{peer.name}</div>
                      <div className="text-[10px] text-zinc-500">192.168.1.{100 + idx}</div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-xs font-mono text-emerald-500">{peer.latency.toFixed(0)}ms</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const renderClient = () => (
    <div className="min-h-screen p-6 md:p-12 max-w-5xl mx-auto">
      <Header 
        title="Receiving" 
        subtitle="Connected to Host • 48kHz Opus"
        status={
          <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 rounded-full border border-emerald-500/20">
             <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
            <span className="text-emerald-500 text-xs font-medium tracking-wide">SYNCED</span>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 fade-in">
        {/* Main Metrics Area */}
        <div className="md:col-span-3 bg-surface border border-zinc-800 rounded-3xl p-8">
           <SystemMetrics latency={Math.floor(simulatedLatency)} offset={clockOffset} packetLoss={packetLossRate} />
        </div>

        {/* Jitter Buffer */}
        <div className="md:col-span-2 bg-surface border border-zinc-800 rounded-3xl p-8 relative">
           <div className="flex justify-between items-center mb-6">
             <h3 className="text-sm font-medium text-zinc-400">Jitter Buffer</h3>
             <span className="text-xs font-mono text-zinc-600">TARGET: 40ms</span>
           </div>
           <JitterBufferViz packets={packets} playheadTime={Date.now()} bufferSize={200} />
        </div>

        {/* Decoder Status / Actions */}
        <div className="bg-surface border border-zinc-800 rounded-3xl p-8 flex flex-col justify-between space-y-6">
           <div>
             <h3 className="text-sm font-medium text-zinc-400 mb-6">Decoder State</h3>
             <div className="space-y-4">
                <div className="flex justify-between text-sm">
                   <span className="text-zinc-500">Format</span>
                   <span className="text-zinc-200">OPUS</span>
                </div>
                <div className="flex justify-between text-sm">
                   <span className="text-zinc-500">Sample Rate</span>
                   <span className="text-zinc-200">48,000 Hz</span>
                </div>
                <div className="flex justify-between text-sm">
                   <span className="text-zinc-500">Channels</span>
                   <span className="text-zinc-200">Stereo</span>
                </div>
             </div>
           </div>
           
           <div className="space-y-3">
             <button className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2">
               <Play size={16} fill="currentColor" />
               Resync Audio
             </button>
             
             <button 
                onClick={handleStopSession}
                className="w-full py-3 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2"
             >
               <Square size={16} fill="currentColor" />
               Disconnect
             </button>
           </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="antialiased text-zinc-200">
      <ErrorToast />
      {mode === AppMode.HOME && renderHome()}
      {mode === AppMode.HOST && renderHost()}
      {mode === AppMode.CLIENT && renderClient()}
    </div>
  );
};

export default App;