export enum Suit {
  Spades = 'S',
  Hearts = 'H',
  Clubs = 'C',
  Diamonds = 'D',
}

export enum Rank {
  Two = 2, Three, Four, Five, Six, Seven, Eight, Nine, Ten, Jack, Queen, King, Ace
}

export interface Card {
  suit: Suit;
  rank: Rank;
  id: string; // unique identifier for React keys
}

export enum GamePhase {
  LOGIN = 'LOGIN',
  MENU = 'MENU',
  LOBBY = 'LOBBY',
  DEALING = 'DEALING',
  BETTING = 'BETTING',
  PLAYING = 'PLAYING',
  ROUND_SUMMARY = 'ROUND_SUMMARY',
  GAME_OVER = 'GAME_OVER',
}

export interface Player {
  id: number;
  name: string;
  avatarSeed: string;
  isBot: boolean;
  hand: Card[];
  bet: number | null;
  tricksWon: number;
  score: number;
  lastAction?: string;
}

export interface RoundResult {
  roundIndex: number;
  cardCount: number;
  playerScores: { [playerId: number]: number };
}

export interface GameState {
  phase: GamePhase;
  players: Player[];
  myPlayerId: number;
  roomCode: string | null;
  
  // Progression Logic
  roundSchedule: number[]; // e.g. [1, 2, 3, 3, 2, 1]
  currentRoundIndex: number;
  scoreHistory: RoundResult[]; 

  maxCards: number; // The configured peak
  deck: Card[];
  trumpCard: Card | null; 
  dealerIndex: number;
  turnIndex: number; 
  trick: { playerId: number; card: Card }[]; 
  leadSuit: Suit | null; 
  roundLog: string[];
  winnerId: number | null;
}

export interface AIAdvice {
  suggestion: string;
  reasoning: string;
}