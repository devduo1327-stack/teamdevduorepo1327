export interface Player {
  id: string;
  name: string;
  avatarUrl?: string;
  score: number;
  coins: number;
  isReady: boolean;
  isHost: boolean;
  isBot?: boolean;
  hasGuessedCorrectly?: boolean;
  lastActive: string;
}

export interface Room {
  id: string;
  name: string;
  status: 'waiting' | 'playing' | 'finished';
  mode: 'classic' | 'theme' | 'speed' | 'climb';
  theme?: string;
  currentRound: number;
  totalRounds: number;
  currentDrawerId: string;
  currentWord: string;
  timeLeft: number;
  createdAt: string;
  isQuickPlay?: boolean;
  hostId: string;
  drawerRewarded?: boolean;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  type: 'chat' | 'guess' | 'system';
  createdAt: string;
}

export interface DrawingLine {
  tool: string;
  points: number[];
  color: string;
  strokeWidth: number;
  brushSkin?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  totalCoins: number;
  stats: {
    wins: number;
    totalPoints: number;
    gamesPlayed: number;
  };
  inventory: {
    freeze: number;
    hint: number;
    reveal: number;
    skip: number;
    magnet: number;
    booster: number;
    streak_saver: number;
    brushSkins?: string[];
    unlockedThemes?: string[];
  };
  streak: {
    current: number;
    lastCheckIn: string;
    max: number;
  };
  dailyRewards?: {
    lastClaimedAt: number;
    claimedDays: number[];
    isBeginnerTrackActive: boolean;
  };
  lastActive: string;
}
