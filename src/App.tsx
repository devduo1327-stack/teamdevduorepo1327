/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  collection, 
  doc, 
  onSnapshot, 
  setDoc, 
  updateDoc, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  limit, 
  serverTimestamp,
  getDoc,
  getDocs,
  deleteDoc,
  runTransaction,
  getDocFromServer,
  increment
} from 'firebase/firestore';

import { 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  User as FirebaseUser 
} from 'firebase/auth';
import { db, auth } from './firebase';
import { Room, Player, Message, DrawingLine, UserProfile } from './types';
import { Language, TRANSLATIONS } from './translations';
import { WORD_LIST, THEME_WORDS, MODE_CONFIG, ROUND_TIME, TOTAL_ROUNDS, POINTS_PER_GUESS, COINS_PER_GUESS, AVATARS, BRUSH_SKINS, UNLOCKABLE_THEMES, BOT_PERSONALITIES, REPLAY_SPEED, DAILY_REWARDS, LEGENDARY_BUNDLES } from './constants';
import { getWordPoints } from './botDrawing';
import { Canvas } from './components/Canvas';
import { Chat } from './components/Chat';
import { PlayerList } from './components/PlayerList';
import { Button } from './components/Button';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, LogIn, Trophy, Coins, Palette, Eraser, Trash2, Play, Crown, Loader2, AlertCircle, AlertTriangle, ShoppingBag, Clock, Zap, X, User as UserIcon, Music, CheckCircle, Edit2, Save, Star, LogOut, Settings, Info, Heart, ExternalLink, BookOpen, TrendingUp, Cloud, Sun, Sparkles, Eye, FastForward, Snowflake, Copy, Pause, Gift, Shield } from 'lucide-react';
import confetti from 'canvas-confetti';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, errorInfo: string | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorInfo: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, errorInfo: error.message };
  }

  render() {
    if (this.state.hasError) {
      let displayMessage = "Something went wrong.";
      try {
        const parsed = JSON.parse(this.state.errorInfo || "");
        if (parsed.error && parsed.error.includes("permission-denied")) {
          displayMessage = "You don't have permission to access this data. Please try refreshing or joining a different room.";
        }
      } catch (e) {
        // Not JSON
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="bg-white p-8 rounded-3xl shadow-xl max-w-md w-full text-center border border-rose-100">
            <AlertCircle className="w-16 h-16 text-rose-500 mx-auto mb-4" />
            <h2 className="text-2xl font-black text-slate-800 mb-2">Oops!</h2>
            <p className="text-slate-500 mb-8">{displayMessage}</p>
            <Button 
              onClick={() => window.location.reload()}
              className="w-full"
              size="lg"
            >
              Reload App
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const BOT_NAMES = ["ZoodleBot", "DoodleMaster", "Sketchy", "Artie", "PicasBot"];
const ADJECTIVES = ["Neon", "Cyber", "Digital", "Quantum", "Hyper", "Virtual", "Binary", "Pixel"];
const NOUNS = ["Nexus", "Void", "Grid", "Matrix", "Circuit", "Node", "Core", "Link"];

const SOUNDS = {
  TECH: "https://cdn.pixabay.com/audio/2022/03/15/audio_77f95325e5.mp3",
  WINNER: "https://cdn.pixabay.com/audio/2021/08/04/audio_12b0c7443c.mp3",
  CLICK: "https://cdn.pixabay.com/audio/2022/03/10/audio_f9c1692e8a.mp3",
  CORRECT: "https://cdn.pixabay.com/audio/2021/08/04/audio_0625c1539c.mp3",
  POWERUP: "https://cdn.pixabay.com/audio/2022/03/10/audio_c8c8a7395a.mp3",
  ROUND_START: "https://cdn.pixabay.com/audio/2021/08/04/audio_c40ce71585.mp3",
  SUCCESS: "https://cdn.pixabay.com/audio/2022/03/25/audio_c8c8a7395a.mp3",
  BGM: "https://cdn.pixabay.com/audio/2022/01/18/audio_d0a13f69d2.mp3"
};

const audioCache: Record<string, HTMLAudioElement> = {};

const DevDuoCredits = () => {
  const [isHovered, setIsHovered] = useState(false);
  const cyberMusicRef = useRef<HTMLAudioElement | null>(null);
  
  const quote = "Code is the brush, the screen is the canvas. Create something beautiful.";
  
  useEffect(() => {
    cyberMusicRef.current = new Audio("https://cdn.pixabay.com/audio/2022/03/15/audio_77f95325e5.mp3");
    cyberMusicRef.current.loop = true;
    cyberMusicRef.current.volume = 0.15;
    
    return () => {
      if (cyberMusicRef.current) {
        cyberMusicRef.current.pause();
        cyberMusicRef.current.src = "";
      }
    };
  }, []);

  const toggleMusic = (play: boolean) => {
    if (play) {
      cyberMusicRef.current?.play().catch(() => {});
    } else {
      cyberMusicRef.current?.pause();
    }
  };

  return (
    <motion.div 
      className="mt-12 pt-8 border-t border-slate-100 flex flex-col items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.8 }}
    >
      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.4em] mb-4">Powered by</p>
      <div 
        className="relative group cursor-crosshair"
        onMouseEnter={() => {
          setIsHovered(true);
          toggleMusic(true);
        }}
        onMouseLeave={() => {
          setIsHovered(false);
          toggleMusic(false);
        }}
      >
        <motion.div
          animate={isHovered ? {
            textShadow: [
              "0 0 0px #fff",
              "2px 0 10px #f0f",
              "-2px 0 10px #0ff",
              "0 0 0px #fff"
            ],
            x: [0, -1, 1, -1, 0],
          } : {}}
          transition={{ repeat: Infinity, duration: 0.2 }}
          className="text-3xl font-black italic tracking-tighter text-slate-900"
        >
          DEVDUO
        </motion.div>
        
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
          className="mt-4 text-[10px] text-slate-400 font-medium italic max-w-[200px] text-center leading-relaxed"
        >
          "{quote}"
        </motion.p>
        
        <div className="absolute -top-2 -left-4 w-2 h-2 border-t-2 border-l-2 border-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity" />
        <div className="absolute -bottom-2 -right-4 w-2 h-2 border-b-2 border-r-2 border-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity" />
        
        <AnimatePresence>
          {isHovered && (
            <motion.div 
              initial={{ top: '0%' }}
              animate={{ top: '100%' }}
              exit={{ opacity: 0 }}
              transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
              className="absolute left-0 right-0 h-[1px] bg-indigo-400/50 shadow-[0_0_10px_#818cf8] z-20 pointer-events-none"
            />
          )}
        </AnimatePresence>
      </div>
      
      <motion.div 
        animate={isHovered ? { opacity: 1, y: 0 } : { opacity: 0, y: 5 }}
        className="mt-2 text-[9px] font-mono text-indigo-500 uppercase tracking-widest"
      >
        System.Initialize(DevDuo_Protocol)
      </motion.div>
    </motion.div>
  );
};

const ClimbLeaderboard = ({ playSound, onBack }: { playSound: (url: string) => void, onBack: () => void }) => {
  const [leaders, setLeaders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, 'climb_leaderboard'),
      orderBy('score', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Deduplicate by ID
      const uniqueLeaders = Array.from(new Map(data.map(l => [l.id, l])).values());
      setLeaders(uniqueLeaders);
      setLoading(false);
    }, (error) => {
      console.error("Leaderboard error:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className="max-w-4xl mx-auto pt-8 md:pt-20 px-4 pb-10"
    >
      <div className="bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 overflow-hidden">
        <div className="p-8 md:p-12 bg-gradient-to-br from-amber-500 to-orange-600 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 p-12 opacity-10 rotate-12">
            <Trophy size={200} />
          </div>
          
          <div className="relative z-10 flex items-center justify-between">
            <div>
              <h2 className="text-4xl md:text-5xl font-black italic uppercase tracking-tighter mb-2">Climb Mode</h2>
              <p className="text-amber-100 font-bold tracking-widest uppercase text-sm">Global Leaderboard</p>
            </div>
            <Button 
              variant="ghost"
              size="sm"
              icon={X}
              className="w-12 h-12 bg-white/20 hover:bg-white/30 rounded-full"
              onClick={() => {
                onBack();
                playSound(SOUNDS.CLICK);
              }}
              playSound={playSound}
            />
          </div>
        </div>

        <div className="p-6 md:p-10">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Fetching Champions...</p>
            </div>
          ) : leaders.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center text-slate-300 mx-auto mb-6">
                <Trophy size={40} />
              </div>
              <h3 className="text-xl font-black text-slate-900 uppercase mb-2">No Legends Yet</h3>
              <p className="text-slate-500">Be the first to reach the peak and claim your spot!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {leaders.map((leader, index) => (
                <motion.div
                  key={leader.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className={cn(
                    "flex items-center justify-between p-4 rounded-2xl border transition-all",
                    index === 0 ? "bg-amber-50 border-amber-200 shadow-md" : 
                    index === 1 ? "bg-slate-50 border-slate-200" :
                    index === 2 ? "bg-orange-50 border-orange-100" : "bg-white border-slate-100"
                  )}
                >
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center font-black text-lg",
                      index === 0 ? "bg-amber-400 text-white" :
                      index === 1 ? "bg-slate-300 text-slate-600" :
                      index === 2 ? "bg-orange-300 text-white" : "bg-slate-100 text-slate-400"
                    )}>
                      {index + 1}
                    </div>
                    <div className="relative">
                      {leader.avatarUrl ? (
                        <img src={leader.avatarUrl} className="w-12 h-12 rounded-xl object-cover border-2 border-white shadow-sm" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-12 h-12 bg-slate-200 rounded-xl flex items-center justify-center text-slate-400">
                          <UserIcon size={24} />
                        </div>
                      )}
                      {index === 0 && (
                        <div className="absolute -top-2 -right-2 bg-amber-400 text-white p-1 rounded-full shadow-lg">
                          <Trophy size={12} />
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="font-black text-slate-900 uppercase tracking-tight">{leader.playerName}</div>
                      <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                        {new Date(leader.createdAt?.seconds * 1000).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black text-slate-900 tabular-nums">{leader.score}</div>
                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Points</div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
const ClimbAnimation = ({ onComplete, playSound }: { onComplete: () => void, playSound: (url: string) => void }) => {
  const [isAtPeak, setIsAtPeak] = useState(false);
  const [showFlag, setShowFlag] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      playSound(SOUNDS.SUCCESS);
      setIsAtPeak(true);
      setShowFlag(true);
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#f59e0b', '#fbbf24', '#ffffff', '#6366f1']
      });
    }, 4000);
    return () => clearTimeout(timer);
  }, [playSound]);

  // Auto-close after 3 seconds of being at peak
  useEffect(() => {
    if (isAtPeak) {
      const closeTimer = setTimeout(() => {
        onComplete();
      }, 3000);
      return () => clearTimeout(closeTimer);
    }
  }, [isAtPeak, onComplete]);

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-slate-950 overflow-hidden"
    >
      {/* Skip Button */}
      <Button 
        variant="ghost"
        size="sm"
        className="absolute top-6 right-6 z-[210] bg-white/10 hover:bg-white/20 text-white/60 hover:text-white rounded-full border border-white/10"
        onClick={onComplete}
        playSound={playSound}
      >
        Skip Animation
      </Button>

      {/* Sky Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-indigo-950 via-slate-900 to-slate-950" />
      
      {/* Floating Clouds */}
      <div className="absolute inset-0 pointer-events-none">
        {[...Array(6)].map((_, i) => (
          <motion.div
            key={i}
            initial={{ x: -200, y: 100 + i * 150, opacity: 0 }}
            animate={{ 
              x: 1200,
              opacity: [0, 0.2, 0.2, 0]
            }}
            transition={{ 
              duration: 20 + Math.random() * 10, 
              repeat: Infinity,
              delay: i * 3,
              ease: "linear"
            }}
            className="absolute text-white/10"
          >
            <Cloud size={100 + Math.random() * 100} />
          </motion.div>
        ))}
      </div>

      {/* Stars/Particles */}
      <div className="absolute inset-0 pointer-events-none">
        {[...Array(40)].map((_, i) => (
          <motion.div
            key={i}
            initial={{ 
              x: Math.random() * 1000, 
              y: Math.random() * 1000,
              scale: Math.random()
            }}
            animate={{ 
              opacity: [0.2, 0.8, 0.2],
              scale: [1, 1.2, 1]
            }}
            transition={{ 
              duration: 2 + Math.random() * 3, 
              repeat: Infinity,
            }}
            className="absolute w-1 h-1 bg-white rounded-full"
            style={{ left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%` }}
          />
        ))}
      </div>

      <div className="relative flex flex-col items-center w-full max-w-4xl">
        {/* The Mountain (SVG for better shape) */}
        <div className="relative w-full h-[500px] flex items-end justify-center">
          <svg viewBox="0 0 1000 600" className="w-full h-full drop-shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
            <defs>
              <linearGradient id="mountGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#475569" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
            </defs>
            {/* Main Peak */}
            <path 
              d="M100,600 L500,50 L900,600 Z" 
              fill="url(#mountGrad)" 
              stroke="#1e293b" 
              strokeWidth="2"
            />
            {/* Snow Cap */}
            <path 
              d="M400,185 L500,50 L600,185 L550,150 L500,180 L450,150 Z" 
              fill="white" 
              fillOpacity="0.9"
            />
            {/* Crags/Details */}
            <path d="M300,600 L450,400 L500,600" fill="#1e293b" fillOpacity="0.3" />
            <path d="M700,600 L550,400 L500,600" fill="#1e293b" fillOpacity="0.3" />
          </svg>

          {/* The Flag */}
          <AnimatePresence>
            {showFlag && (
              <motion.div
                initial={{ scale: 0, rotate: -45, y: -450 }}
                animate={{ scale: 1, rotate: 0, y: -480 }}
                className="absolute left-[52%] z-40"
              >
                <svg width="60" height="80" viewBox="0 0 60 80">
                  <rect x="0" y="0" width="4" height="80" fill="#94a3b8" />
                  <motion.path 
                    d="M4,0 L50,15 L4,30 Z" 
                    fill="#ef4444"
                    animate={{ skewY: [0, 5, 0, -5, 0] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  />
                </svg>
              </motion.div>
            )}
          </AnimatePresence>

          {/* The Climber */}
          <motion.div
             initial={{ y: 0, x: -200, scale: 1, rotate: 0 }}
             animate={{ 
               y: [-20, -150, -320, -420, -420],
               x: [-180, -100, -20, 0, 0],
               rotate: [0, -10, 10, -10, 0],
               scale: [1, 1.1, 1.2, 1.3, 1.5]
             }}
             transition={{ 
               duration: 4,
               times: [0, 0.3, 0.6, 0.8, 1],
               ease: "easeInOut"
             }}
             className="absolute bottom-0 text-8xl z-30 drop-shadow-2xl"
          >
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 0.5, repeat: 8, ease: "easeInOut" }}
              className="relative"
            >
              🧗‍♂️
              {/* Mission Accomplished Bubble */}
              <AnimatePresence>
                {isAtPeak && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0, y: -20 }}
                    animate={{ opacity: 1, scale: 1, y: -60 }}
                    className="absolute left-1/2 -translate-x-1/2 bg-white text-slate-900 px-4 py-2 rounded-2xl text-xs font-black whitespace-nowrap shadow-xl border-2 border-indigo-500"
                  >
                    Mission Accomplished!
                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-full w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[8px] border-t-white" />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>

          {/* The Trophy */}
          <motion.div
             initial={{ opacity: 0, scale: 0, y: -450, rotate: -20 }}
             animate={isAtPeak ? { 
               opacity: 1, 
               scale: 2.5,
               y: -480,
               rotate: 0
             } : {}}
             transition={{ 
               duration: 0.8, 
               type: "spring",
               stiffness: 260,
               damping: 20 
             }}
             className="absolute text-8xl z-40"
             style={{ filter: 'drop-shadow(0 0 30px rgba(255,215,0,0.6))' }}
          >
            🏆
          </motion.div>
        </div>

        {/* Celebration UI */}
        <AnimatePresence>
          {isAtPeak && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 flex flex-col items-center gap-6 z-50 text-center px-4"
            >
              <div className="flex flex-col items-center">
                <motion.h2 
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ duration: 0.5, repeat: Infinity }}
                  className="text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500 italic uppercase tracking-tighter drop-shadow-[0_10px_30px_rgba(245,158,11,0.5)]"
                >
                  Yay!
                </motion.h2>
                <div className="max-w-md mt-4 p-6 bg-white/10 backdrop-blur-md rounded-3xl border border-white/20 shadow-2xl">
                  <p className="text-amber-200 font-black text-xl mb-2">
                    CLIMB THE MOUNTAIN!
                  </p>
                  <p className="text-white/80 text-sm font-medium leading-relaxed">
                    Win amazing prizes like <span className="text-amber-400 font-bold">Coins</span>, 
                    exclusive <span className="text-indigo-400 font-bold">Profile Pictures</span>, 
                    and powerful <span className="text-emerald-400 font-bold">Powerups</span>!
                  </p>
                </div>
              </div>

              <div className="text-white/40 text-xs font-bold uppercase tracking-[0.3em] animate-pulse">
                Closing in 3 seconds...
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Screen Shake Effect on Peak */}
      {isAtPeak && (
        <motion.div
          initial={{ x: 0 }}
          animate={{ x: [-2, 2, -2, 2, 0] }}
          transition={{ duration: 0.4 }}
          className="fixed inset-0 pointer-events-none border-[20px] border-amber-500/10"
        />
      )}
    </motion.div>
  );
};


export default function App() {
  const [showClimbAnimation, setShowClimbAnimation] = useState(false);
  const [hasWatchedClimbIntro, setHasWatchedClimbIntro] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [drawingLines, setDrawingLines] = useState<DrawingLine[]>([]);
  const drawingLinesRef = useRef<DrawingLine[]>([]);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'landing' | 'lobby' | 'game' | 'results' | 'shop' | 'profile' | 'settings' | 'tutorial' | 'leaderboard' | 'daily-rewards'>('landing');
  const [previousView, setPreviousView] = useState<'landing' | 'lobby' | 'game' | 'results' | 'shop' | 'profile' | 'settings' | 'tutorial' | 'leaderboard' | 'daily-rewards'>('landing');
  const [userCoins, setUserCoins] = useState(0);
  const [userInventory, setUserInventory] = useState({ 
    freeze: 0, 
    hint: 0, 
    reveal: 0, 
    skip: 0,
    magnet: 0,
    booster: 0,
    streak_saver: 0,
    brushSkins: [] as string[],
    unlockedThemes: [] as string[]
  });
  const [userStats, setUserStats] = useState({ wins: 0, totalPoints: 0, gamesPlayed: 0 });
  const [userStreak, setUserStreak] = useState({ current: 0, lastCheckIn: '', max: 0 });
  const [dailyRewards, setDailyRewards] = useState<{ lastClaimedAt: number; claimedDays: number[]; isBeginnerTrackActive: boolean } | null>(null);
  const [showDailyRewardsModal, setShowDailyRewardsModal] = useState(false);
  const [shopTab, setShopTab] = useState<'powerups' | 'skins' | 'themes' | 'legendary'>('powerups');
  const [selectedBrushSkin, setSelectedBrushSkin] = useState<string | undefined>(undefined);
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);
  const [isBgmEnabled, setIsBgmEnabled] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(0.3);
  const [sfxVolume, setSfxVolume] = useState(0.5);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  const [selectedMode, setSelectedMode] = useState<'classic' | 'theme' | 'speed' | 'climb'>('classic');
  const [resultsCountdown, setResultsCountdown] = useState(20);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingText, setLoadingText] = useState('Loading assets...');
  const [isAppReady, setIsAppReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [hasUpdatedStats, setHasUpdatedStats] = useState(false);
  const [showBgmOnResults, setShowBgmOnResults] = useState(false);
  const [isBoosterActive, setIsBoosterActive] = useState(false);
  const [reportingDrawerId, setReportingDrawerId] = useState<string | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('zoodle_lang');
    return (saved as Language) || 'en';
  });
  const [showLanguageSelector, setShowLanguageSelector] = useState(() => !localStorage.getItem('zoodle_lang'));
  const [isStreakSaverActive, setIsStreakSaverActive] = useState(false);
  const [guessingStreak, setGuessingStreak] = useState(0);
  const [showInstructions, setShowInstructions] = useState(false);
  const [editName, setEditName] = useState('');
  const [showDailyReward, setShowDailyReward] = useState(false);
  const [hoveredSkin, setHoveredSkin] = useState<string | null>(null);
  const [dailyRewardInfo, setDailyRewardInfo] = useState<{ streak: number, reward: number } | null>(null);
  const [showReplay, setShowReplay] = useState(false);
  const [replayLines, setReplayLines] = useState<DrawingLine[]>([]);
  const [replayIndex, setReplayIndex] = useState(0);
  const [isReplaying, setIsReplaying] = useState(false);
  const [editAvatar, setEditAvatar] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [revealedLetters, setRevealedLetters] = useState<Record<number, string>>({});
  const bgmRef = useRef<HTMLAudioElement | null>(null);

  const t = useCallback((key: string) => {
    return TRANSLATIONS[selectedLanguage][key] || TRANSLATIONS['en'][key] || key;
  }, [selectedLanguage]);

  const handleLanguageSelect = (lang: Language) => {
    setSelectedLanguage(lang);
    localStorage.setItem('zoodle_lang', lang);
    setShowLanguageSelector(false);
    playSound(SOUNDS.CLICK);
  };

  const leaveRoom = async () => {
    if (!user || !currentRoom) return;
    
    try {
      const playerRef = doc(db, 'rooms', currentRoom.id, 'players', user.uid);
      await deleteDoc(playerRef);
      
      // If host, assign new host or close room if empty
      if (currentRoom.hostId === user.uid) {
        const otherPlayers = players.filter(p => p.id !== user.uid && !p.isBot);
        if (otherPlayers.length > 0) {
          await updateDoc(doc(db, 'rooms', currentRoom.id), { hostId: otherPlayers[0].id });
        } else {
          await updateDoc(doc(db, 'rooms', currentRoom.id), { status: 'finished' });
        }
      }
      
      setCurrentRoom(null);
      setView('landing');
      showToast("Left the room", "success");
    } catch (error) {
      console.error("Error leaving room:", error);
      showToast("Failed to leave room", "error");
    }
  };

  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration. ");
        }
      }
    }
    if (user) testConnection();
  }, [user]);

  useEffect(() => {
    drawingLinesRef.current = drawingLines;
  }, [drawingLines]);

  // Preload sounds
  useEffect(() => {
    // Check for redirect result
    getRedirectResult(auth).then((result) => {
      if (result?.user) {
        console.log("Redirect sign-in successful:", result.user.email);
        showToast(`Welcome back, ${result.user.displayName || 'Player'}!`, "success");
      }
    }).catch(err => {
      console.error("Redirect sign-in error:", err);
      // Ignore common non-fatal errors
      if (err.code !== 'auth/web-storage-unsupported' && err.code !== 'auth/operation-not-supported-in-this-environment') {
        showToast(`Sign-in error: ${err.message}`, "error");
      }
    });

    Object.values(SOUNDS).forEach(url => {
      if (!audioCache[url]) {
        const audio = new Audio(url);
        audio.preload = 'auto';
        audioCache[url] = audio;
      }
    });

    // Initialize BGM
    if (!bgmRef.current) {
      const audio = new Audio(SOUNDS.BGM);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0.2;
      bgmRef.current = audio;
    }

    const startBgm = () => {
      if (bgmRef.current && bgmRef.current.paused) {
        bgmRef.current.play().catch(e => console.warn("BGM autoplay blocked:", e));
      }
      window.removeEventListener('click', startBgm);
      window.removeEventListener('keydown', startBgm);
    };

    window.addEventListener('click', startBgm);
    window.addEventListener('keydown', startBgm);

    return () => {
      if (bgmRef.current) {
        bgmRef.current.pause();
      }
      window.removeEventListener('click', startBgm);
      window.removeEventListener('keydown', startBgm);
    };
  }, []);

  const playSound = useCallback((url: string) => {
    try {
      if (!audioCache[url]) {
        audioCache[url] = new Audio(url);
      }
      const audio = audioCache[url];
      audio.currentTime = 0;
      audio.volume = sfxVolume;
      audio.play().catch(e => console.warn("Audio play blocked or failed:", e));
    } catch (e) {
      console.error("Sound error:", e);
    }
  }, [sfxVolume]);

  const [brushColor, setBrushColor] = useState('#000000');
  const [brushWidth, setBrushWidth] = useState(5);
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');

  const useDevice = () => {
    const [device, setDevice] = useState<'mobile' | 'tablet' | 'desktop'>('desktop');

    useEffect(() => {
      const handleResize = () => {
        const width = window.innerWidth;
        if (width < 640) setDevice('mobile');
        else if (width < 1024) setDevice('tablet');
        else setDevice('desktop');
      };
      handleResize();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }, []);

    return device;
  };

  const device = useDevice();
  const isMobile = device === 'mobile';
  const isTablet = device === 'tablet';

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ message: msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const toggleBgm = () => {
    const newState = !isBgmEnabled;
    setIsBgmEnabled(newState);
    playSound(SOUNDS.CLICK);
    
    if (bgmRef.current) {
      if (newState) {
        const shouldPlay = view === 'landing' || (view === 'results' && showBgmOnResults);
        if (shouldPlay) {
          bgmRef.current.play().catch(e => console.warn("BGM toggle play failed:", e));
        }
      } else {
        bgmRef.current.pause();
      }
    }
  };

  // Loading simulation
  useEffect(() => {
    if (!loading || showSplash) return;

    const texts = [
      'Loading assets...',
      'Loading files...',
      'Initializing database...',
      'Connecting to server...',
      'Preparing canvas...',
      'Ready!'
    ];

    let currentProgress = 0;
    const totalDuration = 5000; // 5 seconds
    const intervalTime = 50;
    const totalSteps = totalDuration / intervalTime;
    const increment = 100 / totalSteps;

    const interval = setInterval(() => {
      currentProgress = Math.min(100, currentProgress + increment);
      
      setLoadingProgress(currentProgress);
      
      // Play tech sound on progress
      if (Math.random() < 0.3) playSound(SOUNDS.TECH);
      
      const textIndex = Math.min(texts.length - 1, Math.floor((currentProgress / 100) * (texts.length - 0.1)));
      setLoadingText(texts[textIndex]);

      if (currentProgress >= 100) {
        clearInterval(interval);
        setTimeout(() => {
          setIsAppReady(true);
          setLoading(false);
          // Don't show instructions immediately if splash is still showing
          if (!showSplash) setShowInstructions(true);
        }, 500);
      }
    }, intervalTime);

    return () => clearInterval(interval);
  }, [loading, showSplash]);

  // BGM Control
  useEffect(() => {
    if (!bgmRef.current) return;
    bgmRef.current.volume = bgmVolume;
    
    const shouldPlayBgm = isBgmEnabled && (view === 'landing' || (view === 'results' && showBgmOnResults));
    
    if (shouldPlayBgm) {
      // Use a small timeout to ensure state has settled
      const timer = setTimeout(() => {
        bgmRef.current?.play().catch(() => {
          // If it fails, it's likely due to autoplay policy
          console.log("BGM autoplay blocked, waiting for interaction");
        });
      }, 100);
      return () => clearTimeout(timer);
    } else {
      bgmRef.current.pause();
    }
  }, [isBgmEnabled, bgmVolume, view, showBgmOnResults]);

  // Global interaction listener to unlock audio
  useEffect(() => {
    const unlockAudio = () => {
      if (isBgmEnabled && bgmRef.current && bgmRef.current.paused) {
        const shouldPlay = view === 'landing' || (view === 'results' && showBgmOnResults);
        if (shouldPlay) {
          bgmRef.current.play().catch(() => {});
        }
      }
      // We only need to unlock once
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };

    window.addEventListener('click', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    window.addEventListener('touchstart', unlockAudio);

    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, [isBgmEnabled, view, showBgmOnResults]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
      // We don't set loading false here anymore, the simulation handles it
    });
    return unsubscribe;
  }, []);

  // Auto-start logic for Quick Play rooms (only for host)
  useEffect(() => {
    if (!currentRoom || currentRoom.status !== 'waiting' || !currentRoom.isQuickPlay || !user) return;
    
    if (currentRoom.hostId !== user.uid) return;

    // Start immediately for Quick Play
    startGame();
  }, [currentRoom?.id, currentRoom?.status, currentRoom?.isQuickPlay, user]);

  // Persistent User Data Listener
  useEffect(() => {
    if (!user) {
      setUserCoins(0);
      return;
    }

    const userRef = doc(db, 'users', user.uid);
    const unsubUser = onSnapshot(userRef, (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        setUserCoins(data.totalCoins || 0);
        setUserInventory({
          freeze: data.inventory?.freeze || 0,
          hint: data.inventory?.hint || 0,
          reveal: data.inventory?.reveal || 0,
          skip: data.inventory?.skip || 0,
          magnet: data.inventory?.magnet || 0,
          booster: data.inventory?.booster || 0,
          streak_saver: data.inventory?.streak_saver || 0,
          brushSkins: Array.from(new Set(data.inventory?.brushSkins || [])),
          unlockedThemes: Array.from(new Set(data.inventory?.unlockedThemes || []))
        });
        setUserStats(data.stats || { wins: 0, totalPoints: 0, gamesPlayed: 0 });
        setUserStreak(data.streak || { current: 0, lastCheckIn: '', max: 0 });
        setDailyRewards(data.dailyRewards || { lastClaimedAt: 0, claimedDays: [], isBeginnerTrackActive: true });
        setAvatarUrl(data.avatarUrl);
        if (data.displayName && !playerName) {
          setPlayerName(data.displayName);
        }
        
        // Check streak on login
        checkStreak(data);
      } else {
        // Initialize user doc if it doesn't exist
        const initialName = user.displayName || 'Anonymous';
        setPlayerName(initialName);
        setDoc(userRef, {
          displayName: initialName,
          totalCoins: 0,
          inventory: { freeze: 0, hint: 0, reveal: 0, skip: 0, magnet: 0, booster: 0, brushSkins: [], unlockedThemes: [] },
          stats: { wins: 0, totalPoints: 0, gamesPlayed: 0 },
          streak: { current: 1, lastCheckIn: new Date().toISOString(), max: 1 },
          dailyRewards: { lastClaimedAt: 0, claimedDays: [], isBeginnerTrackActive: true },
          lastActive: serverTimestamp()
        }, { merge: true }).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}`));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    });

    return () => unsubUser();
  }, [user]);

  // Room listener
  useEffect(() => {
    if (!currentRoom?.id) return;

    const roomRef = doc(db, 'rooms', currentRoom.id);
    const unsubRoom = onSnapshot(roomRef, (doc) => {
      if (doc.exists()) {
        const data = doc.data() as Room;
        setCurrentRoom({ ...data, id: doc.id });
        if (data.status === 'playing') setView('game');
        else if (data.status === 'finished') setView('results');
        else setView('lobby');
      } else {
        setCurrentRoom(null);
        setView('landing');
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `rooms/${currentRoom?.id || 'unknown'}`);
    });

    const playersRef = collection(db, 'rooms', currentRoom.id, 'players');
    const unsubPlayers = onSnapshot(playersRef, (snapshot) => {
      const pList = snapshot.docs.map(d => ({ ...d.data(), id: d.id } as Player));
      // Deduplicate by ID just in case
      const uniquePlayers = Array.from(new Map(pList.map(p => [p.id, p])).values());
      setPlayers(uniquePlayers);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `rooms/${currentRoom?.id}/players`);
    });

    const messagesRef = collection(db, 'rooms', currentRoom.id, 'messages');
    const qMessages = query(messagesRef, orderBy('createdAt', 'asc'), limit(50));
    const unsubMessages = onSnapshot(qMessages, (snapshot) => {
      const mList = snapshot.docs.map(d => ({ ...d.data(), id: d.id } as Message));
      // Deduplicate by ID
      const uniqueMessages = Array.from(new Map(mList.map(m => [m.id, m])).values());
      setMessages(uniqueMessages);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `rooms/${currentRoom?.id}/messages`);
    });

    const drawingRef = doc(db, 'rooms', currentRoom.id, 'drawing', 'current');
    const unsubDrawing = onSnapshot(drawingRef, (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        // If I'm the drawer, I'm the source of truth for drawingLines.
        // Only update from Firestore if I'm NOT the drawer or if it's the initial load.
        const isDrawer = user?.uid === currentRoom.currentDrawerId;
        const isHostForBot = currentRoom.hostId === user?.uid && players.find(p => p.id === currentRoom.currentDrawerId)?.isBot;
        
        if (!isDrawer && !isHostForBot) {
          setDrawingLines(JSON.parse(data.lines || '[]'));
        }
      } else {
        setDrawingLines([]);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `rooms/${currentRoom?.id}/drawing/current`);
    });

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubMessages();
      unsubDrawing();
    };
  }, [currentRoom?.id]);

  // Results countdown logic
  useEffect(() => {
    if (view !== 'results') {
      setResultsCountdown(20);
      return;
    }

    const timer = setInterval(() => {
      setResultsCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          setView('landing');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [view]);

  // Stats tracking on game finish
  useEffect(() => {
    if (view === 'results' && currentRoom && !hasUpdatedStats && user) {
      const updateStats = async () => {
        const userRef = doc(db, 'users', user.uid);
        const currentPlayer = players.find(p => p.id === user.uid);
        if (!currentPlayer) return;

        // Determine if won
        const sortedPlayers = [...players].sort((a, b) => b.score - a.score);
        const isWinner = sortedPlayers[0]?.id === user.uid;

        try {
          await runTransaction(db, async (transaction) => {
            const uSnap = await transaction.get(userRef);
            if (!uSnap.exists()) return;
            const uData = uSnap.data();
            const stats = uData.stats || { wins: 0, totalPoints: 0, gamesPlayed: 0 };
            
            transaction.update(userRef, {
              stats: {
                wins: stats.wins + (isWinner ? 1 : 0),
                totalPoints: stats.totalPoints + currentPlayer.score,
                gamesPlayed: stats.gamesPlayed + 1
              }
            });
          });

          // Save to Climb Leaderboard if in climb mode
          if (currentRoom.mode === 'climb') {
            await addDoc(collection(db, 'climb_leaderboard'), {
              userId: user.uid,
              playerName: playerName || user.displayName || 'Anonymous',
              avatarUrl: avatarUrl || '',
              score: currentPlayer.score,
              createdAt: serverTimestamp()
            });
          }

          setHasUpdatedStats(true);
        } catch (e) {
          console.error("Failed to update stats:", e);
        }
      };
      updateStats();
    } else if (view !== 'results') {
      setHasUpdatedStats(false);
    }
  }, [view, currentRoom?.id, user, players]);

  useEffect(() => {
    if (view === 'results') {
      confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
      playSound(SOUNDS.WINNER);
      
      const timer = setTimeout(() => {
        if (audioCache[SOUNDS.WINNER]) {
          audioCache[SOUNDS.WINNER].pause();
          audioCache[SOUNDS.WINNER].currentTime = 0;
        }
        setShowBgmOnResults(true);
      }, 5000);
      
      return () => {
        clearTimeout(timer);
        setShowBgmOnResults(false);
        if (audioCache[SOUNDS.WINNER]) {
          audioCache[SOUNDS.WINNER].pause();
          audioCache[SOUNDS.WINNER].currentTime = 0;
        }
      };
    }
  }, [view]);

  // Timer logic (only for host)
  useEffect(() => {
    if (!currentRoom || currentRoom.status !== 'playing' || !user) return;
    
    if (currentRoom.hostId !== user.uid) return;

    const interval = setInterval(async () => {
      if (currentRoom.timeLeft > 0) {
        // Update every 2 seconds to save quota
        await updateDoc(doc(db, 'rooms', currentRoom.id), {
          timeLeft: Math.max(0, currentRoom.timeLeft - 2)
        });
      } else {
        // Round ended
        handleRoundEnd();
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [currentRoom, players, user]);

  useEffect(() => {
    setIsBoosterActive(false);
  }, [currentRoom?.currentWord, currentRoom?.id, currentRoom?.status]);

  // Bot logic (only for host)
  const botDrawingStepRef = useRef<number>(0);
  const lastBotWordRef = useRef<string>('');

  useEffect(() => {
    if (!currentRoom || currentRoom.status !== 'playing' || !user) return;
    if (currentRoom.hostId !== user.uid) return;

    const bots = players.filter(p => p.isBot);
    if (bots.length === 0) return;

    // Reset drawing step if word changes
    if (currentRoom.currentWord !== lastBotWordRef.current) {
      botDrawingStepRef.current = 0;
      lastBotWordRef.current = currentRoom.currentWord;
    }

    const botInterval = setInterval(async () => {
      const drawerBot = bots.find(b => b.id === currentRoom.currentDrawerId);
      const guessingBots = bots.filter(b => b.id !== currentRoom.currentDrawerId && !b.hasGuessedCorrectly);

      // Bot Drawing (if a bot is the drawer)
      if (drawerBot) {
        const word = currentRoom.currentWord;
        // Center the drawing
        const wordWidth = word.length * 120 * 1.2;
        const startX = Math.max(50, (1000 - wordWidth) / 2);
        const startY = 400;
        const allLines = getWordPoints(word, startX, startY, 1000, 800);
        
        if (botDrawingStepRef.current < allLines.length) {
          const linePoints = allLines[botDrawingStepRef.current];
          const newLine: DrawingLine = {
            tool: 'pen',
            points: linePoints,
            color: '#000000',
            strokeWidth: 6
          };
          const updatedLines = [...drawingLinesRef.current, newLine];
          await handleDraw(updatedLines);
          botDrawingStepRef.current++;
        }
      }

      // Bot Guessing (one random guessing bot per interval)
      const drawingProgress = drawingLinesRef.current.length;
      const botDrawingProgress = botDrawingStepRef.current;
      const totalProgress = Math.max(drawingProgress, botDrawingProgress);
      
      // Bots start guessing after some drawing progress
      const canGuessCorrectly = totalProgress >= 8;
      
      if (guessingBots.length > 0 && Math.random() < 0.15) { // Further reduced from 0.25
        const activeBot = guessingBots[Math.floor(Math.random() * guessingBots.length)];
        
        // Chance to guess correctly increases with drawing progress
        // Max 20% chance per interval if drawing is well underway
        const correctGuessChance = Math.max(0, Math.min(0.2, (totalProgress - 8) * 0.02));
        const shouldGuessCorrect = canGuessCorrectly && Math.random() < correctGuessChance;
        
        if (shouldGuessCorrect) {
          await handleBotGuess(activeBot, currentRoom.currentWord);
        } else {
          const randomGuesses = [
            "Is it a cat?", "Looks like a tree", "Maybe a house?", "I don't know!", 
            "Cool drawing!", "What is that?", "Interesting...", "Hmm...", 
            "Wait, I know!", "Is it a dog?", "A bird?", "A car?", "A plane?",
            "Super cool!", "I'm close!", "Almost got it!", "Is it food?"
          ];
          // Only send incorrect guesses if there's at least some drawing
          if (totalProgress > 3 || Math.random() < 0.05) {
            await handleBotGuess(activeBot, randomGuesses[Math.floor(Math.random() * randomGuesses.length)]);
          }
        }
      }
    }, 1000); // Faster interval for smoother drawing

    return () => clearInterval(botInterval);
  }, [currentRoom?.id, currentRoom?.status, currentRoom?.currentDrawerId, currentRoom?.hostId, currentRoom?.currentWord, players, user]);

  const handleBotGuess = async (bot: Player, text: string) => {
    if (!currentRoom) return;
    
    const normalizedGuess = text.trim().toLowerCase();
    const normalizedWord = currentRoom.currentWord.trim().toLowerCase();
    const isCorrect = normalizedGuess === normalizedWord;
    
    if (isCorrect && !bot.hasGuessedCorrectly) {
      await addDoc(collection(db, 'rooms', currentRoom.id, 'messages'), {
        senderId: 'system',
        senderName: 'System',
        text: `${bot.name} guessed the word!`,
        type: 'guess',
        createdAt: serverTimestamp()
      });

      // Stop timer to end round immediately
      await updateDoc(doc(db, 'rooms', currentRoom.id), { timeLeft: 0 });

      const botRef = doc(db, 'rooms', currentRoom.id, 'players', bot.id);
      const config = MODE_CONFIG[currentRoom.mode];
      await updateDoc(botRef, {
        score: bot.score + Math.round(POINTS_PER_GUESS * config.pointsMultiplier),
        coins: bot.coins + Math.round(COINS_PER_GUESS * config.pointsMultiplier),
        hasGuessedCorrectly: true
      });
    } else if (!isCorrect) {
      await addDoc(collection(db, 'rooms', currentRoom.id, 'messages'), {
        senderId: bot.id,
        senderName: bot.name,
        text,
        type: 'chat',
        createdAt: serverTimestamp()
      });
    }
  };

  const handleRoundEnd = async () => {
    if (!currentRoom) return;

    // Reveal the word to everyone
    await addDoc(collection(db, 'rooms', currentRoom.id, 'messages'), {
      senderId: 'system',
      senderName: 'System',
      text: `The word was: ${currentRoom.currentWord}`,
      type: 'system',
      createdAt: serverTimestamp()
    });
    
    const config = MODE_CONFIG[currentRoom.mode];
    const nextRound = currentRoom.currentRound + 1;
    if (nextRound > config.totalRounds) {
      await updateDoc(doc(db, 'rooms', currentRoom.id), { status: 'finished' });
    } else {
      // Pick next drawer
      const currentIndex = players.findIndex(p => p.id === currentRoom.currentDrawerId);
      const nextIndex = (currentIndex + 1) % players.length;
      const nextDrawer = players[nextIndex];
      if (!nextDrawer) return;
      
      let nextWord = '';
      if (currentRoom.mode === 'theme') {
        const themes = Object.keys(THEME_WORDS) as (keyof typeof THEME_WORDS)[];
        const randomTheme = themes[Math.floor(Math.random() * themes.length)];
        const words = THEME_WORDS[randomTheme];
        nextWord = words[Math.floor(Math.random() * words.length)];
      } else {
        nextWord = WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)];
      }

      // Reset hasGuessedCorrectly for all players
      const playersRef = collection(db, 'rooms', currentRoom.id, 'players');
      const playersSnap = await getDocs(playersRef);
      const batch = playersSnap.docs.map(playerDoc => 
        updateDoc(doc(db, 'rooms', currentRoom.id, 'players', playerDoc.id), {
          hasGuessedCorrectly: false
        })
      );
      await Promise.all(batch);

      setRevealedLetters({}); // Clear revealed letters for new round
      playSound(SOUNDS.ROUND_START);
      botDrawingStepRef.current = 0;

      await updateDoc(doc(db, 'rooms', currentRoom.id), {
        currentRound: nextRound,
        currentDrawerId: nextDrawer.id,
        currentWord: nextWord,
        timeLeft: config.roundTime,
        drawerRewarded: false
      });

      // Clear canvas
      await setDoc(doc(db, 'rooms', currentRoom.id, 'drawing', 'current'), {
        lines: '[]',
        updatedAt: serverTimestamp()
      });

      await addDoc(collection(db, 'rooms', currentRoom.id, 'messages'), {
        senderId: 'system',
        senderName: 'System',
        text: `Round ${nextRound} started! ${nextDrawer.name} is drawing.`,
        type: 'system',
        createdAt: serverTimestamp()
      });
    }
  };

  const joinRoom = async (roomId: string) => {
    if (!user || !playerName.trim()) return;
    setLoading(true);
    try {
      const roomRef = doc(db, 'rooms', roomId);
      const roomSnap = await getDoc(roomRef);
      
      if (!roomSnap.exists()) {
        showToast('Room not found');
        return;
      }

      const roomData = roomSnap.data() as Room;
      const isHost = roomData.hostId === user.uid;

      const playerRef = doc(db, 'rooms', roomId, 'players', user.uid);
      await setDoc(playerRef, {
        name: playerName,
        avatarUrl: avatarUrl || null,
        score: 0,
        coins: 0,
        isReady: isHost,
        isHost: isHost,
        lastActive: new Date().toISOString()
      });

      setCurrentRoom({ ...roomData, id: roomId });
      setView('lobby');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const startGameInternal = useCallback(async (room: Room, playerList: Player[]) => {
    const config = MODE_CONFIG[room.mode];
    const firstDrawer = playerList[0];
    if (!firstDrawer) return;
    
    let firstWord = '';
    if (room.mode === 'theme') {
      const themes = Object.keys(THEME_WORDS) as (keyof typeof THEME_WORDS)[];
      const randomTheme = themes[Math.floor(Math.random() * themes.length)];
      const words = THEME_WORDS[randomTheme];
      firstWord = words[Math.floor(Math.random() * words.length)];
    } else {
      firstWord = WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)];
    }

    await updateDoc(doc(db, 'rooms', room.id), {
      status: 'playing',
      currentRound: 1,
      currentDrawerId: firstDrawer.id,
      currentWord: firstWord,
      timeLeft: config.roundTime
    });

    botDrawingStepRef.current = 0;

    await addDoc(collection(db, 'rooms', room.id, 'messages'), {
      senderId: 'system',
      senderName: 'System',
      text: `Game started! ${firstDrawer.name} is drawing.`,
      type: 'system',
      createdAt: serverTimestamp()
    });
  }, []);

  const createRoom = useCallback(async (withBots = false, autoStart = false) => {
    if (!user || !playerName.trim()) return;
    setLoading(true);
    try {
      const config = MODE_CONFIG[selectedMode];
      const roomName = withBots 
        ? `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]} ${NOUNS[Math.floor(Math.random() * NOUNS.length)]} ${Math.floor(Math.random() * 999)}`
        : `${playerName}'s Room`;
      const roomData = {
        name: roomName,
        status: 'waiting',
        mode: selectedMode,
        currentRound: 0,
        totalRounds: config.totalRounds,
        currentDrawerId: '',
        currentWord: '',
        timeLeft: config.roundTime,
        createdAt: serverTimestamp(),
        lastActive: serverTimestamp(),
        isQuickPlay: withBots,
        hostId: user.uid
      };

      const roomRef = await addDoc(collection(db, 'rooms'), roomData);
      
      const playerRef = doc(db, 'rooms', roomRef.id, 'players', user.uid);
      await setDoc(playerRef, {
        name: playerName,
        avatarUrl: avatarUrl || null,
        score: 0,
        coins: 0,
        isReady: true,
        isHost: true,
        lastActive: new Date().toISOString()
      });

      const botPlayers: Player[] = [];
      if (withBots) {
        // Add 2 bots
        for (let i = 0; i < 2; i++) {
          const botId = `bot_${Math.random().toString(36).substr(2, 9)}`;
          const botData = {
            name: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)],
            score: 0,
            coins: 0,
            isReady: true,
            isHost: false,
            isBot: true,
            lastActive: new Date().toISOString()
          };
          await setDoc(doc(db, 'rooms', roomRef.id, 'players', botId), botData);
          botPlayers.push({ ...botData, id: botId });
        }
      }

      const finalRoom = { ...roomData, id: roomRef.id } as unknown as Room;
      setCurrentRoom(finalRoom);
      
      if (autoStart) {
        // We need the players list to start the game
        const allPlayers = [{ id: user.uid, name: playerName, score: 0, coins: 0, isReady: true, isHost: true, lastActive: new Date().toISOString() }, ...botPlayers];
        await startGameInternal(finalRoom, allPlayers);
        setView('game'); // Immediate transition for Quick Play
      } else {
        setView('lobby');
      }
    } catch (e) {
      console.error(e);
      showToast("Failed to create room", "error");
    } finally {
      setLoading(false);
    }
  }, [user, playerName, selectedMode, avatarUrl, playSound, startGameInternal]);

  const startGame = useCallback(async () => {
    if (!currentRoom || !user) return;
    await startGameInternal(currentRoom, players);
  }, [currentRoom, user, players, startGameInternal]);

  const lastDrawTimeRef = useRef<number>(0);
  const handleDraw = async (lines: DrawingLine[]) => {
    if (!currentRoom || !user) return;
    
    // Only the current drawer should be able to draw
    const isDrawer = user.uid === currentRoom.currentDrawerId;
    const isHostForBot = currentRoom.hostId === user.uid && players.find(p => p.id === currentRoom.currentDrawerId)?.isBot;

    if (!isDrawer && !isHostForBot) return;

    // Update local state immediately for smoothness
    setDrawingLines(lines);

    // Throttle Firestore writes to every 300ms to save quota
    const now = Date.now();
    if (now - lastDrawTimeRef.current < 300 && lines.length > 0) return;
    lastDrawTimeRef.current = now;

    try {
      await setDoc(doc(db, 'rooms', currentRoom.id, 'drawing', 'current'), {
        lines: JSON.stringify(lines),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `rooms/${currentRoom.id}/drawing/current`);
    }
  };

  const updatePlayerName = async (newName: string) => {
    if (!user || !newName.trim()) return;
    setPlayerName(newName);
    
    // Update in users collection
    const userRef = doc(db, 'users', user.uid);
    await updateDoc(userRef, { displayName: newName }).catch(() => {});

    // Update in current room if in one
    if (currentRoom) {
      const playerRef = doc(db, 'rooms', currentRoom.id, 'players', user.uid);
      await updateDoc(playerRef, { name: newName }).catch(() => {});
    }
  };

  const checkStreak = async (userData: any) => {
    if (!user) return;
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const lastCheckIn = userData.streak?.lastCheckIn || '';
    
    if (lastCheckIn === todayStr) return; // Already checked in today

    const userRef = doc(db, 'users', user.uid);
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    let newStreak = 1;
    if (lastCheckIn === yesterdayStr) {
      newStreak = (userData.streak?.current || 0) + 1;
    }

    const maxStreak = Math.max(newStreak, userData.streak?.max || 0);
    
    // Reward for streak
    const streakReward = newStreak * 50; // 50 coins per streak day

    try {
      await updateDoc(userRef, {
        'streak.current': newStreak,
        'streak.lastCheckIn': todayStr,
        'streak.max': maxStreak,
        totalCoins: (userData.totalCoins || 0) + streakReward
      });

      setDailyRewardInfo({ streak: newStreak, reward: streakReward });
      setShowDailyReward(true);
      playSound(SOUNDS.SUCCESS);
    } catch (error) {
      console.error("Error updating streak:", error);
    }
  };

  const claimDailyReward = async (dayIndex: number) => {
    if (!user || !dailyRewards) return;
    
    const now = Date.now();
    const lastClaimedAt = dailyRewards.lastClaimedAt || 0;
    const hoursSinceLastClaim = (now - lastClaimedAt) / (1000 * 60 * 60);

    if (hoursSinceLastClaim < 24 && lastClaimedAt !== 0) {
      const remainingHours = Math.ceil(24 - hoursSinceLastClaim);
      showToast(`Come back in ${remainingHours} hours for your next reward!`);
      return;
    }

    // Check if it's the next day in sequence
    const nextDayToClaim = dailyRewards.claimedDays.length;
    if (dayIndex !== nextDayToClaim) {
      showToast('Please claim rewards in order!');
      return;
    }

    const reward = DAILY_REWARDS[dayIndex];
    if (!reward) return;

    const userRef = doc(db, 'users', user.uid);
    
    try {
      await runTransaction(db, async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists()) return;

        const data = userDoc.data();
        const currentInventory = data.inventory || {};
        const currentCoins = data.totalCoins || 0;
        const currentClaimedDays = data.dailyRewards?.claimedDays || [];

        let updateData: any = {
          'dailyRewards.lastClaimedAt': now,
          'dailyRewards.claimedDays': [...currentClaimedDays, dayIndex]
        };

        if (reward.id === 'all') {
          // Day 15: 2 of every power-up
          const powerups = ['freeze', 'hint', 'reveal', 'skip', 'magnet', 'booster'];
          powerups.forEach(p => {
            updateData[`inventory.${p}`] = (currentInventory[p] || 0) + 2;
          });
        } else if (reward.type === 'coins') {
          updateData.totalCoins = currentCoins + (reward.amount || 0);
        } else if (reward.type === 'powerup') {
          updateData[`inventory.${reward.id}`] = (currentInventory[reward.id!] || 0) + (reward.amount || 1);
        } else if (reward.type === 'skin') {
          const currentSkins = currentInventory.brushSkins || [];
          if (!currentSkins.includes(reward.id!)) {
            updateData['inventory.brushSkins'] = [...currentSkins, reward.id!];
          }
        }

        if (currentClaimedDays.length + 1 >= 15) {
          updateData['dailyRewards.isBeginnerTrackActive'] = false;
        }

        transaction.update(userRef, updateData);
      });

      showToast(`Claimed: ${reward.label}!`);
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 }
      });
      playSound(SOUNDS.SUCCESS);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  useEffect(() => {
    if (user && dailyRewards && view === 'landing') {
      const now = Date.now();
      const lastClaimedAt = dailyRewards.lastClaimedAt || 0;
      const hoursSinceLastClaim = (now - lastClaimedAt) / (1000 * 60 * 60);

      // If more than 48 hours passed since last claim, reset progress
      if (hoursSinceLastClaim > 48 && dailyRewards.claimedDays.length > 0) {
        const userRef = doc(db, 'users', user.uid);
        updateDoc(userRef, {
          'dailyRewards.claimedDays': [],
          'dailyRewards.lastClaimedAt': 0
        }).catch(e => console.error("Error resetting daily rewards:", e));
        showToast("You missed a day! Daily rewards reset to Day 1.", "error");
        return;
      }

      if (hoursSinceLastClaim >= 24 && dailyRewards.isBeginnerTrackActive) {
        setShowDailyRewardsModal(true);
      } else if (lastClaimedAt === 0 && dailyRewards.isBeginnerTrackActive) {
        setShowDailyRewardsModal(true);
      }
    }
  }, [user, dailyRewards?.lastClaimedAt, dailyRewards?.claimedDays.length, view]);

  const buyBrushSkin = async (skinId: string) => {
    if (!user) return;
    const skin = BRUSH_SKINS.find(s => s.id === skinId);
    if (!skin) return;

    if (userInventory.brushSkins.includes(skinId)) {
      showToast("You already own this skin!");
      return;
    }

    if (userCoins < skin.cost) {
      showToast("Not enough coins!");
      return;
    }

    try {
      await runTransaction(db, async (transaction) => {
        const userRef = doc(db, 'users', user.uid);
        const uSnap = await transaction.get(userRef);
        if (!uSnap.exists()) throw new Error("User profile not found");
        
        const uData = uSnap.data();
        if ((uData.totalCoins || 0) < skin.cost) throw new Error("Not enough coins");

        const currentSkins = uData.inventory?.brushSkins || [];
        if (currentSkins.includes(skinId)) throw new Error("Already owned");
        
        transaction.update(userRef, {
          totalCoins: uData.totalCoins - skin.cost,
          'inventory.brushSkins': [...currentSkins, skinId]
        });
      });
      showToast(`Unlocked ${skin.name}!`);
      playSound(SOUNDS.SUCCESS);
    } catch (error) {
      console.error("Error buying skin:", error);
      showToast("Purchase failed");
    }
  };

  const buyLegendaryBundle = async (bundleId: string) => {
    if (!user) {
      showToast("Please sign in to make purchases");
      return;
    }

    try {
      const response = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          bundleId,
          userId: user.uid,
        }),
      });

      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        showToast(data.error || "Failed to start checkout");
      }
    } catch (error) {
      console.error("Error starting checkout:", error);
      showToast("Failed to connect to payment server");
    }
  };

  const handleGoogleSignIn = async (useRedirect = false) => {
    console.log(`Attempting Google Sign-in with ${useRedirect ? 'Redirect' : 'Popup'}...`);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    if (useRedirect) {
      try {
        await signInWithRedirect(auth, provider);
      } catch (err: any) {
        console.error("Redirect sign-in error:", err);
        showToast(`Redirect failed: ${err.message}`, "error");
      }
    } else {
      try {
        const result = await signInWithPopup(auth, provider);
        console.log("Sign-in successful:", result.user.email);
        showToast(`Welcome, ${result.user.displayName || 'Player'}!`, "success");
      } catch (err: any) {
        console.error("Sign-in error:", err);
        if (err.code === 'auth/popup-blocked') {
          showToast("Popup blocked! Trying redirect sign-in...", "error");
          setTimeout(() => handleGoogleSignIn(true), 1500);
        } else if (err.code === 'auth/unauthorized-domain') {
          showToast("Access Denied! Domain not authorized.", "error");
          alert(`SIGN-IN ERROR: This app's domain (${window.location.origin}) is not authorized in your Firebase project. \n\nTo fix this:\n1. Go to Firebase Console\n2. Authentication > Settings > Authorized Domains\n3. Add: ${window.location.origin}`);
        } else if (err.message?.includes('403') || err.code === 'auth/internal-error') {
          showToast("Google Sign-in blocked (403). Try Guest Mode?", "error");
        } else if (err.code === 'auth/popup-closed-by-user') {
          showToast("Sign-in cancelled.", "error");
        } else {
          showToast(`Sign-in failed: ${err.message}`, "error");
        }
      }
    }
  };

  const handleGuestSignIn = async () => {
    try {
      const { signInAnonymously } = await import('firebase/auth');
      const result = await signInAnonymously(auth);
      console.log("Guest sign-in successful:", result.user.uid);
      showToast("Signed in as Guest!", "success");
    } catch (err: any) {
      console.error("Guest sign-in error:", err);
      showToast(`Guest sign-in failed: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const paymentStatus = urlParams.get('payment');
    
    if (paymentStatus === 'success') {
      showToast("Payment successful! Your items are being added.", "success");
      confetti({
        particleCount: 200,
        spread: 100,
        origin: { y: 0.6 }
      });
      // Clear URL params
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (paymentStatus === 'cancel') {
      showToast("Payment cancelled.", "error");
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const buyTheme = async (themeId: string) => {
    if (!user) return;
    const theme = UNLOCKABLE_THEMES.find(t => t.id === themeId);
    if (!theme) return;

    if (userInventory.unlockedThemes.includes(themeId)) {
      showToast("You already own this theme!");
      return;
    }

    if (userCoins < theme.cost) {
      showToast("Not enough coins!");
      return;
    }

    try {
      await runTransaction(db, async (transaction) => {
        const userRef = doc(db, 'users', user.uid);
        const uSnap = await transaction.get(userRef);
        if (!uSnap.exists()) throw new Error("User profile not found");
        
        const uData = uSnap.data();
        if ((uData.totalCoins || 0) < theme.cost) throw new Error("Not enough coins");

        const currentThemes = uData.inventory?.unlockedThemes || [];
        if (currentThemes.includes(themeId)) throw new Error("Already owned");
        
        transaction.update(userRef, {
          totalCoins: uData.totalCoins - theme.cost,
          'inventory.unlockedThemes': [...currentThemes, themeId]
        });
      });
      showToast(`Unlocked ${theme.name}!`);
      playSound(SOUNDS.SUCCESS);
    } catch (error) {
      console.error("Error buying theme:", error);
      showToast("Purchase failed");
    }
  };

  const handleUpdateProfile = async () => {
    if (!user || !editName.trim()) return;
    
    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        displayName: editName.trim(),
        avatarUrl: editAvatar.trim()
      });
      
      setPlayerName(editName.trim());
      setAvatarUrl(editAvatar.trim());
      
      // Update in current room if in one
      if (currentRoom) {
        const playerRef = doc(db, 'rooms', currentRoom.id, 'players', user.uid);
        await updateDoc(playerRef, { 
          name: editName.trim(),
          avatarUrl: editAvatar.trim() 
        }).catch(() => {});
      }
      
      setIsEditingProfile(false);
      showToast('Profile updated successfully!', 'success');
    } catch (e) {
      console.error("Failed to update profile:", e);
      showToast('Failed to update profile', 'error');
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!currentRoom || !user) return;

    const normalizedGuess = text.trim().toLowerCase();
    const normalizedWord = currentRoom.currentWord.trim().toLowerCase();
    const isCorrect = normalizedGuess === normalizedWord;
    const isDrawer = user.uid === currentRoom.currentDrawerId;
    const currentPlayer = players.find(p => p.id === user.uid);

    if (isCorrect && !isDrawer && currentRoom.status === 'playing' && !currentPlayer?.hasGuessedCorrectly) {
      // Correct guess!
      playSound(SOUNDS.CORRECT);
      setGuessingStreak(prev => prev + 1);
      
      await addDoc(collection(db, 'rooms', currentRoom.id, 'messages'), {
        senderId: 'system',
        senderName: 'System',
        text: `${playerName} guessed the word!`,
        type: 'guess',
        createdAt: serverTimestamp()
      });

      // Stop timer to end round immediately
      await updateDoc(doc(db, 'rooms', currentRoom.id), { timeLeft: 0 });

      // Update score in room and persistent coins
      const roomRef = doc(db, 'rooms', currentRoom.id);
      const playerRef = doc(db, 'rooms', currentRoom.id, 'players', user.uid);
      const drawerRef = doc(db, 'rooms', currentRoom.id, 'players', currentRoom.currentDrawerId);
      const userRef = doc(db, 'users', user.uid);
      const drawerUserRef = doc(db, 'users', currentRoom.currentDrawerId);
      const config = MODE_CONFIG[currentRoom.mode];
      
      let earnedCoins = Math.round(COINS_PER_GUESS * config.pointsMultiplier);
      const earnedPoints = Math.round(POINTS_PER_GUESS * config.pointsMultiplier);

      // Booster logic
      if (isBoosterActive) {
        earnedCoins += 100;
        showToast("Booster Active! +100 bonus coins!", "success");
        setIsBoosterActive(false); // Reset after use
      }
      setGuessingStreak(prev => prev + 1);

      await runTransaction(db, async (transaction) => {
        const rSnap = await transaction.get(roomRef);
        const pSnap = await transaction.get(playerRef);
        const uSnap = await transaction.get(userRef);
        const dSnap = await transaction.get(drawerRef);
        const duSnap = await transaction.get(drawerUserRef);

        if (pSnap.exists()) {
          const data = pSnap.data();
          transaction.update(playerRef, {
            score: (data.score || 0) + earnedPoints,
            coins: (data.coins || 0) + earnedCoins,
            hasGuessedCorrectly: true
          });
        }

        // Drawer reward: +50 coins for drawing correctly (someone guessed)
        // Only reward once per round
        if (rSnap.exists() && !rSnap.data().drawerRewarded) {
          if (dSnap.exists()) {
            const dData = dSnap.data();
            transaction.update(drawerRef, {
              coins: (dData.coins || 0) + 50
            });
          }
          if (duSnap.exists()) {
            const duData = duSnap.data();
            transaction.update(drawerUserRef, {
              totalCoins: (duData.totalCoins || 0) + 50
            });
          }
          transaction.update(roomRef, { drawerRewarded: true });
        }

        const currentTotalCoins = uSnap.exists() ? (uSnap.data().totalCoins || 0) : 0;
        transaction.set(userRef, {
          totalCoins: currentTotalCoins + earnedCoins,
          lastActive: serverTimestamp(),
          displayName: playerName || user.displayName || 'Anonymous'
        }, { merge: true });
      });
    } else if (currentPlayer?.hasGuessedCorrectly && isCorrect) {
      // Already guessed, don't send message or just send as chat
      return;
    } else {
      // Incorrect guess
      if (!isDrawer && currentRoom.status === 'playing') {
        if (isStreakSaverActive) {
          showToast("Streak Saver Active! Guessing streak protected.", "success");
          setIsStreakSaverActive(false);
        } else {
          setGuessingStreak(0);
        }

        // Incorrect guess with Booster active
        if (isBoosterActive) {
          const userRef = doc(db, 'users', user.uid);
          await updateDoc(userRef, {
            totalCoins: increment(-100)
          });
          showToast("Booster Active! Incorrect guess: -100 coins", "error");
          setIsBoosterActive(false); // Reset after use
        }
      }

      await addDoc(collection(db, 'rooms', currentRoom.id, 'messages'), {
        senderId: user.uid,
        senderName: playerName,
        text,
        type: 'chat',
        createdAt: serverTimestamp()
      });
    }
  };

  const quickPlay = useCallback(async () => {
    if (!user || !playerName.trim()) {
      showToast("Please enter a nickname first");
      return;
    }
    setLoading(true);
    try {
      // Always create a fresh Quick Play room for immediate start and random name
      await createRoom(true, true);
    } catch (e) {
      console.error(e);
      showToast("Failed to start Quick Play");
    } finally {
      setLoading(false);
    }
  }, [user, playerName, createRoom]);

  const handleClimbAnimationComplete = useCallback(() => {
    setShowClimbAnimation(false);
    setHasWatchedClimbIntro(true);
    quickPlay();
  }, [quickPlay]);

  // Bot Chatting Logic
  useEffect(() => {
    if (!currentRoom || currentRoom.status !== 'playing' || !user) return;
    
    const botPlayers = players.filter(p => p.isBot);
    if (botPlayers.length === 0) return;

    const interval = setInterval(async () => {
      if (Math.random() > 0.1) return; // 10% chance to chat every 5 seconds

      const randomBot = botPlayers[Math.floor(Math.random() * botPlayers.length)];
      const personality = BOT_PERSONALITIES[Math.floor(Math.random() * BOT_PERSONALITIES.length)];
      const text = personality.messages[Math.floor(Math.random() * personality.messages.length)];

      await addDoc(collection(db, 'rooms', currentRoom.id, 'messages'), {
        senderId: randomBot.id,
        senderName: randomBot.name,
        text,
        type: 'chat',
        createdAt: serverTimestamp()
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [currentRoom?.id, currentRoom?.status, players]);

  // Replay Logic
  useEffect(() => {
    if (isReplaying && replayIndex < replayLines.length) {
      const timer = setTimeout(() => {
        setReplayIndex(prev => prev + 1);
      }, REPLAY_SPEED);
      return () => clearTimeout(timer);
    } else if (replayIndex >= replayLines.length) {
      setIsReplaying(false);
    }
  }, [isReplaying, replayIndex, replayLines.length]);

  const startReplay = () => {
    if (drawingLines.length === 0) return;
    setReplayLines(drawingLines);
    setReplayIndex(0);
    setIsReplaying(true);
    setShowReplay(true);
  };

  const buyPowerup = async (type: 'freeze' | 'hint' | 'reveal' | 'skip' | 'magnet' | 'booster' | 'streak_saver') => {
    if (!user) return;
    
    const costs = { freeze: 500, hint: 200, reveal: 300, skip: 250, magnet: 400, booster: 600, streak_saver: 450 };
    const cost = costs[type];

    if (userCoins < cost) {
      showToast("Not enough coins!");
      return;
    }

    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        [`inventory.${type}`]: increment(1),
        totalCoins: increment(-cost)
      });
      showToast(`Purchased ${type}!`, "success");
      playSound(SOUNDS.SUCCESS);
    } catch (error) {
      console.error("Error buying powerup:", error);
      showToast("Purchase failed", "error");
    }
  };

  const usePowerup = async (type: 'freeze' | 'hint' | 'reveal' | 'skip' | 'magnet' | 'booster' | 'streak_saver') => {
    if (!user || !currentRoom || currentRoom.status !== 'playing') return;
    
    if ((userInventory[type] || 0) <= 0) {
      showToast(`No ${type} power-ups in inventory!`);
      return;
    }

    try {
      await runTransaction(db, async (transaction) => {
        const userRef = doc(db, 'users', user.uid);
        const uSnap = await transaction.get(userRef);
        if (!uSnap.exists()) throw new Error("User profile not found");
        
        const uData = uSnap.data();
        if ((uData.inventory?.[type] || 0) <= 0) throw new Error(`No ${type} in inventory`);

        const roomRef = doc(db, 'rooms', currentRoom.id);
        const rSnap = await transaction.get(roomRef);
        if (!rSnap.exists()) throw new Error("Room not found");
        const rData = rSnap.data();

        // Update inventory
        const newInventory = { ...uData.inventory };
        newInventory[type] = Math.max(0, newInventory[type] - 1);

        transaction.update(userRef, { inventory: newInventory });

        // Apply effect
        if (type === 'freeze') {
          transaction.update(roomRef, { timeLeft: (rData.timeLeft || 0) + 15 });
        } else if (type === 'skip') {
          if (user.uid !== rData.currentDrawerId) throw new Error("Only drawer can skip");
          transaction.update(roomRef, { currentWord: WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)] });
        } else if (type === 'booster') {
          if (user.uid === rData.currentDrawerId) throw new Error("Drawer cannot use Booster");
          // Logic handled in handleSendMessage
        }
        
        // Update player inventory in room
        const pIdx = rData.players.findIndex((p: any) => p.id === user.uid);
        if (pIdx !== -1) {
          const newPlayers = [...rData.players];
          newPlayers[pIdx].inventory = newInventory;
          transaction.update(roomRef, { players: newPlayers });
        }
      });

      // Side effects
      playSound(SOUNDS.POWERUP);
      if (type === 'freeze') {
        await addDoc(collection(db, 'rooms', currentRoom.id, 'messages'), {
          senderId: 'system', senderName: 'System', text: `${playerName} used Time Freeze! +15s`, type: 'system', createdAt: serverTimestamp()
        });
      } else if (type === 'booster') {
        setIsBoosterActive(true);
        showToast("Booster Activated! Next guess: +100 correct, -100 incorrect.", "success");
      } else if (type === 'magnet') {
        const word = currentRoom.currentWord;
        const newRevealed = { ...revealedLetters };
        newRevealed[0] = word[0];
        newRevealed[word.length - 1] = word[word.length - 1];
        setRevealedLetters(newRevealed);
        showToast("Magnet used! First and last letters revealed.", "success");
      } else if (type === 'hint') {
        const word = currentRoom.currentWord;
        const unrevealedIndices = [];
        for (let i = 0; i < word.length; i++) {
          if (word[i] !== ' ' && !revealedLetters[i]) unrevealedIndices.push(i);
        }
        if (unrevealedIndices.length > 0) {
          const hintIndex = unrevealedIndices[Math.floor(Math.random() * unrevealedIndices.length)];
          setRevealedLetters(prev => ({ ...prev, [hintIndex]: word[hintIndex] }));
          showToast(`Hint: The word has '${word[hintIndex]}' at position ${hintIndex + 1}`);
        }
      } else if (type === 'reveal') {
        const word = currentRoom.currentWord;
        let category = "General";
        for (const [cat, words] of Object.entries(THEME_WORDS)) {
          if (words.includes(word)) { category = cat; break; }
        }
        showToast(`Category: This word is related to ${category}`);
      } else if (type === 'streak_saver') {
        setIsStreakSaverActive(true);
        showToast("Streak Saver Activated! Your next incorrect guess won't reset your combo.", "success");
      }
    } catch (error) {
      console.error("Error using powerup:", error);
      showToast(error instanceof Error ? error.message : "Failed to use power-up", "error");
    }
  };

  const reportDrawer = async (drawerId: string) => {
    if (!currentRoom || !user) return;
    
    try {
      const userRef = doc(db, 'users', drawerId);
      const playerRef = doc(db, 'rooms', currentRoom.id, 'players', drawerId);
      
      await runTransaction(db, async (transaction) => {
        const userDoc = await transaction.get(userRef);
        const playerDoc = await transaction.get(playerRef);
        
        if (!userDoc.exists()) return;
        
        const currentTotalCoins = userDoc.data().totalCoins || 0;
        transaction.update(userRef, { totalCoins: Math.max(0, currentTotalCoins - 100) });
        
        if (playerDoc.exists()) {
          const currentPlayerCoins = playerDoc.data().coins || 0;
          transaction.update(playerRef, { coins: Math.max(0, currentPlayerCoins - 100) });
        }

        const messagesRef = collection(db, 'rooms', currentRoom.id, 'messages');
        const newMessageRef = doc(messagesRef);
        transaction.set(newMessageRef, {
          text: `${userDoc.data().displayName || 'Drawer'} lost 100 coins for drawing the wrong word!`,
          senderId: 'system',
          senderName: 'System',
          createdAt: serverTimestamp(),
          type: 'system'
        });
      });
      
      showToast("Drawer reported!", "success");
      setReportingDrawerId(null);
    } catch (error) {
      console.error("Error reporting drawer:", error);
      showToast("Failed to report drawer.", "error");
    }
  };

  if (showSplash) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center overflow-hidden">
        <motion.div
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: [0, 0.71, 0.2, 1.01] }}
          onAnimationComplete={() => {
            setTimeout(() => {
              setShowSplash(false);
              if (isAppReady) setShowInstructions(true);
            }, 4200); // ~5 seconds total including animation
          }}
          className="flex flex-col items-center"
        >
          {/* DevDuo Logo */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 1, ease: "easeOut" }}
            className="relative w-32 h-32 mb-8"
          >
            <div className="absolute inset-0 bg-indigo-500/20 blur-3xl rounded-full" />
            <div className="relative w-full h-full bg-slate-900 rounded-[2.5rem] shadow-2xl flex items-center justify-center border border-white/10 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/20 to-violet-600/20" />
              <div className="relative flex items-center justify-center">
                <motion.div
                  initial={{ scale: 0, rotate: -45 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.4, duration: 0.8, type: "spring", stiffness: 100 }}
                  className="w-16 h-16 border-4 border-white rounded-2xl flex items-center justify-center"
                >
                  <div className="w-8 h-8 bg-white rounded-lg" />
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 1, duration: 0.5 }}
                  className="absolute -right-2 -bottom-2 w-8 h-8 bg-indigo-500 rounded-full border-4 border-slate-900"
                />
              </div>
            </div>
          </motion.div>

          {/* DevDuo Text */}
          <div className="overflow-hidden flex">
            {["D", "e", "v", "D", "u", "o"].map((char, i) => (
              <motion.span
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  delay: 1.2 + i * 0.08,
                  duration: 0.6,
                  ease: "easeOut",
                }}
                className="text-5xl font-black text-white tracking-tighter"
              >
                {char}
              </motion.span>
            ))}
          </div>
          
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            transition={{ delay: 1.8, duration: 0.5 }}
            className="mt-4 text-indigo-400 font-bold tracking-[0.3em] text-[10px] uppercase"
          >
            Creative Studio
          </motion.div>
        </motion.div>
      </div>
    );
  }

  if (loading || !isAppReady) {
    return (
      <div className="min-h-screen bg-indigo-600 flex flex-col items-center justify-center text-white p-8">
        <div className="w-full max-w-md flex flex-col items-center">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="mb-8 relative"
          >
            <div className="absolute inset-0 bg-white/20 blur-2xl rounded-full" />
            <div className="relative w-32 h-32 bg-slate-900 rounded-[2.5rem] shadow-2xl flex items-center justify-center border border-white/20 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/20 to-violet-600/20" />
              <div className="relative flex items-center justify-center">
                <div className="w-16 h-16 border-4 border-white rounded-2xl flex items-center justify-center">
                  <div className="w-8 h-8 bg-white rounded-lg" />
                </div>
                <div className="absolute -right-2 -bottom-2 w-8 h-8 bg-indigo-500 rounded-full border-4 border-indigo-600" />
              </div>
            </div>
          </motion.div>

          <h1 className="text-4xl font-black mb-8 text-center italic tracking-tighter">ZOODLE</h1>
          
          <div className="w-full mb-2 flex justify-between items-end">
            <span className="text-sm font-bold uppercase tracking-widest opacity-80">Loading...</span>
            <span className="text-2xl font-black">{Math.floor(loadingProgress)}%</span>
          </div>
          
          <div className="w-full h-3 bg-indigo-800 rounded-full overflow-hidden mb-4 shadow-inner">
            <motion.div 
              className="h-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.5)]"
              initial={{ width: 0 }}
              animate={{ width: `${loadingProgress}%` }}
              transition={{ type: 'spring', bounce: 0, duration: 0.2 }}
            />
          </div>
          
          <p className="text-center text-indigo-200 font-medium animate-pulse">
            {loadingText}
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-indigo-600 flex items-center justify-center p-4 overflow-hidden relative">
        {/* Animated Background Elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0.1, x: Math.random() * 100 + "%", y: Math.random() * 100 + "%" }}
              animate={{ 
                y: [null, Math.random() * 100 + "%"],
                x: [null, Math.random() * 100 + "%"],
                scale: [1, 1.5, 1],
                opacity: [0.1, 0.2, 0.1]
              }}
              transition={{ duration: Math.random() * 20 + 10, repeat: Infinity, ease: "linear" }}
              className="absolute w-32 h-32 bg-white/10 rounded-full blur-3xl"
            />
          ))}
        </div>

        <motion.div 
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", damping: 20, stiffness: 100 }}
          className="bg-white/90 backdrop-blur-xl p-10 rounded-[2.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.2)] max-w-md w-full text-center relative z-10 border border-white/20"
        >
          <motion.h1 
            animate={{ 
              textShadow: [
                "0 0 10px rgba(79, 70, 229, 0.4)",
                "0 0 30px rgba(79, 70, 229, 0.8)",
                "0 0 10px rgba(79, 70, 229, 0.4)"
              ],
              scale: [1, 1.05, 1]
            }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            className="text-7xl font-black text-indigo-600 mb-2 italic tracking-tighter drop-shadow-2xl"
          >
            ZOODLE
          </motion.h1>
          <p className="text-slate-500 mb-10 font-medium tracking-wide">The ultimate drawing & guessing game</p>
          
          <div className="space-y-4">
            <Button
              size="xl"
              icon={Play}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg"
              onClick={() => handleGoogleSignIn(false)}
            >
              Sign in with Google
            </Button>
            
            <Button
              variant="ghost"
              size="lg"
              className="w-full text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
              onClick={handleGuestSignIn}
            >
              Play as Guest
            </Button>
            
            <p className="text-[10px] text-slate-400 font-medium">
              Google sign-in is recommended to save your progress.
            </p>
          </div>
          
          <div className="mt-10 pt-8 border-t border-slate-100/50">
            <DevDuoCredits />
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
        <AnimatePresence mode="wait">
          {showClimbAnimation && (
          <ClimbAnimation 
            playSound={playSound}
            onComplete={handleClimbAnimationComplete} 
          />
        )}

        {showInstructions && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-white rounded-[32px] shadow-2xl max-w-lg w-full overflow-hidden border border-white/20"
              >
                <div className="bg-indigo-600 p-8 text-white text-center relative">
                  <div className="absolute top-4 right-4">
                    <Button 
                      variant="ghost"
                      size="sm"
                      icon={X}
                      className="p-2 hover:bg-white/10 rounded-full transition-colors"
                      onClick={() => setShowInstructions(false)}
                      playSound={playSound}
                    />
                  </div>
                  <div className="w-20 h-20 bg-white/20 rounded-3xl flex items-center justify-center mx-auto mb-4 backdrop-blur-md border border-white/30">
                    <BookOpen size={40} />
                  </div>
                  <h2 className="text-3xl font-black italic tracking-tight">WELCOME TO ZOODLE</h2>
                  <p className="text-indigo-100 font-medium opacity-80">Quick Start Guide</p>
                </div>

                <div className="p-8 space-y-6">
                  <div className="space-y-4">
                    <div className="flex gap-4">
                      <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shrink-0">
                        <Palette size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800">Draw & Guess</h4>
                        <p className="text-sm text-slate-500">Take turns drawing secret words while others guess in real-time chat.</p>
                      </div>
                    </div>

                    <div className="flex gap-4">
                      <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600 shrink-0">
                        <Settings size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800">Settings Area</h4>
                        <p className="text-sm text-slate-500">Configure audio, watch the tutorial video, and learn about the Dev Duo team.</p>
                      </div>
                    </div>

                    <div className="flex gap-4">
                      <div className="w-10 h-10 bg-rose-50 rounded-xl flex items-center justify-center text-rose-600 shrink-0">
                        <Heart size={20} fill="currentColor" />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800">About Us</h4>
                        <p className="text-sm text-slate-500">Check out our team profile link in settings to see more of our work!</p>
                      </div>
                    </div>
                  </div>

                  <Button 
                    size="lg"
                    className="w-full"
                    playSound={playSound}
                    onClick={() => {
                      setShowInstructions(false);
                    }}
                  >
                    GOT IT, LET'S PLAY!
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          )}

          {/* ... existing views ... */}
        {view === 'profile' && (
          <motion.div 
            key="profile"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="max-w-2xl mx-auto pt-8 md:pt-20 px-4 pb-10"
          >
            <div className="bg-white p-4 md:p-8 rounded-3xl shadow-xl border border-slate-100">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6 md:mb-8">
                <h2 className="text-2xl md:text-3xl font-black text-slate-900 italic uppercase">User Profile</h2>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                  {!isEditingProfile ? (
                    <Button 
                      variant="ghost"
                      size="sm"
                      icon={Edit2}
                      className="flex items-center gap-2 px-3 py-2 md:px-4 md:py-2 bg-indigo-50 text-indigo-600 rounded-xl font-bold hover:bg-indigo-100 transition-colors text-sm md:text-base"
                      onClick={() => {
                        setEditName(playerName);
                        setEditAvatar(avatarUrl || '');
                        setIsEditingProfile(true);
                        playSound(SOUNDS.CLICK);
                      }}
                    >
                      Edit Profile
                    </Button>
                  ) : (
                    <Button 
                      variant="ghost"
                      size="sm"
                      className="px-3 py-2 md:px-4 md:py-2 text-slate-500 font-bold hover:bg-slate-100 rounded-xl transition-colors text-sm md:text-base"
                      onClick={() => setIsEditingProfile(false)}
                      playSound={playSound}
                    >
                      Cancel
                    </Button>
                  )}
                  <Button 
                    variant="ghost"
                    size="sm"
                    icon={X}
                    className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                    onClick={() => {
                      setIsEditingProfile(false);
                      setView(previousView);
                    }}
                    playSound={playSound}
                  />
                </div>
              </div>

              <div className="flex flex-col md:flex-row gap-6 md:gap-8 mb-6 md:mb-8">
                <div className="flex flex-col items-center gap-4">
                  <div className="relative group">
                    {(isEditingProfile ? editAvatar : avatarUrl) ? (
                      <img 
                        src={isEditingProfile ? editAvatar : avatarUrl} 
                        alt="Avatar" 
                        className="w-24 h-24 md:w-32 md:h-32 rounded-full border-4 border-indigo-100 object-cover shadow-lg"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-24 h-24 md:w-32 md:h-32 bg-indigo-50 rounded-full flex items-center justify-center text-indigo-300 border-4 border-indigo-100 shadow-lg">
                        <UserIcon size={isMobile ? 48 : 64} />
                      </div>
                    )}
                  </div>
                  {!isEditingProfile && (
                    <div className="text-center">
                      <h3 className="text-xl md:text-2xl font-black text-slate-800">{playerName}</h3>
                      <p className="text-slate-400 text-xs md:text-sm font-medium truncate max-w-[200px]">{user?.email}</p>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-6">
                  {isEditingProfile ? (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-[10px] md:text-xs font-bold text-slate-400 uppercase mb-1 ml-1">Display Name</label>
                        <input 
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-3 md:p-4 font-bold focus:border-indigo-500 outline-none transition-all text-sm md:text-base"
                          placeholder="Your Name"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] md:text-xs font-bold text-slate-400 uppercase mb-1 ml-1">Avatar URL</label>
                        <input 
                          type="text"
                          value={editAvatar}
                          onChange={(e) => setEditAvatar(e.target.value)}
                          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-3 md:p-4 font-bold focus:border-indigo-500 outline-none transition-all text-sm md:text-base"
                          placeholder="https://example.com/avatar.png"
                        />
                        <p className="text-[9px] md:text-[10px] text-slate-400 mt-1 ml-1">Use a direct link to an image or choose from presets below</p>
                      </div>
                      
                      <div className="pt-2">
                        <div className="flex items-center justify-between mb-2 ml-1">
                          <label className="block text-[10px] md:text-xs font-bold text-slate-400 uppercase">Presets</label>
                          <Button 
                            variant="ghost"
                            size="sm"
                            icon={Zap}
                            className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 h-auto py-1"
                            onClick={() => {
                              const styles = ['avataaars', 'bottts', 'pixel-art', 'adventurer', 'big-ears', 'big-smile', 'fun-emoji'];
                              const randomStyle = styles[Math.floor(Math.random() * styles.length)];
                              const randomSeed = Math.random().toString(36).substring(7);
                              setEditAvatar(`https://api.dicebear.com/7.x/${randomStyle}/svg?seed=${randomSeed}`);
                              playSound(SOUNDS.CLICK);
                            }}
                          >
                            Randomize
                          </Button>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 max-h-40 overflow-y-auto p-1 scrollbar-hide">
                          {AVATARS.map((url, i) => (
                            <Button
                              key={i}
                              variant="ghost"
                              size="sm"
                              className={cn(
                                "aspect-square rounded-lg border-2 transition-all overflow-hidden bg-slate-50 p-0",
                                editAvatar === url ? "border-indigo-600 scale-105 shadow-md" : "border-slate-100 opacity-60 hover:opacity-100"
                              )}
                              onClick={() => setEditAvatar(url)}
                              playSound={playSound}
                            >
                              <img src={url} alt={`Avatar ${i}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            </Button>
                          ))}
                        </div>
                      </div>

                      <Button 
                        size="lg"
                        icon={Save}
                        className="w-full shadow-lg"
                        onClick={handleUpdateProfile}
                        playSound={playSound}
                      >
                        Save Changes
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 gap-2 md:gap-4">
                        <div className="bg-indigo-50 p-2 md:p-4 rounded-2xl text-center border border-indigo-100">
                          <Trophy className="w-5 h-5 md:w-6 md:h-6 text-indigo-600 mx-auto mb-1" />
                          <div className="text-lg md:text-xl font-black text-indigo-700">{userStats.wins}</div>
                          <div className="text-[8px] md:text-[10px] font-bold text-indigo-400 uppercase tracking-widest">Wins</div>
                        </div>
                        <div className="bg-amber-50 p-2 md:p-4 rounded-2xl text-center border border-amber-100">
                          <Zap className="w-5 h-5 md:w-6 md:h-6 text-amber-600 mx-auto mb-1" />
                          <div className="text-lg md:text-xl font-black text-amber-700">{userStats.totalPoints}</div>
                          <div className="text-[8px] md:text-[10px] font-bold text-amber-400 uppercase tracking-widest">Points</div>
                        </div>
                        <div className="bg-emerald-50 p-2 md:p-4 rounded-2xl text-center border border-emerald-100">
                          <Play className="w-5 h-5 md:w-6 md:h-6 text-emerald-600 mx-auto mb-1" />
                          <div className="text-lg md:text-xl font-black text-emerald-700">{userStats.gamesPlayed}</div>
                          <div className="text-[8px] md:text-[10px] font-bold text-emerald-400 uppercase tracking-widest">Games</div>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600">
                              <Star size={20} />
                            </div>
                            <div>
                              <div className="text-xs font-bold text-slate-400 uppercase">Current Level</div>
                              <div className="font-black text-slate-700">Level {Math.floor(userStats.totalPoints / 1000) + 1}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs font-bold text-slate-400 uppercase">Next Level</div>
                            <div className="font-black text-indigo-600">{1000 - (userStats.totalPoints % 1000)} XP</div>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="pt-6 border-t border-slate-100">
                <Button 
                  variant="ghost"
                  size="lg"
                  icon={LogOut}
                  className="w-full bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                  onClick={() => auth.signOut()}
                  playSound={playSound}
                >
                  Sign Out
                </Button>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'daily-rewards' && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-4xl bg-white rounded-[2.5rem] shadow-2xl p-6 md:p-10 border border-slate-100"
          >
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center text-amber-600">
                  <Gift size={28} />
                </div>
                <div>
                  <h2 className="text-2xl md:text-3xl font-black text-slate-900 italic uppercase tracking-tight">Daily Rewards</h2>
                  <p className="text-sm text-slate-500 font-bold">15-Day Beginner Challenge</p>
                </div>
              </div>
              <Button 
                variant="ghost"
                size="sm"
                icon={X}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                onClick={() => setView(previousView)}
                playSound={playSound}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 mb-8">
              {DAILY_REWARDS.map((reward, index) => {
                const isClaimed = dailyRewards?.claimedDays.includes(index);
                const hoursSinceLastClaim = (Date.now() - (dailyRewards?.lastClaimedAt || 0)) / (1000 * 60 * 60);
                const isAvailable = !isClaimed && dailyRewards?.claimedDays.length === index && (hoursSinceLastClaim >= 24 || dailyRewards?.lastClaimedAt === 0);
                const isNext = !isClaimed && dailyRewards?.claimedDays.length === index;
                
                return (
                  <motion.div
                    key={index}
                    whileHover={isAvailable ? { scale: 1.05, y: -5 } : {}}
                    className={cn(
                      "relative p-4 rounded-3xl border-2 transition-all flex flex-col items-center justify-center gap-2 text-center",
                      isClaimed ? "bg-slate-50 border-slate-200 opacity-60" : 
                      isAvailable ? "bg-amber-50 border-amber-400 shadow-lg shadow-amber-200/50 cursor-pointer" :
                      isNext ? "bg-white border-indigo-200 border-dashed" : "bg-white border-slate-100 opacity-40"
                    )}
                    onClick={() => isAvailable && claimDailyReward(index)}
                  >
                    <div className="absolute top-2 left-3 text-[10px] font-black text-slate-400">DAY {reward.day}</div>
                    
                    <div className={cn(
                      "w-12 h-12 rounded-2xl flex items-center justify-center mb-1",
                      isClaimed ? "bg-slate-200 text-slate-400" : 
                      isAvailable ? "bg-amber-100 text-amber-600 animate-bounce" : "bg-slate-100 text-slate-400"
                    )}>
                      {reward.type === 'coins' && <Coins size={24} />}
                      {reward.type === 'powerup' && <Zap size={24} />}
                      {reward.type === 'skin' && <Palette size={24} />}
                    </div>

                    <div className="font-black text-xs uppercase tracking-tight leading-tight">
                      {reward.type === 'coins' ? `${reward.amount} Coins` : 
                       reward.type === 'powerup' ? `${reward.amount}x ${reward.id}` :
                       reward.label}
                    </div>

                    {isClaimed && (
                      <div className="absolute inset-0 flex items-center justify-center bg-white/40 rounded-3xl backdrop-blur-[1px]">
                        <CheckCircle className="text-emerald-500" size={32} />
                      </div>
                    )}

                    {isAvailable && (
                      <div className="mt-2 text-[10px] font-black text-amber-600 animate-pulse">CLAIM NOW!</div>
                    )}
                  </motion.div>
                );
              })}
            </div>

            <div className="p-6 bg-indigo-50 rounded-3xl border border-indigo-100 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-indigo-600 shadow-sm">
                  <Trophy size={24} />
                </div>
                <div>
                  <h4 className="font-black text-indigo-900 uppercase tracking-tight">Your Progress</h4>
                  <p className="text-xs text-indigo-600 font-bold">{dailyRewards?.claimedDays.length} / 15 Days Completed</p>
                </div>
              </div>
              <div className="flex-1 max-w-md w-full h-3 bg-indigo-200 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${(dailyRewards?.claimedDays.length || 0) / 15 * 100}%` }}
                  className="h-full bg-indigo-600"
                />
              </div>
            </div>
          </motion.div>
        )}

        {view === 'shop' && (
          <motion.div 
            key="shop"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="max-w-2xl mx-auto pt-8 md:pt-20 px-4 pb-10"
          >
            <div className="bg-white p-4 md:p-8 rounded-3xl shadow-xl border border-slate-100">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl md:text-3xl font-black text-slate-900 italic">ZOODLE SHOP</h2>
                <Button 
                  variant="ghost"
                  size="sm"
                  icon={X}
                  className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                  onClick={() => setView(previousView)}
                  playSound={playSound}
                />
              </div>

              <div className="flex gap-2 mb-8 overflow-x-auto pb-2 scrollbar-hide">
                <Button 
                  variant={shopTab === 'powerups' ? 'primary' : 'ghost'}
                  size="sm"
                  className={cn(
                    "px-4 py-2 rounded-full font-bold text-sm transition-all whitespace-nowrap h-auto",
                    shopTab === 'powerups' ? "" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  )}
                  onClick={() => setShopTab('powerups')}
                  playSound={playSound}
                >
                  Power-ups
                </Button>
                <Button 
                  variant={shopTab === 'skins' ? 'primary' : 'ghost'}
                  size="sm"
                  className={cn(
                    "px-4 py-2 rounded-full font-bold text-sm transition-all whitespace-nowrap h-auto",
                    shopTab === 'skins' ? "" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  )}
                  onClick={() => setShopTab('skins')}
                  playSound={playSound}
                >
                  Brush Skins
                </Button>
                <Button 
                  variant={shopTab === 'themes' ? 'primary' : 'ghost'}
                  size="sm"
                  className={cn(
                    "px-4 py-2 rounded-full font-bold text-sm transition-all whitespace-nowrap h-auto",
                    shopTab === 'themes' ? "" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  )}
                  onClick={() => setShopTab('themes')}
                  playSound={playSound}
                >
                  Themes
                </Button>
                <Button 
                  variant={shopTab === 'legendary' ? 'primary' : 'ghost'}
                  size="sm"
                  className={cn(
                    "px-4 py-2 rounded-full font-bold text-sm transition-all whitespace-nowrap h-auto",
                    shopTab === 'legendary' ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  )}
                  onClick={() => setShopTab('legendary')}
                  playSound={playSound}
                >
                  Legendary
                </Button>
              </div>

              {shopTab === 'powerups' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-6 rounded-2xl border-2 border-indigo-50 bg-indigo-50/30 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600">
                          <Clock size={24} />
                        </div>
                        <div className="bg-indigo-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                          Owned: {userInventory.freeze}
                        </div>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Time Freeze</h3>
                      <p className="text-sm text-slate-500 mb-4">Add 15 seconds to the current round timer.</p>
                    </div>
                    <Button 
                      size="lg"
                      icon={Coins}
                      className="w-full"
                      onClick={() => buyPowerup('freeze')}
                      playSound={playSound}
                    >
                      500
                    </Button>
                  </div>

                  <div className="p-6 rounded-2xl border-2 border-amber-50 bg-amber-50/30 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600">
                          <Zap size={24} />
                        </div>
                        <div className="bg-amber-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                          Owned: {userInventory.hint}
                        </div>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Word Hint</h3>
                      <p className="text-sm text-slate-500 mb-4">Reveal a random letter of the current word.</p>
                    </div>
                    <Button 
                      size="lg"
                      icon={Coins}
                      className="w-full bg-amber-500 hover:bg-amber-600"
                      onClick={() => buyPowerup('hint')}
                      playSound={playSound}
                    >
                      200
                    </Button>
                  </div>

                  <div className="p-6 rounded-2xl border-2 border-emerald-50 bg-emerald-50/30 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center text-emerald-600">
                          <Palette size={24} />
                        </div>
                        <div className="bg-emerald-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                          Owned: {userInventory.reveal}
                        </div>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Category Reveal</h3>
                      <p className="text-sm text-slate-500 mb-4">Reveal the category of the current word.</p>
                    </div>
                    <Button 
                      size="lg"
                      icon={Coins}
                      className="w-full bg-emerald-600 hover:bg-emerald-700"
                      onClick={() => buyPowerup('reveal')}
                      playSound={playSound}
                    >
                      300
                    </Button>
                  </div>

                  <div className="p-6 rounded-2xl border-2 border-rose-50 bg-rose-50/30 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-rose-100 rounded-xl flex items-center justify-center text-rose-600">
                          <Play size={24} />
                        </div>
                        <div className="bg-rose-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                          Owned: {userInventory.skip}
                        </div>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Skip Word</h3>
                      <p className="text-sm text-slate-500 mb-4">Get a new word if you're the drawer.</p>
                    </div>
                    <Button 
                      size="lg"
                      icon={Coins}
                      className="w-full bg-rose-600 hover:bg-rose-700"
                      onClick={() => buyPowerup('skip')}
                      disabled={currentRoom && currentRoom.status === 'playing' && user.uid !== currentRoom.currentDrawerId}
                      playSound={playSound}
                    >
                      250
                    </Button>
                  </div>

                  <div className="p-6 rounded-2xl border-2 border-purple-50 bg-purple-50/30 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center text-purple-600">
                          <Zap size={24} />
                        </div>
                        <div className="bg-purple-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                          Owned: {userInventory.magnet}
                        </div>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Magnet</h3>
                      <p className="text-sm text-slate-500 mb-4">Reveal the first and last letters of the word.</p>
                    </div>
                    <Button 
                      size="lg"
                      icon={Coins}
                      className="w-full bg-purple-600 hover:bg-purple-700"
                      onClick={() => buyPowerup('magnet')}
                      playSound={playSound}
                    >
                      400
                    </Button>
                  </div>

                  <div className="p-6 rounded-2xl border-2 border-orange-50 bg-orange-50/30 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center text-orange-600">
                          <Zap size={24} />
                        </div>
                        <div className="bg-orange-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                          Owned: {userInventory.booster}
                        </div>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Booster</h3>
                      <p className="text-sm text-slate-500 mb-4">High stakes gamble: +100 coins if correct, -100 if wrong (Guesser only).</p>
                    </div>
                    <Button 
                      size="lg"
                      icon={Coins}
                      className="w-full bg-orange-600 hover:bg-orange-700"
                      onClick={() => buyPowerup('booster')}
                      playSound={playSound}
                    >
                      600
                    </Button>
                  </div>

                  <div className="p-6 rounded-2xl border-2 border-blue-50 bg-blue-50/30 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center text-blue-600">
                          <Shield size={24} />
                        </div>
                        <div className="bg-blue-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                          Owned: {userInventory.streak_saver}
                        </div>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Streak Saver</h3>
                      <p className="text-sm text-slate-500 mb-4">Protect your guessing combo from resetting on an incorrect guess.</p>
                    </div>
                    <Button 
                      size="lg"
                      icon={Coins}
                      className="w-full bg-blue-600 hover:bg-blue-700"
                      onClick={() => buyPowerup('streak_saver')}
                      playSound={playSound}
                    >
                      450
                    </Button>
                  </div>
                </div>
              )}

              {shopTab === 'skins' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {BRUSH_SKINS.map((skin) => (
                      <div 
                        key={skin.id} 
                        onMouseEnter={() => setHoveredSkin(skin.id)}
                        onMouseLeave={() => setHoveredSkin(null)}
                        className="p-6 rounded-2xl border-2 border-slate-50 bg-slate-50/30 flex flex-col justify-between relative group"
                      >
                        <div>
                          <div className="flex justify-between items-start mb-4">
                            <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600 text-2xl">
                              {skin.icon}
                            </div>
                            {userInventory.brushSkins.includes(skin.id) && (
                              <div className="bg-emerald-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                                Unlocked
                              </div>
                            )}
                          </div>
                          <h3 className="text-xl font-bold text-slate-900 mb-2">{skin.name}</h3>
                          <p className="text-sm text-slate-500 mb-4">{skin.description}</p>
                        </div>
                        <Button 
                          size="lg"
                          className={cn(
                            "w-full",
                            userInventory.brushSkins.includes(skin.id) ? "bg-slate-200 text-slate-500" : ""
                          )}
                          onClick={() => buyBrushSkin(skin.id)}
                          disabled={userInventory.brushSkins.includes(skin.id)}
                          playSound={playSound}
                          icon={userInventory.brushSkins.includes(skin.id) ? undefined : Coins}
                        >
                          {userInventory.brushSkins.includes(skin.id) ? "Owned" : skin.cost}
                        </Button>

                        {/* Brush Preview Tooltip */}
                        <AnimatePresence>
                          {hoveredSkin === skin.id && (
                            <motion.div 
                              initial={{ opacity: 0, y: 10, scale: 0.9 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 10, scale: 0.9 }}
                              className="absolute -top-32 left-1/2 -translate-x-1/2 w-48 h-28 bg-white rounded-2xl shadow-2xl border-2 border-indigo-100 z-50 p-2 overflow-hidden pointer-events-none"
                            >
                              <div className="w-full h-full bg-slate-50 rounded-xl relative">
                                <Canvas 
                                  lines={[
                                    { tool: 'pen', points: [20, 40, 160, 40], color: '#6366f1', strokeWidth: 10, brushSkin: skin.id as any },
                                    { tool: 'pen', points: [40, 20, 40, 60], color: '#6366f1', strokeWidth: 10, brushSkin: skin.id as any }
                                  ]} 
                                  isReadOnly={true}
                                />
                                <div className="absolute bottom-1 right-2 text-[8px] font-bold text-slate-400 uppercase">{t('preview')}</div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    ))}
                  </div>
              )}

              {shopTab === 'themes' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {UNLOCKABLE_THEMES.map((theme) => (
                    <div key={theme.id} className="p-6 rounded-2xl border-2 border-slate-50 bg-slate-50/30 flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-start mb-4">
                          <div className="w-12 h-12 bg-violet-100 rounded-xl flex items-center justify-center text-violet-600">
                            <Star size={24} />
                          </div>
                          {userInventory.unlockedThemes.includes(theme.id) && (
                            <div className="bg-emerald-600 text-white text-[10px] font-black px-2 py-1 rounded-full uppercase">
                              {t('unlocked')}
                            </div>
                          )}
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mb-2">{theme.name}</h3>
                        <p className="text-sm text-slate-500 mb-4">{theme.description}</p>
                      </div>
                      <Button 
                        size="lg"
                        className={cn(
                          "w-full",
                          userInventory.unlockedThemes.includes(theme.id) ? "bg-slate-200 text-slate-500" : "bg-violet-600 hover:bg-violet-700"
                        )}
                        onClick={() => buyTheme(theme.id)}
                        disabled={userInventory.unlockedThemes.includes(theme.id)}
                        playSound={playSound}
                        icon={userInventory.unlockedThemes.includes(theme.id) ? undefined : Coins}
                      >
                        {userInventory.unlockedThemes.includes(theme.id) ? t('owned') : theme.cost}
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {shopTab === 'legendary' && (
                <div className="flex flex-col gap-4">
                  <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl mb-2">
                    <p className="text-xs font-bold text-amber-700 flex items-center gap-2">
                      <Star size={14} />
                      {t('legendaryBundles')}
                    </p>
                    <p className="text-[10px] text-amber-600">{t('legendaryBundlesDesc')}</p>
                  </div>
                  
                  {LEGENDARY_BUNDLES.map((bundle) => (
                    <div key={bundle.id} className="p-6 rounded-3xl border-2 border-amber-100 bg-white hover:border-amber-400 transition-all group">
                      <div className="flex items-center gap-4 mb-4">
                        <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center text-3xl shadow-inner">
                          {bundle.icon}
                        </div>
                        <div className="flex-1">
                          <h3 className="font-black text-slate-900 uppercase tracking-tight">{bundle.name}</h3>
                          <p className="text-xs text-slate-500 font-medium">{bundle.description}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center justify-between pt-4 border-t border-slate-50">
                        <div className="text-2xl font-black text-slate-900">
                          ${(bundle.price / 100).toFixed(2)}
                        </div>
                        <Button
                          size="lg"
                          className="bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 shadow-lg shadow-amber-200/50"
                          onClick={() => buyLegendaryBundle(bundle.id)}
                          playSound={playSound}
                        >
                          {t('buyNow')}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!currentRoom && (
                <p className="mt-6 text-center text-sm text-slate-400 italic">
                  {t('shopFooter')}
                </p>
              )}
            </div>
          </motion.div>
        )}

        {view === 'settings' && (
          <motion.div 
            key="settings"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="max-w-2xl mx-auto pt-8 md:pt-20 px-4 pb-10"
          >
            <div className="bg-white p-4 md:p-8 rounded-3xl shadow-xl border border-slate-100">
              <div className="flex items-center justify-between mb-6 md:mb-8">
                <h2 className="text-2xl md:text-3xl font-black text-slate-900 italic uppercase">{t('settings')}</h2>
                <Button 
                  variant="ghost"
                  size="sm"
                  icon={X}
                  className="w-10 h-10 rounded-full"
                  onClick={() => {
                    setShowInfo(false);
                    setView(previousView);
                  }}
                  playSound={playSound}
                />
              </div>

              <div className="space-y-4 md:space-y-6">
                <div className="p-4 md:p-6 rounded-2xl border border-slate-100 bg-slate-50/50 space-y-4 md:space-y-6">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">{t('audioSettings')}</h3>
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600">
                        <Music size={20} />
                      </div>
                      <div>
                        <div className="font-bold text-slate-700">{t('bgm')}</div>
                        <div className="text-xs text-slate-400">{t('bgmDesc')}</div>
                      </div>
                    </div>
                    <Button 
                      variant="ghost"
                      size="sm"
                      className={cn(
                        "w-12 h-6 rounded-full transition-all relative p-0 h-auto",
                        isBgmEnabled ? "bg-indigo-600" : "bg-slate-300"
                      )}
                      onClick={toggleBgm}
                      playSound={playSound}
                    >
                      <div className={cn(
                        "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                        isBgmEnabled ? "right-1" : "left-1"
                      )} />
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold text-slate-400 uppercase">
                      <span>{t('musicVolume')}</span>
                      <span>{Math.round(bgmVolume * 100)}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="1" step="0.05" 
                      value={bgmVolume} 
                      onChange={(e) => setBgmVolume(parseFloat(e.target.value))}
                      className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold text-slate-400 uppercase">
                      <span>{t('sfxVolume')}</span>
                      <span>{Math.round(sfxVolume * 100)}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="1" step="0.05" 
                      value={sfxVolume} 
                      onChange={(e) => setSfxVolume(parseFloat(e.target.value))}
                      className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                  </div>
                </div>

                <div className="p-6 rounded-2xl border border-slate-100 bg-slate-50/50">
                  <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">{t('application')}</h3>
                  <Button 
                    variant="ghost"
                    size="sm"
                    className="w-full flex items-center justify-between group h-auto p-0"
                    onClick={() => {
                      setShowInfo(!showInfo);
                      playSound(SOUNDS.CLICK);
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600">
                        <Info size={20} />
                      </div>
                      <div className="text-left">
                        <div className="font-bold text-slate-700 group-hover:text-indigo-600 transition-colors">{t('appInfo')}</div>
                        <div className="text-xs text-slate-400">{t('appInfoDesc')}</div>
                      </div>
                    </div>
                    <div className={cn("transition-transform duration-300", showInfo ? "rotate-180" : "")}>
                      <Plus size={20} className="text-slate-300" />
                    </div>
                  </Button>

                  <Button 
                    variant="ghost"
                    size="sm"
                    className="w-full flex items-center justify-between group mt-4 pt-4 border-t border-slate-200 h-auto p-0 rounded-none"
                    onClick={() => {
                      setPreviousView('settings');
                      setView('tutorial');
                      playSound(SOUNDS.CLICK);
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600">
                        <Play size={20} fill="currentColor" />
                      </div>
                      <div className="text-left">
                        <div className="font-bold text-slate-700 group-hover:text-indigo-600 transition-colors">{t('videoTutorial')}</div>
                        <div className="text-xs text-slate-400">{t('videoTutorialDesc')}</div>
                      </div>
                    </div>
                    <ExternalLink size={20} className="text-slate-300 group-hover:text-indigo-400 transition-colors" />
                  </Button>

                  <a 
                    href="https://profileddteam.carrd.co" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-between group mt-4 pt-4 border-t border-slate-200"
                    onClick={() => playSound(SOUNDS.CLICK)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-rose-100 rounded-xl flex items-center justify-center text-rose-600">
                        <Heart size={20} fill="currentColor" />
                      </div>
                      <div className="text-left">
                        <div className="font-bold text-slate-700 group-hover:text-rose-600 transition-colors">{t('aboutUs')}</div>
                        <div className="text-xs text-slate-400">{t('aboutUsDesc')}</div>
                      </div>
                    </div>
                    <ExternalLink size={20} className="text-slate-300 group-hover:text-rose-400 transition-colors" />
                  </a>

                  <AnimatePresence>
                    {showInfo && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-6 mt-6 border-t border-slate-200 space-y-4">
                          <div>
                            <h4 className="text-xs font-black text-slate-900 uppercase mb-2">{t('aboutZoodle')}</h4>
                            <p className="text-sm text-slate-500 leading-relaxed">
                              {t('aboutZoodleDesc')}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <h4 className="text-xs font-black text-slate-900 uppercase mb-1">{t('version')}</h4>
                              <p className="text-sm text-slate-500">2.1.0-stable</p>
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-900 uppercase mb-1">{t('engine')}</h4>
                              <p className="text-sm text-slate-500">React + Firebase</p>
                            </div>
                          </div>
                          <div>
                            <h4 className="text-xs font-black text-slate-900 uppercase mb-2">{t('howToPlay')}</h4>
                            <ul className="text-sm text-slate-500 space-y-1 list-disc pl-4">
                              <li>{t('howToPlayStep1')}</li>
                              <li>{t('howToPlayStep2')}</li>
                              <li>{t('howToPlayStep3')}</li>
                              <li>{t('howToPlayStep4')}</li>
                            </ul>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <div className="mt-8 pt-8 border-t border-slate-100 text-center">
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.2em]">
                  {t('madeWithLove')}
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'tutorial' && (
          <motion.div 
            key="tutorial"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="max-w-4xl mx-auto pt-8 md:pt-20 px-4 pb-10"
          >
            <div className="bg-white p-4 md:p-8 rounded-3xl shadow-xl border border-slate-100">
              <div className="flex items-center justify-between mb-6 md:mb-8">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600">
                    <Play size={24} fill="currentColor" />
                  </div>
                  <h2 className="text-2xl md:text-3xl font-black text-slate-900 italic uppercase tracking-tight">{t('tutorial')}</h2>
                </div>
                <Button 
                  variant="ghost"
                  size="sm"
                  icon={X}
                  className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                  onClick={() => {
                    setView(previousView);
                    playSound(SOUNDS.CLICK);
                  }}
                  playSound={playSound}
                />
              </div>

              <div className="aspect-video w-full rounded-2xl overflow-hidden shadow-lg border border-slate-200 bg-slate-900">
                <iframe 
                  width="100%" 
                  height="100%" 
                  src="https://www.youtube.com/embed/RO2Kimp7Qgw" 
                  title="Zoodle Tutorial" 
                  frameBorder="0" 
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                  allowFullScreen
                ></iframe>
              </div>

              <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="font-bold text-indigo-600 mb-1 text-[10px] uppercase tracking-widest">{t('step1')}</div>
                  <div className="text-sm text-slate-600">{t('step1Desc')}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="font-bold text-indigo-600 mb-1 text-[10px] uppercase tracking-widest">{t('step2')}</div>
                  <div className="text-sm text-slate-600">{t('step2Desc')}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="font-bold text-indigo-600 mb-1 text-[10px] uppercase tracking-widest">{t('step3')}</div>
                  <div className="text-sm text-slate-600">{t('step3Desc')}</div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
        {view === 'leaderboard' && (
          <ClimbLeaderboard 
            playSound={playSound} 
            onBack={() => setView(previousView)} 
          />
        )}
        {view === 'landing' && (
          <motion.div 
            key="landing"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="max-w-4xl mx-auto pt-8 md:pt-20 px-4 pb-10"
          >
            <div className="text-center mb-8 md:mb-12">
              <h1 className="text-4xl md:text-6xl font-black text-slate-900 mb-4 italic tracking-tighter">ZOODLE</h1>
              <div className="flex flex-wrap items-center justify-center gap-4 md:gap-6">
                <div className="flex items-center gap-4 text-slate-500 font-medium">
                  <Button 
                    variant="ghost"
                    size="sm"
                    className="flex items-center gap-2 hover:text-indigo-600 transition-colors h-auto p-0"
                    onClick={() => {
                      setPreviousView('landing');
                      setView('profile');
                      playSound(SOUNDS.CLICK);
                    }}
                  >
                    {avatarUrl ? (
                      <img src={avatarUrl} className="w-8 h-8 rounded-full border border-slate-200" referrerPolicy="no-referrer" />
                    ) : (
                      <UserIcon size={20} />
                    )}
                    <span className="font-bold">{playerName}</span>
                  </Button>
                </div>
                <div className="h-8 w-px bg-slate-200" />
                <div className="flex items-center gap-2">
                  <Button 
                    variant="ghost"
                    size="sm"
                    icon={Music}
                    className={cn(
                      "p-2 rounded-full border transition-all h-auto",
                      isBgmEnabled ? "bg-indigo-50 border-indigo-200 text-indigo-600" : "bg-white border-slate-200 text-slate-400"
                    )}
                    onClick={toggleBgm}
                    title={isBgmEnabled ? t('disableBgm') : t('enableBgm')}
                    playSound={playSound}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Settings}
                    onClick={() => {
                      setPreviousView('landing');
                      setView('settings');
                      playSound(SOUNDS.CLICK);
                    }}
                    title={t('settings')}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={ShoppingBag}
                    onClick={() => {
                      setPreviousView('landing');
                      setView('shop');
                      playSound(SOUNDS.CLICK);
                    }}
                  >
                    {t('shop')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Gift}
                    className={cn(
                      "relative",
                      ((Date.now() - (dailyRewards?.lastClaimedAt || 0)) / (1000 * 60 * 60) >= 24 || dailyRewards?.lastClaimedAt === 0) && dailyRewards?.isBeginnerTrackActive && "text-amber-600"
                    )}
                    onClick={() => {
                      setPreviousView('landing');
                      setView('daily-rewards');
                      playSound(SOUNDS.CLICK);
                    }}
                  >
                    {t('rewards')}
                    {((Date.now() - (dailyRewards?.lastClaimedAt || 0)) / (1000 * 60 * 60) >= 24 || dailyRewards?.lastClaimedAt === 0) && dailyRewards?.isBeginnerTrackActive && (
                      <span className="absolute -top-1 -right-1 w-3 h-3 bg-rose-500 rounded-full border-2 border-white animate-pulse" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trophy}
                    onClick={() => {
                      setPreviousView('landing');
                      setView('leaderboard');
                      playSound(SOUNDS.CLICK);
                    }}
                  >
                    {t('leaderboard')}
                  </Button>
                  <Button
                    size="sm"
                    icon={Play}
                    onClick={() => {
                      setPreviousView('landing');
                      setView('tutorial');
                      playSound(SOUNDS.CLICK);
                    }}
                  >
                    {t('tutorial')}
                  </Button>
                  <div className="bg-yellow-50 px-4 py-2 rounded-full border border-yellow-100 flex items-center gap-2 shadow-sm">
                    <Coins size={20} className="text-yellow-500" />
                    <span className="font-black text-yellow-700 text-lg">{userCoins}</span>
                  </div>
                  <div className="bg-orange-50 px-4 py-2 rounded-full border border-orange-100 flex items-center gap-2 shadow-sm" title="Daily Streak">
                    <Zap size={20} className="text-orange-500 fill-orange-500" />
                    <span className="font-black text-orange-700 text-lg">{userStreak.current}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white p-4 md:p-8 rounded-3xl shadow-xl border border-slate-200">
              <div className="mb-6 md:mb-8">
                <label className="block text-sm font-bold text-slate-700 mb-2 uppercase tracking-wider">{t('yourNickname')}</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input 
                    type="text" 
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder={t('enterCoolName')}
                    className="flex-1 bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-3 md:py-4 text-lg font-bold focus:border-indigo-500 focus:outline-none transition-colors"
                  />
                  <Button
                    onClick={() => updatePlayerName(playerName)}
                    playSound={playSound}
                  >
                    {t('save')}
                  </Button>
                </div>
              </div>

              <div className="mb-6 md:mb-8">
                <label className="block text-sm font-bold text-slate-700 mb-2 uppercase tracking-wider">{t('standardModes')}</label>
                <div className="grid grid-cols-3 gap-2 mb-4">
                  {(['classic', 'theme', 'speed'] as const).map((mode) => (
                    <Button
                      key={mode}
                      variant={selectedMode === mode ? 'primary' : 'ghost'}
                      size="sm"
                      className={cn(
                        "p-2 md:p-3 rounded-xl border-2 font-bold text-xs md:text-sm transition-all capitalize h-auto",
                        selectedMode === mode 
                          ? "border-indigo-600 bg-indigo-50 text-indigo-600 shadow-sm" 
                          : "border-slate-100 bg-slate-50 text-slate-400 hover:border-slate-200"
                      )}
                      onClick={() => setSelectedMode(mode)}
                      playSound={playSound}
                    >
                      {t(mode)}
                    </Button>
                  ))}
                </div>

                <label className="block text-sm font-bold text-slate-700 mb-2 uppercase tracking-wider">{t('specialEvents')}</label>
                <div className="grid grid-cols-1 gap-2">
                  <Button
                    variant={selectedMode === 'climb' ? 'primary' : 'ghost'}
                    size="sm"
                    icon={TrendingUp}
                    className={cn(
                      "p-3 rounded-xl border-2 font-bold text-sm transition-all capitalize flex items-center justify-center gap-2 w-full h-auto",
                      selectedMode === 'climb' 
                        ? "border-amber-500 bg-amber-50 text-amber-600 shadow-sm" 
                        : "border-slate-100 bg-slate-50 text-slate-400 hover:border-slate-200"
                    )}
                    onClick={() => setSelectedMode('climb')}
                    playSound={playSound}
                  >
                    {t('climbMode')}
                  </Button>
                </div>

                <p className="mt-4 p-3 bg-slate-50 rounded-xl text-[10px] text-slate-500 font-medium italic border border-slate-100">
                  {selectedMode === 'classic' && t('classicDesc')}
                  {selectedMode === 'theme' && t('themeDesc')}
                  {selectedMode === 'speed' && t('speedDesc')}
                  {selectedMode === 'climb' && t('climbDesc')}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Button 
                  size="xl"
                  icon={Play}
                  className={cn(
                    "sm:col-span-2 w-full",
                    selectedMode === 'climb' 
                      ? "bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 shadow-amber-500/20"
                      : "bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-indigo-500/20"
                  )}
                  onClick={() => {
                    if (selectedMode === 'climb' && !hasWatchedClimbIntro) {
                      setShowClimbAnimation(true);
                    } else {
                      quickPlay();
                    }
                  }}
                  disabled={!playerName.trim()}
                  playSound={playSound}
                >
                  {selectedMode === 'climb' 
                    ? (hasWatchedClimbIntro ? t('playClimbMode') : t('watchIntroPlay')) 
                    : t('quickPlay')}
                </Button>
                <Button 
                  variant="outline"
                  size="lg"
                  icon={Plus}
                  className="flex-col gap-2 h-auto py-6"
                  onClick={() => createRoom()}
                  disabled={!playerName.trim()}
                  playSound={playSound}
                >
                  {t('createRoom')}
                </Button>
                <div className="relative h-full">
                  <input 
                    type="text" 
                    placeholder={t('roomIdPlaceholder')}
                    className="w-full h-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 pr-16 font-bold focus:border-indigo-500 focus:outline-none transition-colors"
                    onKeyDown={(e) => e.key === 'Enter' && joinRoom((e.target as HTMLInputElement).value)}
                  />
                  <Button 
                    variant="ghost"
                    size="sm"
                    icon={LogIn}
                    className="absolute right-2 top-1/2 -translate-y-1/2"
                    onClick={() => {
                      const input = document.querySelector('input[placeholder="' + t('roomIdPlaceholder') + '"]') as HTMLInputElement;
                      if (input) joinRoom(input.value);
                    }}
                    playSound={playSound}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'lobby' && currentRoom && (
          <motion.div 
            key="lobby"
            initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            className="max-w-4xl mx-auto pt-6 md:pt-12 px-4 pb-10"
          >
            <div className="bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-200">
              <div className="bg-indigo-600 p-4 md:p-8 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-center sm:text-left">
                  <div className="flex items-center gap-4">
                    <Button 
                      variant="ghost"
                      size="sm"
                      icon={LogOut}
                      className="text-rose-500 hover:bg-rose-50 rounded-xl"
                      onClick={leaveRoom}
                      playSound={playSound}
                    >
                      {t('leave')}
                    </Button>
                    <h2 className="text-2xl md:text-3xl font-black italic">{currentRoom.name}</h2>
                  </div>
                  <div className="flex items-center justify-center sm:justify-start gap-2 text-indigo-100 opacity-80 font-medium">
                    <span>{t('roomId')}: {currentRoom.id}</span>
                    <Button 
                      variant="ghost"
                      size="sm"
                      icon={Copy}
                      onClick={() => {
                        navigator.clipboard.writeText(currentRoom.id);
                        showToast(t('roomIdCopied'));
                      }}
                      playSound={playSound}
                      title={t('copyRoomId')}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="bg-white/20 px-4 py-2 rounded-full font-bold flex items-center gap-2 text-sm">
                    {currentRoom.mode === 'climb' && <TrendingUp size={16} className="text-emerald-300" />}
                    <span className="capitalize">{t(currentRoom.mode)} {t('mode')}</span>
                  </div>
                  <div className="bg-white/20 px-4 py-2 rounded-full font-bold flex items-center gap-2 text-sm">
                    <Crown size={16} className="text-amber-300" />
                    {t('lobby')}
                  </div>
                </div>
              </div>

              <div className="p-4 md:p-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2">
                  <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                    {t('players')} ({players.length})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 md:gap-4">
                    {players.map(p => (
                      <div key={p.id} className="bg-slate-50 p-3 md:p-4 rounded-2xl border border-slate-100 flex flex-col items-center gap-2 relative group">
                        <div className="w-10 h-10 md:w-12 md:h-12 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600">
                          <UserIcon size={isMobile ? 20 : 24} />
                        </div>
                        {p.id === user.uid ? (
                          <div className="flex items-center gap-1 w-full">
                            <input 
                              type="text" 
                              value={playerName}
                              onChange={(e) => setPlayerName(e.target.value)}
                              onBlur={() => updatePlayerName(playerName)}
                              onKeyDown={(e) => e.key === 'Enter' && updatePlayerName(playerName)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs md:text-sm font-bold text-center focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        ) : (
                          <span className="font-bold text-slate-700 truncate w-full text-center text-sm">{p.name}</span>
                        )}
                        {p.isHost && <span className="text-[8px] md:text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-bold uppercase">{t('host')}</span>}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col justify-end gap-3 md:gap-4">
                  {currentRoom.hostId === user.uid ? (
                    <div className="flex flex-col gap-2">
                      <Button 
                        size="xl"
                        icon={Play}
                        className="w-full"
                        onClick={startGame}
                        playSound={playSound}
                      >
                        {t('startGame')}
                      </Button>
                      {players.length < 10 && (
                        <Button 
                          variant="outline"
                          size="lg"
                          icon={Plus}
                          className="w-full bg-amber-50 text-amber-600 border-amber-100 hover:bg-amber-100"
                          onClick={async () => {
                            setLoading(true);
                            try {
                              const botId = `bot_${Math.random().toString(36).substr(2, 9)}`;
                              await setDoc(doc(db, 'rooms', currentRoom.id, 'players', botId), {
                                name: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)],
                                score: 0,
                                coins: 0,
                                isReady: true,
                                isHost: false,
                                isBot: true,
                                lastActive: new Date().toISOString()
                              });
                              showToast(t('botAdded'));
                            } catch (e) {
                              console.error(e);
                            } finally {
                              setLoading(false);
                            }
                          }}
                          playSound={playSound}
                        >
                          {t('addAiBot')}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="bg-slate-100 p-4 md:p-6 rounded-2xl text-center text-slate-500 font-medium">
                      {t('waitingForHost')}
                    </div>
                  )}
                  <Button 
                    variant="ghost"
                    size="lg"
                    icon={LogOut}
                    className="w-full"
                    onClick={() => setView('landing')}
                    playSound={playSound}
                  >
                    {t('leaveRoom')}
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'game' && currentRoom && (
          <motion.div 
            key="game"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="h-[100dvh] flex flex-col p-2 md:p-4 gap-2 md:gap-4 overflow-hidden"
          >
            {/* Game Header */}
            <div className={cn(
              "rounded-2xl shadow-sm border p-4 flex flex-col md:flex-row items-center justify-between gap-4 transition-colors",
              currentRoom.mode === 'climb' ? "bg-emerald-50 border-emerald-100" : "bg-white border-slate-200"
            )}>
              <div className="flex items-center gap-4 md:gap-6">
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('mode')}</span>
                  <div className="flex items-center gap-1">
                    {currentRoom.mode === 'climb' && <TrendingUp size={12} className="text-emerald-500" />}
                    <span className="text-sm font-black text-indigo-400 capitalize">{t(currentRoom.mode)}</span>
                  </div>
                </div>
                <div className="h-10 w-px bg-slate-100 hidden md:block" />
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('round')}</span>
                  <span className="text-xl font-black text-indigo-600">{currentRoom.currentRound} / {currentRoom.totalRounds}</span>
                </div>
                <div className="h-10 w-px bg-slate-100 hidden md:block" />
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('timeLeft')}</span>
                  <span className={cn("text-xl font-black", currentRoom.timeLeft < 10 ? "text-rose-500 animate-pulse" : "text-slate-800")}>
                    {currentRoom.timeLeft}s
                  </span>
                </div>
              </div>

              <div className="flex-1 text-center w-full md:w-auto">
                {user.uid === currentRoom.currentDrawerId ? (
                  <div className="inline-block bg-indigo-50 px-4 md:px-6 py-2 rounded-full border border-indigo-100 w-full md:w-auto">
                    <span className="text-[10px] md:text-xs font-bold text-indigo-400 uppercase mr-2">{t('draw')}:</span>
                    <span className="text-lg md:text-xl font-black text-indigo-700 tracking-widest uppercase">{currentRoom.currentWord}</span>
                  </div>
                ) : (
                  <div className="inline-block bg-slate-50 px-4 md:px-6 py-2 rounded-full border border-slate-100 w-full md:w-auto">
                    <span className="text-[10px] md:text-xs font-bold text-slate-400 uppercase mr-2">{t('guessTheWord')}:</span>
                    <span className="text-lg md:text-xl font-black text-slate-800 tracking-widest">
                      {currentRoom.currentWord.split('').map((c, i) => (c === ' ' ? ' ' : (revealedLetters[i] || '_'))).join(' ')}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 md:gap-4">
                <Button 
                  variant="ghost"
                  size="sm"
                  icon={LogOut}
                  className="text-rose-500 hover:bg-rose-50 rounded-xl hidden md:flex"
                  onClick={leaveRoom}
                  playSound={playSound}
                >
                  {t('leave')}
                </Button>
                <Button 
                  variant="outline"
                  size="sm"
                  icon={ShoppingBag}
                  onClick={() => {
                    setPreviousView('game');
                    setView('shop');
                    playSound(SOUNDS.CLICK);
                  }}
                >
                  {t('shop')}
                </Button>
                <div className="bg-yellow-50 px-3 md:px-4 py-2 rounded-full border border-yellow-100 flex items-center gap-2">
                  <Coins size={14} className="text-yellow-500" />
                  <span className="text-sm md:font-bold text-yellow-700">{players.find(p => p.id === user.uid)?.coins || 0}</span>
                </div>
              </div>
            </div>
            {/* Game Body */}
            <div className="flex-1 flex flex-col lg:flex-row gap-2 md:gap-4 overflow-hidden pb-2 lg:pb-0 min-h-0">
                {/* Mobile/Tablet: Players Horizontal */}
                <div className="lg:hidden shrink-0 h-20 md:h-24">
                  <PlayerList 
                    players={players} 
                    currentDrawerId={currentRoom.currentDrawerId} 
                    variant="horizontal" 
                    onReportDrawer={setReportingDrawerId}
                    currentUserId={user.uid}
                  />
                </div>

                {/* Sidebar Left (Desktop) / Controls (Mobile) */}
                <div className="w-full lg:w-64 flex flex-col md:flex-row lg:flex-col gap-2 md:gap-4 shrink-0 lg:overflow-y-auto lg:pr-2">
                  {/* Desktop Only PlayerList */}
                  <div className="hidden lg:block flex-1">
                    <PlayerList 
                      players={players} 
                      currentDrawerId={currentRoom.currentDrawerId} 
                      onReportDrawer={setReportingDrawerId}
                      currentUserId={user.uid}
                    />
                  </div>
                  
                  {/* Inventory & Tools */}
                  <div className="flex flex-row lg:flex-col gap-2 md:gap-4 shrink-0">
                    <div className="flex-1 lg:flex-none bg-white p-3 md:p-4 rounded-xl border border-slate-200 shadow-sm space-y-2 md:space-y-4">
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('inventory')}</h3>
                      <div className="grid grid-cols-3 md:grid-cols-2 lg:grid-cols-2 gap-2">
                        <Button 
                          variant="ghost"
                          size="sm"
                          icon={Clock}
                          className="bg-blue-50 text-blue-600 hover:bg-blue-100 flex-col gap-0.5 h-auto py-2"
                          onClick={() => usePowerup('freeze')}
                          disabled={userInventory.freeze <= 0}
                          playSound={playSound}
                          title={`${t('shop_freeze')} (+15s)`}
                        >
                          <span className="text-[8px] md:text-[10px] font-black">{userInventory.freeze}</span>
                        </Button>
                        <Button 
                          variant="ghost"
                          size="sm"
                          icon={Zap}
                          className="bg-amber-50 text-amber-600 hover:bg-amber-100 flex-col gap-0.5 h-auto py-2"
                          onClick={() => usePowerup('hint')}
                          disabled={userInventory.hint <= 0}
                          playSound={playSound}
                          title={t('shop_hint')}
                        >
                          <span className="text-[8px] md:text-[10px] font-black">{userInventory.hint}</span>
                        </Button>
                        <Button 
                          variant="ghost"
                          size="sm"
                          icon={Eye}
                          className="bg-emerald-50 text-emerald-600 hover:bg-emerald-100 flex-col gap-0.5 h-auto py-2"
                          onClick={() => usePowerup('reveal')}
                          disabled={userInventory.reveal <= 0}
                          playSound={playSound}
                          title={t('shop_reveal')}
                        >
                          <span className="text-[8px] md:text-[10px] font-black">{userInventory.reveal}</span>
                        </Button>
                        <Button 
                          variant="ghost"
                          size="sm"
                          icon={FastForward}
                          className="bg-rose-50 text-rose-600 hover:bg-rose-100 flex-col gap-0.5 h-auto py-2"
                          onClick={() => usePowerup('skip')}
                          disabled={userInventory.skip <= 0 || user.uid !== currentRoom.currentDrawerId}
                          playSound={playSound}
                          title={`${t('shop_skip')} (${t('drawing')} Only)`}
                        >
                          <span className="text-[8px] md:text-[10px] font-black">{userInventory.skip}</span>
                        </Button>
                        <Button 
                          variant="ghost"
                          size="sm"
                          icon={Zap}
                          className="bg-purple-50 text-purple-600 hover:bg-purple-100 flex-col gap-0.5 h-auto py-2"
                          onClick={() => usePowerup('magnet')}
                          disabled={userInventory.magnet <= 0}
                          playSound={playSound}
                          title={t('shop_magnet')}
                        >
                          <span className="text-[8px] md:text-[10px] font-black">{userInventory.magnet}</span>
                        </Button>
                        <Button 
                          variant="ghost"
                          size="sm"
                          icon={Zap}
                          className={cn(
                            "bg-orange-50 text-orange-600 hover:bg-orange-100 flex-col gap-0.5 h-auto py-2",
                            isBoosterActive && "bg-orange-500 text-white animate-pulse"
                          )}
                          onClick={() => usePowerup('booster')}
                          disabled={userInventory.booster <= 0 || (currentRoom && user.uid === currentRoom.currentDrawerId) || isBoosterActive}
                          playSound={playSound}
                          title={t('shop_booster')}
                        >
                          <span className="text-[8px] md:text-[10px] font-black">{userInventory.booster}</span>
                        </Button>

                        <Button 
                          variant="ghost"
                          size="sm"
                          icon={Shield}
                          className={cn(
                            "bg-blue-50 text-blue-600 hover:bg-blue-100 flex-col gap-0.5 h-auto py-2",
                            isStreakSaverActive && "bg-blue-500 text-white animate-pulse"
                          )}
                          onClick={() => usePowerup('streak_saver')}
                          disabled={userInventory.streak_saver <= 0 || (currentRoom && user.uid === currentRoom.currentDrawerId) || isStreakSaverActive}
                          playSound={playSound}
                          title={t('shop_streak')}
                        >
                          <span className="text-[8px] md:text-[10px] font-black">{userInventory.streak_saver}</span>
                        </Button>
                      </div>
                    </div>

                    {user.uid === currentRoom.currentDrawerId && (
                      <div className="flex-1 lg:flex-none bg-white p-3 md:p-4 rounded-xl border border-slate-200 shadow-sm space-y-2 md:space-y-4">
                        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('tools')}</h3>
                        <div className="grid grid-cols-2 gap-2">
                          <Button 
                            variant={tool === 'pen' ? 'primary' : 'ghost'}
                            size="sm"
                            icon={Palette}
                            className={cn("flex-1", tool === 'pen' ? "" : "bg-slate-50 text-slate-600 hover:bg-slate-100")}
                            onClick={() => setTool('pen')}
                            playSound={playSound}
                          >
                            <span className="hidden xs:inline">{t('pen')}</span>
                          </Button>
                          <Button 
                            variant={tool === 'eraser' ? 'primary' : 'ghost'}
                            size="sm"
                            icon={Eraser}
                            className={cn("flex-1", tool === 'eraser' ? "" : "bg-slate-50 text-slate-600 hover:bg-slate-100")}
                            onClick={() => setTool('eraser')}
                            playSound={playSound}
                          >
                            <span className="hidden xs:inline">{t('eraser')}</span>
                          </Button>
                        </div>
                        <div className="space-y-1 md:space-y-2">
                          <div className="flex justify-between items-center text-[10px] font-bold text-slate-400 uppercase">
                            <span>{t('size')}</span>
                            <span>{brushWidth}px</span>
                          </div>
                          <input 
                            type="range" min="1" max="20" step="1" 
                            value={brushWidth} 
                            onChange={(e) => setBrushWidth(parseInt(e.target.value))}
                            className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                          />
                        </div>
                        <div className="space-y-1 md:space-y-2">
                          <div className="flex gap-1 flex-wrap">
                            {['#000000', '#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'].map(c => (
                              <Button 
                                key={c}
                                variant="ghost"
                                size="sm"
                                className={cn("w-5 h-5 md:w-6 md:h-6 rounded-full border-2 p-0 min-w-0 h-auto", brushColor === c ? "border-indigo-600 scale-110" : "border-transparent")}
                                style={{ backgroundColor: c }}
                                onClick={() => { setBrushColor(c); setTool('pen'); }}
                                playSound={playSound}
                              />
                            ))}
                          </div>
                        </div>
                        {userInventory.brushSkins.length > 0 && (
                          <div className="space-y-1 md:space-y-2 pt-2 border-t border-slate-100">
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('brushSkins')}</div>
                            <div className="flex gap-1 flex-wrap">
                              <Button 
                                variant={!selectedBrushSkin ? 'primary' : 'ghost'}
                                size="sm"
                                className={cn(
                                  "px-2 py-1 rounded-md text-[10px] font-bold h-auto",
                                  !selectedBrushSkin ? "" : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                                )}
                                onClick={() => setSelectedBrushSkin(undefined)}
                                playSound={playSound}
                              >
                                {t('default')}
                              </Button>
                              {userInventory.brushSkins.map(skinId => (
                                <Button 
                                  key={skinId}
                                  variant={selectedBrushSkin === skinId ? 'primary' : 'ghost'}
                                  size="sm"
                                  className={cn(
                                    "px-2 py-1 rounded-md text-[10px] font-bold capitalize h-auto",
                                    selectedBrushSkin === skinId ? "" : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                                  )}
                                  onClick={() => setSelectedBrushSkin(skinId)}
                                  playSound={playSound}
                                >
                                  {skinId}
                                </Button>
                              ))}
                            </div>
                          </div>
                        )}
                        <Button 
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          className="w-full bg-rose-50 text-rose-600 hover:bg-rose-100"
                          onClick={() => handleDraw([])}
                          playSound={playSound}
                        >
                          <span className="hidden xs:inline">{t('clear')}</span>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Main Canvas Area */}
                <div className="flex-1 flex flex-col gap-2 md:gap-4 min-w-0 min-h-0">
                  <div className={cn(
                    "flex-1 relative min-h-[200px] md:min-h-[400px] lg:min-h-0 rounded-2xl border-4 transition-all overflow-hidden",
                    user.uid === currentRoom.currentDrawerId 
                      ? "border-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.2)]" 
                      : "border-slate-100"
                  )}>
                    {/* Drawing Area Label */}
                    <div className="absolute top-4 left-4 z-10 pointer-events-none flex items-center gap-2">
                      <div className={cn(
                        "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shadow-sm border transition-all",
                        user.uid === currentRoom.currentDrawerId 
                          ? "bg-indigo-600 text-white border-indigo-500 animate-pulse" 
                          : "bg-slate-100 text-slate-400 border-slate-200"
                      )}>
                        {user.uid === currentRoom.currentDrawerId ? t('drawingAreaYourTurn') : t('drawingArea')}
                      </div>
                    </div>

                      <Canvas 
                        lines={drawingLines}
                        onDraw={handleDraw}
                        isReadOnly={user.uid !== currentRoom.currentDrawerId}
                        color={brushColor}
                        strokeWidth={brushWidth}
                        brushSkin={selectedBrushSkin}
                        isClimbMode={currentRoom.mode === 'climb'}
                      />
                  </div>
                </div>

                {/* Chat Sidebar */}
                <div className="w-full lg:w-80 h-40 md:h-48 lg:h-full shrink-0">
                  <Chat 
                    messages={messages}
                    onSendMessage={handleSendMessage}
                    currentUserEmail={user.email}
                    isDrawer={user.uid === currentRoom.currentDrawerId}
                  />
                </div>
            </div>
          </motion.div>
        )}

        {view === 'results' && currentRoom && (
          <motion.div 
            key="results"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            className="max-w-2xl mx-auto pt-8 md:pt-20 px-4 text-center pb-10"
          >
            <div className="bg-white p-6 md:p-12 rounded-3xl shadow-2xl border border-slate-200">
              <Trophy size={isMobile ? 60 : 80} className="text-amber-400 mx-auto mb-4 md:mb-6" />
              <h1 className="text-3xl md:text-4xl font-black text-slate-800 mb-2">{t('gameOver')}</h1>
              <p className="text-slate-500 mb-6 md:mb-8 text-sm md:text-base">{t('resultsSubtitle')}</p>

                <div className="space-y-3 md:space-y-4 mb-8 md:mb-12">
                  {[...players].sort((a, b) => b.score - a.score).map((p, i) => (
                    <div key={p.id} className={cn("flex items-center justify-between p-3 md:p-4 rounded-2xl", i === 0 ? "bg-amber-50 border border-amber-100" : "bg-slate-50")}>
                    <div className="flex items-center gap-3 md:gap-4">
                      <span className="text-xl md:text-2xl font-black text-slate-300 w-6 md:w-8">#{i + 1}</span>
                      <span className="font-bold text-slate-800 text-sm md:text-base">{p.name}</span>
                    </div>
                    <div className="flex items-center gap-4 md:gap-6">
                      <div className="flex flex-col items-end">
                        <span className="text-[8px] md:text-[10px] font-bold text-slate-400 uppercase">{t('score')}</span>
                        <span className="font-black text-indigo-600 text-sm md:text-base">{p.score}</span>
                      </div>
                      <div className="flex flex-col items-end">
                        <span className="text-[8px] md:text-[10px] font-bold text-slate-400 uppercase">{t('coins')}</span>
                        <span className="font-black text-yellow-600 text-sm md:text-base">+{p.coins}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mb-6 md:mb-8 p-4 bg-indigo-50 rounded-2xl border border-indigo-100 flex items-center justify-center gap-3">
                <Coins size={20} className="text-yellow-500" />
                <span className="text-indigo-900 font-bold text-sm md:text-base">{t('totalCoins')}: <span className="text-lg md:text-xl font-black">{userCoins}</span></span>
              </div>

              <div className="mb-6 text-slate-400 text-xs md:text-sm font-medium">
                {t('returningToHome')} <span className="text-indigo-600 font-bold">{resultsCountdown}s</span>...
              </div>

              <div className="flex gap-4">
                <Button 
                  variant="outline"
                  size="lg"
                  icon={Play}
                  className="flex-1 bg-amber-500 text-white border-amber-500 hover:bg-amber-600"
                  onClick={startReplay}
                  playSound={playSound}
                >
                  {t('replayDrawing')}
                </Button>
                <Button 
                  size="lg"
                  className="flex-1"
                  onClick={leaveRoom}
                  playSound={playSound}
                >
                  {t('backToMenu')}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Daily Reward Modal */}
      <AnimatePresence>
        {showDailyReward && dailyRewardInfo && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              className="bg-white rounded-[2.5rem] p-8 md:p-12 max-w-md w-full text-center shadow-2xl relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400" />
              
              <div className="mb-8 relative">
                <div className="w-24 h-24 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Sparkles size={48} className="text-amber-500" />
                </div>
                <motion.div 
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="absolute -top-2 -right-2 bg-indigo-600 text-white text-xs font-black px-3 py-1 rounded-full shadow-lg"
                >
                  {t('dailyRewardStreak')} {dailyRewardInfo.streak}
                </motion.div>
              </div>

              <h2 className="text-3xl font-black text-slate-800 mb-2">{t('dailyRewardTitle')}</h2>
              <p className="text-slate-500 mb-8">{t('dailyRewardSubtitle').replace('{streak}', dailyRewardInfo.streak.toString())}</p>

              <div className="bg-slate-50 rounded-3xl p-6 mb-8 border border-slate-100">
                <div className="flex items-center justify-center gap-3 mb-2">
                  <Coins size={32} className="text-yellow-500" />
                  <span className="text-4xl font-black text-slate-800">+{dailyRewardInfo.reward}</span>
                </div>
                <span className="text-sm font-bold text-slate-400 uppercase tracking-widest">{t('coinsAdded')}</span>
              </div>

              <Button
                size="lg"
                className="w-full"
                onClick={() => setShowDailyReward(false)}
                playSound={playSound}
              >
                {t('awesome')}
              </Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 15-Day Daily Rewards Modal */}
      <AnimatePresence>
        {showDailyRewardsModal && dailyRewards && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              className="bg-white rounded-[2.5rem] p-8 md:p-12 max-w-lg w-full text-center shadow-2xl relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400" />
              
              <div className="mb-8 relative">
                <div className="w-24 h-24 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Gift size={48} className="text-amber-500" />
                </div>
                <div className="absolute -top-2 -right-2 bg-indigo-600 text-white text-xs font-black px-3 py-1 rounded-full shadow-lg">
                  {t('rewards')}
                </div>
              </div>

              <h2 className="text-3xl font-black text-slate-800 mb-2 italic uppercase tracking-tighter">{t('dailyRewardsTitle')}</h2>
              <p className="text-slate-500 mb-8 font-medium">{t('dailyRewardsSubtitle')}</p>

              <div className="flex flex-col gap-4 mb-8">
                <Button
                  size="xl"
                  icon={Gift}
                  className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 shadow-amber-500/20"
                  onClick={() => {
                    setShowDailyRewardsModal(false);
                    setPreviousView('landing');
                    setView('daily-rewards');
                    playSound(SOUNDS.CLICK);
                  }}
                  playSound={playSound}
                >
                  {t('goToRewards')}
                </Button>
                <Button
                  variant="ghost"
                  size="lg"
                  className="w-full text-slate-400 hover:text-slate-600"
                  onClick={() => setShowDailyRewardsModal(false)}
                  playSound={playSound}
                >
                  {t('maybeLater')}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Drawing Replay Modal */}
      <AnimatePresence>
        {showReplay && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[2.5rem] p-6 md:p-8 max-w-4xl w-full shadow-2xl relative flex flex-col h-[80vh]"
            >
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600">
                    <Play size={20} />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-800">{t('drawingReplay')}</h2>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">{t('timeLapseView')}</p>
                  </div>
                </div>
                <Button 
                  variant="ghost"
                  size="sm"
                  icon={X}
                  className="w-10 h-10 rounded-full"
                  onClick={() => {
                    setShowReplay(false);
                    setIsReplaying(false);
                  }}
                  playSound={playSound}
                />
              </div>

              <div className="flex-1 bg-slate-50 rounded-3xl overflow-hidden border-4 border-slate-100 relative">
                <Canvas 
                  lines={replayLines.slice(0, replayIndex)} 
                  isReadOnly={true}
                />
                
                {isReplaying && (
                  <div className="absolute top-4 right-4 bg-white/80 backdrop-blur-sm px-4 py-2 rounded-full flex items-center gap-2 shadow-sm">
                    <div className="w-2 h-2 bg-rose-500 rounded-full animate-pulse" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-600">{t('replaying')}</span>
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between gap-6">
                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <motion.div 
                    className="h-full bg-indigo-600"
                    initial={{ width: 0 }}
                    animate={{ width: `${(replayIndex / replayLines.length) * 100}%` }}
                  />
                </div>
                <Button
                  size="lg"
                  icon={isReplaying ? Pause : Play}
                  className="whitespace-nowrap"
                  onClick={() => {
                    if (isReplaying) setIsReplaying(false);
                    else {
                      if (replayIndex >= replayLines.length) setReplayIndex(0);
                      setIsReplaying(true);
                    }
                  }}
                  playSound={playSound}
                >
                  {isReplaying ? t('pause') : (replayIndex >= replayLines.length ? t('replay') : t('resume'))}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Language Selector Modal */}
      <AnimatePresence>
        {showLanguageSelector && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-2xl bg-white rounded-[3rem] overflow-hidden shadow-2xl p-8 md:p-12"
            >
                <div className="text-center mb-10">
                  <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto mb-6">
                    <Sparkles size={40} />
                  </div>
                  <h2 className="text-3xl font-black text-slate-800 mb-2">{t('selectLanguage')}</h2>
                  <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">{t('chooseHowToPlay')}</p>
                </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
                {(Object.keys(TRANSLATIONS) as Language[]).map((lang) => (
                  <button
                    key={lang}
                    onClick={() => handleLanguageSelect(lang)}
                    className={cn(
                      "group relative p-6 rounded-3xl border-4 transition-all duration-300 flex flex-col items-center gap-3",
                      selectedLanguage === lang 
                        ? "border-indigo-600 bg-indigo-50 shadow-[0_8px_0_rgb(79,70,229)] -translate-y-1" 
                        : "border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50"
                    )}
                  >
                    <span className="text-3xl">
                      {lang === 'en' && '🇺🇸'}
                      {lang === 'es' && '🇪🇸'}
                      {lang === 'fr' && '🇫🇷'}
                      {lang === 'de' && '🇩🇪'}
                      {lang === 'hi' && '🇮🇳'}
                      {lang === 'zh' && '🇨🇳'}
                      {lang === 'ja' && '🇯🇵'}
                      {lang === 'pt' && '🇧🇷'}
                    </span>
                    <span className={cn(
                      "font-black uppercase tracking-widest text-xs",
                      selectedLanguage === lang ? "text-indigo-600" : "text-slate-400"
                    )}>
                      {lang === 'en' && 'English'}
                      {lang === 'es' && 'Español'}
                      {lang === 'fr' && 'Français'}
                      {lang === 'de' && 'Deutsch'}
                      {lang === 'hi' && 'हिन्दी'}
                      {lang === 'zh' && '中文'}
                      {lang === 'ja' && '日本語'}
                      {lang === 'pt' && 'Português'}
                    </span>
                    {selectedLanguage === lang && (
                      <motion.div 
                        layoutId="active-lang"
                        className="absolute -top-2 -right-2 w-6 h-6 bg-indigo-600 text-white rounded-full flex items-center justify-center shadow-lg"
                      >
                        <CheckCircle size={14} />
                      </motion.div>
                    )}
                  </button>
                ))}
              </div>

              <Button 
                variant="primary" 
                className="w-full h-16 rounded-2xl text-xl font-black uppercase tracking-widest shadow-[0_8px_0_rgb(67,56,202)] active:translate-y-1 active:shadow-none transition-all"
                onClick={() => setShowLanguageSelector(false)}
                playSound={playSound}
              >
                {t('continue')}
              </Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Report Confirmation Modal */}
      <AnimatePresence>
        {reportingDrawerId && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-md bg-white rounded-[2.5rem] overflow-hidden shadow-2xl p-8 text-center"
            >
              <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-3xl flex items-center justify-center mx-auto mb-6">
                <AlertTriangle size={40} />
              </div>
              <h3 className="text-2xl font-black text-slate-800 mb-3">{t('reportDrawerTitle')}</h3>
              <p className="text-slate-500 font-bold mb-8 leading-relaxed">
                {t('reportDrawerDesc').replace('{coins}', '100')}
              </p>
              <div className="flex gap-4">
                <Button 
                  variant="ghost" 
                  className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest"
                  onClick={() => setReportingDrawerId(null)}
                  playSound={playSound}
                >
                  {t('cancel')}
                </Button>
                <Button 
                  variant="primary" 
                  className="flex-1 h-14 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white border-rose-600 font-black uppercase tracking-widest shadow-[0_4px_0_rgb(190,18,60)] active:translate-y-1 active:shadow-none transition-all"
                  onClick={() => reportDrawer(reportingDrawerId)}
                  playSound={playSound}
                >
                  {t('yesReport')}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className={cn(
              "fixed bottom-8 left-1/2 -translate-x-1/2 px-6 py-3 rounded-2xl shadow-2xl font-bold text-white z-50 flex items-center gap-2",
              toast.type === 'success' ? "bg-emerald-500" : "bg-rose-500"
            )}
          >
            {toast.type === 'success' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </ErrorBoundary>
  );
}

function User({ size, className }: { size?: number, className?: string }) {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      width={size || 24} 
      height={size || 24} 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={className}
    >
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}
