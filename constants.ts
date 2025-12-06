import { Suit, Rank } from './types';
import { Spade, Heart, Club, Diamond } from 'lucide-react';

export const SUITS = [Suit.Spades, Suit.Hearts, Suit.Clubs, Suit.Diamonds];
// 2-14 (Ace is 14)
export const RANKS = [
  Rank.Two, Rank.Three, Rank.Four, Rank.Five, Rank.Six, Rank.Seven, 
  Rank.Eight, Rank.Nine, Rank.Ten, Rank.Jack, Rank.Queen, Rank.King, Rank.Ace
];

export const SUIT_ICONS: Record<Suit, any> = {
  [Suit.Spades]: Spade,
  [Suit.Hearts]: Heart,
  [Suit.Clubs]: Club,
  [Suit.Diamonds]: Diamond,
};

export const SUIT_COLORS: Record<Suit, string> = {
  [Suit.Spades]: 'text-gray-900',
  [Suit.Hearts]: 'text-red-600',
  [Suit.Clubs]: 'text-gray-900',
  [Suit.Diamonds]: 'text-red-600',
};

export const AVATARS = [
  'https://api.dicebear.com/7.x/avataaars/svg?seed=Felix',
  'https://api.dicebear.com/7.x/avataaars/svg?seed=Aneka',
  'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob',
  'https://api.dicebear.com/7.x/avataaars/svg?seed=Milo',
  'https://api.dicebear.com/7.x/avataaars/svg?seed=Zoe',
  'https://api.dicebear.com/7.x/avataaars/svg?seed=Jack',
];