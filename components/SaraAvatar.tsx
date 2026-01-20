
import React from 'react';
import { SaraEmotion } from '../types';
import { EMOTION_STYLES } from '../constants';

interface SaraAvatarProps {
  emotion: SaraEmotion;
  isSpeaking: boolean;
  isListening: boolean;
}

export const SaraAvatar: React.FC<SaraAvatarProps> = ({ emotion, isSpeaking, isListening }) => {
  // We'll use a placeholder high-quality portrait image that feels realistic
  // In a real app, this would be a 3D model or generated video stream
  const getAvatarUrl = () => {
    switch (emotion) {
      case SaraEmotion.HAPPY: return 'https://picsum.photos/seed/sara-happy/800/800';
      case SaraEmotion.ROMANTIC: return 'https://picsum.photos/seed/sara-romantic/800/800';
      case SaraEmotion.SAD: return 'https://picsum.photos/seed/sara-sad/800/800';
      case SaraEmotion.ANGRY: return 'https://picsum.photos/seed/sara-angry/800/800';
      default: return 'https://picsum.photos/seed/sara-neutral/800/800';
    }
  };

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
      {/* Background Glow */}
      <div className={`absolute inset-0 bg-gradient-to-t ${EMOTION_STYLES[emotion]} opacity-20 blur-3xl`} />
      
      {/* The Avatar Image */}
      <div className={`relative w-64 h-64 md:w-96 md:h-96 rounded-full overflow-hidden border-4 border-white/20 shadow-2xl transition-all duration-700 ${isSpeaking ? 'scale-105 border-pink-400' : 'scale-100'}`}>
        <img 
          src={getAvatarUrl()} 
          alt="SARA" 
          className="w-full h-full object-cover"
        />
        
        {/* Visual Overlay for Listening/Speaking */}
        {isListening && (
            <div className="absolute inset-0 bg-pink-500/10 animate-pulse pointer-events-none" />
        )}
      </div>

      {/* Emotion Tag */}
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 px-4 py-1 bg-black/40 backdrop-blur-md rounded-full text-xs font-semibold tracking-widest uppercase text-white/80 border border-white/10">
        Feeling {emotion}
      </div>
    </div>
  );
};
