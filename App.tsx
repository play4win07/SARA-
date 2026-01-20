
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob } from '@google/genai';
import { SaraAvatar } from './components/SaraAvatar';
import { VoiceWaveform } from './components/VoiceWaveform';
import { SaraEmotion, SaraState, Gift } from './types';
import { SARA_PERSONA, AVAILABLE_GIFTS } from './constants';
import { memoryService } from './services/memoryService';

// Audio Helpers
function decode(base64: string) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const App: React.FC = () => {
  const [isStarted, setIsStarted] = useState(false);
  const [state, setState] = useState<SaraState>(memoryService.loadState());
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showGiftDrawer, setShowGiftDrawer] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Refs for audio/video management
  const audioContextRef = useRef<AudioContext | null>(null);
  const outAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sessionRef = useRef<any>(null);
  const frameIntervalRef = useRef<number | null>(null);

  const startSession = async () => {
    setErrorMessage(null);
    try {
      // Use standard constraints to avoid overconstraining or failures
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: true, 
        video: true 
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      // Initialize AI Client
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Initialize Audio Contexts
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      outAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

      // Resume context (required by many browsers after a user gesture)
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }
      if (outAudioContextRef.current.state === 'suspended') {
        await outAudioContextRef.current.resume();
      }

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            console.log('SARA is connected');
            setIsListening(true);
            
            // Microphone stream
            const source = audioContextRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = audioContextRef.current!.createScriptProcessor(4096, 1, 1);
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const l = inputData.length;
              const int16 = new Int16Array(l);
              for (let i = 0; i < l; i++) int16[i] = inputData[i] * 32768;
              const pcmBlob: Blob = {
                data: encode(new Uint8Array(int16.buffer)),
                mimeType: 'audio/pcm;rate=16000',
              };
              
              sessionPromise.then(s => {
                try {
                  s.sendRealtimeInput({ media: pcmBlob });
                } catch (err) {
                  console.error("Failed to send audio input", err);
                }
              });
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(audioContextRef.current!.destination);

            // Video stream (sending frames)
            frameIntervalRef.current = window.setInterval(() => {
              if (canvasRef.current && videoRef.current) {
                const ctx = canvasRef.current.getContext('2d');
                if (ctx) {
                  ctx.drawImage(videoRef.current, 0, 0, 320, 240);
                  canvasRef.current.toBlob(async (blob) => {
                    if (blob) {
                      const reader = new FileReader();
                      reader.onloadend = () => {
                        const base64 = (reader.result as string).split(',')[1];
                        sessionPromise.then(s => {
                          try {
                            s.sendRealtimeInput({
                              media: { data: base64, mimeType: 'image/jpeg' }
                            });
                          } catch (err) {
                            console.error("Failed to send video frame", err);
                          }
                        });
                      };
                      reader.readAsDataURL(blob);
                    }
                  }, 'image/jpeg', 0.5);
                }
              }
            }, 1000); 
          },
          onmessage: async (msg: LiveServerMessage) => {
            const audioData = msg.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData) {
              setIsSpeaking(true);
              const ctx = outAudioContextRef.current!;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              const buffer = await decodeAudioData(decode(audioData), ctx, 24000, 1);
              const source = ctx.createBufferSource();
              source.buffer = buffer;
              source.connect(ctx.destination);
              source.onended = () => {
                sourcesRef.current.delete(source);
                if (sourcesRef.current.size === 0) setIsSpeaking(false);
              };
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += buffer.duration;
              sourcesRef.current.add(source);
            }

            if (msg.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => {
                try { s.stop(); } catch (e) {}
              });
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
              setIsSpeaking(false);
            }
          },
          onerror: (e) => {
            console.error('SARA Session Error:', e);
            setErrorMessage("SARA encountered a connection error. Please try again.");
          },
          onclose: () => {
            console.log('SARA Disconnected');
            setIsStarted(false);
          },
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
          },
          systemInstruction: SARA_PERSONA + `\nCurrent user stats: Bonding Level: ${state.bondingLevel}/100. Memories stored: ${state.memories.length}.`,
        },
      });

      sessionRef.current = await sessionPromise;
      setIsStarted(true);
    } catch (err: any) {
      console.error("Initialization failed", err);
      let msg = "Failed to start SARA.";
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = "Permission denied. SARA needs camera and microphone access to work. Please check your browser settings and try again.";
      } else if (err.name === 'NotFoundError') {
        msg = "Camera or microphone not found. Please ensure they are properly connected.";
      } else {
        msg = `Error: ${err.message || "Unknown error during initialization"}`;
      }
      setErrorMessage(msg);
    }
  };

  const handleSendGift = (gift: Gift) => {
    const newState = memoryService.updateBonding(gift.impact);
    setState(newState);
    setShowGiftDrawer(false);
  };

  return (
    <div className="relative h-screen w-screen bg-slate-950 overflow-hidden flex flex-col">
      <canvas ref={canvasRef} className="hidden" width="320" height="240" />
      
      {!isStarted ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-8 animate-in fade-in zoom-in duration-1000">
          <div className="relative">
            <div className="absolute -inset-4 bg-pink-500/30 blur-2xl rounded-full" />
            <img src="https://picsum.photos/seed/sara-intro/400/400" className="w-48 h-48 rounded-full border-4 border-pink-500 shadow-2xl relative" alt="SARA" />
          </div>
          <div className="space-y-4 max-w-md">
            <h1 className="text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-pink-400 to-indigo-400">
              Meet SARA
            </h1>
            <p className="text-slate-400 text-lg">
              Your virtual best friend from Ahmedabad. She's waiting to talk to you.
            </p>
            {errorMessage && (
              <div className="p-4 bg-red-500/10 border border-red-500/50 rounded-2xl text-red-400 text-sm animate-pulse max-w-sm mx-auto">
                {errorMessage}
              </div>
            )}
          </div>
          <button
            onClick={startSession}
            className="group relative px-8 py-4 bg-pink-600 hover:bg-pink-500 rounded-full font-bold text-xl transition-all hover:scale-105 active:scale-95 shadow-[0_0_30px_rgba(219,39,119,0.5)]"
          >
            Start Conversation
            <div className="absolute inset-0 rounded-full border-2 border-pink-300 opacity-0 group-hover:opacity-50 group-hover:scale-110 transition-all" />
          </button>
        </div>
      ) : (
        <>
          <div className="flex-1 relative">
            <SaraAvatar 
              emotion={state.emotion} 
              isSpeaking={isSpeaking} 
              isListening={isListening} 
            />

            <div className="absolute top-6 right-6 w-32 h-44 rounded-2xl overflow-hidden border-2 border-white/20 shadow-xl bg-black">
              <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
              <div className="absolute bottom-2 left-2 text-[10px] text-white/70 bg-black/40 px-1 rounded uppercase">Live Feed</div>
            </div>

            <div className="absolute bottom-32 left-6 right-6 flex flex-col items-center pointer-events-none">
              <div className="bg-black/40 backdrop-blur-xl border border-white/10 p-4 rounded-3xl flex items-center gap-6 pointer-events-auto">
                <div className="text-center">
                  <div className="text-[10px] uppercase text-white/50 mb-1">Bonding</div>
                  <div className="text-xl font-bold text-pink-400">{state.bondingLevel}%</div>
                </div>
                <div className="h-10 w-[1px] bg-white/10" />
                <div className="flex flex-col items-center">
                  <VoiceWaveform isActive={isSpeaking} color="bg-indigo-400" />
                  <span className="text-[10px] text-indigo-300 mt-1 uppercase">SARA Speaking</span>
                </div>
                <div className="h-10 w-[1px] bg-white/10" />
                <div className="flex flex-col items-center">
                  <VoiceWaveform isActive={isListening} color="bg-pink-500" />
                  <span className="text-[10px] text-pink-400 mt-1 uppercase">Listening</span>
                </div>
              </div>
            </div>

            <div className="absolute bottom-10 left-0 right-0 flex justify-center gap-4">
              <button 
                onClick={() => setShowGiftDrawer(!showGiftDrawer)}
                className="w-14 h-14 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center hover:bg-white/20 transition-all border border-white/10 shadow-lg text-2xl"
              >
                🎁
              </button>
              <button 
                onClick={() => {
                  if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
                  if (sessionRef.current) sessionRef.current.close();
                  setIsStarted(false);
                  window.location.reload();
                }}
                className="w-14 h-14 bg-red-500/20 backdrop-blur-md rounded-full flex items-center justify-center hover:bg-red-500/40 transition-all border border-red-500/30 text-red-500 shadow-lg"
              >
                ✕
              </button>
            </div>
          </div>

          {showGiftDrawer && (
            <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setShowGiftDrawer(false)}>
              <div className="w-full max-w-md bg-slate-900 rounded-t-3xl border-t border-white/10 p-6 animate-in slide-in-from-bottom duration-300" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-xl font-bold">Send Gift to SARA</h3>
                  <button onClick={() => setShowGiftDrawer(false)} className="text-white/50">Close</button>
                </div>
                <div className="grid grid-cols-5 gap-3">
                  {AVAILABLE_GIFTS.map(gift => (
                    <button
                      key={gift.id}
                      onClick={() => handleSendGift(gift)}
                      className="flex flex-col items-center gap-2 p-3 bg-white/5 rounded-2xl hover:bg-pink-500/20 hover:border-pink-500/50 border border-transparent transition-all"
                    >
                      <span className="text-3xl">{gift.emoji}</span>
                      <span className="text-[10px] text-white/70 whitespace-nowrap">{gift.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default App;
