import React, { useState, useEffect, useCallback } from 'react';
import { Bot, User, BrainCircuit, Play, CheckCircle, Crown, Users, Globe, Copy, LogIn, ArrowRight, Plus, Minus, Link, Share2, Table2 } from 'lucide-react';
import { GameState, GamePhase, Player, Card, RoundResult } from './types';
import { createDeck, shuffleDeck, determineTrickWinner, calculateRoundScore, getPlayableCards, getBotBet, getBotCard, generateRoundSchedule } from './utils/gameLogic';
import { CardComponent } from './components/CardComponent';
import { AVATARS } from './constants';
import { getGeminiAdvice } from './services/geminiService';

// --- INITIAL STATE ---
const DEFAULT_MAX_CARDS = 5;

const createInitialState = (): GameState => ({
  phase: GamePhase.LOGIN,
  players: [],
  myPlayerId: 0,
  roomCode: null,
  
  roundSchedule: [],
  currentRoundIndex: 0,
  scoreHistory: [],
  
  maxCards: DEFAULT_MAX_CARDS,
  deck: [],
  trumpCard: null,
  dealerIndex: 0,
  turnIndex: 0,
  trick: [],
  leadSuit: null,
  roundLog: [],
  winnerId: null,
});

// --- COMPONENTS ---

interface GoldenChipProps {
  size?: 'sm' | 'md';
}

const GoldenChip: React.FC<GoldenChipProps> = ({ size = 'md' }) => {
  const dim = size === 'sm' ? 'w-3 h-3' : 'w-5 h-5';
  return (
    <div className={`${dim} rounded-full bg-gradient-to-br from-yellow-300 via-yellow-500 to-yellow-700 border border-yellow-800 shadow-md flex items-center justify-center z-20`}>
      <div className="w-[60%] h-[60%] rounded-full border border-yellow-200/50 bg-yellow-400/20"></div>
    </div>
  );
};

interface ProgressSlotProps {
  hasCoin: boolean;
  hasPile: boolean;
  index: number;
}

const ProgressSlot: React.FC<ProgressSlotProps> = ({ hasCoin, hasPile, index }) => {
  return (
    <div 
      className="relative w-6 h-8 md:w-8 md:h-10 transition-all duration-500 mx-0.5"
    >
      {/* Slot Placeholder (Ghost) */}
      <div className={`absolute inset-0 rounded-sm border-2 ${hasPile ? 'border-transparent' : 'border-white/20 border-dashed bg-black/10'}`}></div>

      {/* Card Pile (if won) */}
      {hasPile && (
        <div className="absolute inset-0 bg-blue-900 border border-white/80 rounded-sm shadow-sm transform rotate-3 animate-in zoom-in slide-in-from-top-2 z-10">
          <div className="absolute inset-1 border border-dashed border-white/30 rounded-sm"></div>
        </div>
      )}

      {/* Coin (if bet exists for this slot) */}
      {hasCoin && (
        <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-30 shadow-lg">
          <GoldenChip size="sm" />
        </div>
      )}
    </div>
  );
};

// --- MAIN COMPONENT ---
export default function App() {
  const [gameState, setGameState] = useState<GameState>(createInitialState());
  const [advice, setAdvice] = useState<string | null>(null);
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  
  // Login / Lobby State
  const [userName, setUserName] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState(AVATARS[0]);
  const [lobbyCodeInput, setLobbyCodeInput] = useState('');
  const [lobbyPlayers, setLobbyPlayers] = useState<Player[]>([]);
  
  // Settings
  const [soloPlayerCount, setSoloPlayerCount] = useState(4);
  const [selectedMaxCards, setSelectedMaxCards] = useState(5); // User selected max
  
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);

  // Calculate dynamic limits
  const maxPossibleCardsSolo = Math.floor(52 / soloPlayerCount);
  const maxPossibleCardsLobby = lobbyPlayers.length > 0 ? Math.floor(52 / lobbyPlayers.length) : 52;

  // Ensure selected max cards doesn't exceed physical limit when player count changes
  useEffect(() => {
    if (selectedMaxCards > maxPossibleCardsSolo) {
        setSelectedMaxCards(maxPossibleCardsSolo);
    }
  }, [soloPlayerCount, maxPossibleCardsSolo]);

  // --- ACTIONS ---

  // Check for URL params on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      const code = roomParam.toUpperCase().substring(0, 4);
      setPendingRoomCode(code);
      setLobbyCodeInput(code);
    }
  }, []);

  const handleLogin = () => {
    if (!userName.trim()) return;
    setGameState(prev => ({ ...prev, phase: GamePhase.MENU }));
  };

  const createLobby = () => {
    const code = Math.random().toString(36).substring(2, 6).toUpperCase();
    const hostPlayer: Player = {
        id: 0,
        name: userName,
        avatarSeed: selectedAvatar,
        isBot: false,
        hand: [],
        bet: null,
        tricksWon: 0,
        score: 0
    };
    setLobbyPlayers([hostPlayer]);
    setGameState(prev => ({ ...prev, phase: GamePhase.LOBBY, roomCode: code, myPlayerId: 0 }));
    
    // Update URL without reloading
    const newUrl = `${window.location.pathname}?room=${code}`;
    window.history.pushState({ path: newUrl }, '', newUrl);
  };

  const joinLobby = () => {
    if (lobbyCodeInput.length !== 4) return;
    const me: Player = {
        id: 1, // Mock ID
        name: userName,
        avatarSeed: selectedAvatar,
        isBot: false,
        hand: [],
        bet: null,
        tricksWon: 0,
        score: 0
    };
    const mockHost: Player = {
        id: 0,
        name: "Host Player",
        avatarSeed: AVATARS[2],
        isBot: false,
        hand: [],
        bet: null,
        tricksWon: 0,
        score: 0
    };
    setLobbyPlayers([mockHost, me]);
    setGameState(prev => ({ ...prev, phase: GamePhase.LOBBY, roomCode: lobbyCodeInput.toUpperCase(), myPlayerId: 1 }));
  };

  const addBotToLobby = () => {
    if (lobbyPlayers.length >= 6) return;
    const botId = lobbyPlayers.length;
    const botNames = ["Alice", "Bob", "Charlie", "Diana", "Eve", "Frank"];
    const bot: Player = {
        id: botId,
        name: `${botNames[botId - 1]} (Bot)`,
        avatarSeed: AVATARS[botId % AVATARS.length],
        isBot: true,
        hand: [],
        bet: null,
        tricksWon: 0,
        score: 0
    };
    setLobbyPlayers(prev => [...prev, bot]);
  };

  const copyInviteLink = () => {
    if (!gameState.roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${gameState.roomCode}`;
    navigator.clipboard.writeText(url).then(() => {
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const startGameFromLobby = () => {
     const safeMax = Math.min(selectedMaxCards, Math.floor(52 / lobbyPlayers.length));
     const schedule = generateRoundSchedule(safeMax);

     setGameState(prev => ({
      ...prev,
      phase: GamePhase.DEALING,
      players: lobbyPlayers,
      maxCards: safeMax,
      roundSchedule: schedule,
      currentRoundIndex: 0,
      scoreHistory: [],
      deck: shuffleDeck(createDeck()),
      dealerIndex: 0,
    }));
  };

  const startSoloGame = () => {
    const players: Player[] = Array.from({ length: soloPlayerCount }, (_, i) => ({
      id: i,
      name: i === 0 ? userName : `Bot ${i}`,
      avatarSeed: i === 0 ? selectedAvatar : AVATARS[i % AVATARS.length],
      isBot: i !== 0,
      hand: [],
      bet: null,
      tricksWon: 0,
      score: 0,
    }));

    const schedule = generateRoundSchedule(selectedMaxCards);

    setGameState(prev => ({
      ...prev,
      phase: GamePhase.DEALING,
      players,
      maxCards: selectedMaxCards,
      roundSchedule: schedule,
      currentRoundIndex: 0,
      scoreHistory: [],
      deck: shuffleDeck(createDeck()),
      myPlayerId: 0,
    }));
  };

  const startRound = useCallback(() => {
    const { players, deck, roundSchedule, currentRoundIndex, dealerIndex } = gameState;
    
    // Guard clause for game over
    if (currentRoundIndex >= roundSchedule.length) return;

    const cardsToDeal = roundSchedule[currentRoundIndex];

    let currentDeck = [...deck];
    
    // Reshuffle if deck too small
    if (currentDeck.length < (players.length * cardsToDeal) + 1) {
      currentDeck = shuffleDeck(createDeck());
    }

    // Deal
    const newPlayers = players.map(p => ({ 
        ...p, 
        hand: [], 
        bet: null, 
        tricksWon: 0,
        lastAction: undefined
    }));

    for (let i = 0; i < cardsToDeal; i++) {
      newPlayers.forEach(p => {
        p.hand.push(currentDeck.pop()!);
      });
    }

    // Sort hands
    newPlayers.forEach(p => {
        p.hand.sort((a, b) => b.rank - a.rank);
    });

    const trumpCard = currentDeck.pop()!;
    const firstPlayerIndex = (dealerIndex + 1) % players.length;

    setGameState(prev => ({
      ...prev,
      phase: GamePhase.BETTING,
      players: newPlayers,
      deck: currentDeck,
      trumpCard,
      turnIndex: firstPlayerIndex,
      trick: [],
      leadSuit: null,
      winnerId: null,
      roundLog: [...prev.roundLog, `Round ${currentRoundIndex + 1} (${cardsToDeal} cards) started.`],
    }));
    setAdvice(null);
  }, [gameState.currentRoundIndex, gameState.roundSchedule, gameState.dealerIndex, gameState.deck, gameState.players]);

  // Effect to trigger dealing start
  useEffect(() => {
    if (gameState.phase === GamePhase.DEALING) {
      const timer = setTimeout(startRound, 500); 
      return () => clearTimeout(timer);
    }
  }, [gameState.phase, startRound]);


  // --- BOT LOGIC LOOP ---
  useEffect(() => {
    const currentPlayer = gameState.players[gameState.turnIndex];
    if (!currentPlayer || !currentPlayer.isBot || gameState.phase === GamePhase.GAME_OVER || gameState.turnIndex === -1) return;

    let timeoutId: ReturnType<typeof setTimeout>;
    const currentCardsCount = gameState.roundSchedule[gameState.currentRoundIndex];

    if (gameState.phase === GamePhase.BETTING) {
      timeoutId = setTimeout(() => {
        const botBet = getBotBet(currentPlayer.hand, gameState.trumpCard?.suit || null, currentCardsCount);
        placeBet(currentPlayer.id, botBet);
      }, 1000);
    } 
    
    else if (gameState.phase === GamePhase.PLAYING) {
      timeoutId = setTimeout(() => {
        const cardToPlay = getBotCard(
            currentPlayer.hand, 
            gameState.trick, 
            gameState.trumpCard?.suit || null, 
            gameState.leadSuit,
            currentPlayer
        );
        playCard(currentPlayer.id, cardToPlay);
      }, 1500);
    }

    return () => clearTimeout(timeoutId);
  }, [gameState.turnIndex, gameState.phase, gameState.players, gameState.trick, gameState.currentRoundIndex, gameState.roundSchedule]);


  // --- GAMEPLAY HANDLERS ---

  const placeBet = (playerId: number, amount: number) => {
    setGameState(prev => {
      const newPlayers = [...prev.players];
      newPlayers[playerId] = { ...newPlayers[playerId], bet: amount, lastAction: `Bet ${amount}` };

      const nextTurn = (prev.turnIndex + 1) % prev.players.length;
      const allBet = newPlayers.every(p => p.bet !== null);
      
      if (allBet) {
        const startPlayer = (prev.dealerIndex + 1) % prev.players.length;
        return {
          ...prev,
          players: newPlayers,
          phase: GamePhase.PLAYING,
          turnIndex: startPlayer,
          roundLog: [...prev.roundLog, `${newPlayers[playerId].name} bets ${amount}. Betting complete.`],
        };
      }

      return { ...prev, players: newPlayers, turnIndex: nextTurn };
    });
  };

  const playCard = (playerId: number, card: Card) => {
    setGameState(prev => {
      const player = prev.players[playerId];
      const newHand = player.hand.filter(c => c.id !== card.id);
      const newPlayers = [...prev.players];
      newPlayers[playerId] = { ...player, hand: newHand, lastAction: `Plays ${card.suit}` };

      const newTrick = [...prev.trick, { playerId, card }];
      let newLeadSuit = prev.leadSuit;
      if (newTrick.length === 1) newLeadSuit = card.suit;

      if (newTrick.length === prev.players.length) {
        const trickWinnerId = determineTrickWinner(newTrick, prev.trumpCard?.suit || null);
        setTimeout(() => resolveTrick(), 2500); 
        return {
          ...prev,
          players: newPlayers,
          trick: newTrick,
          leadSuit: newLeadSuit,
          turnIndex: -1,
          winnerId: trickWinnerId,
        };
      }

      const nextTurn = (prev.turnIndex + 1) % prev.players.length;
      return {
        ...prev,
        players: newPlayers,
        trick: newTrick,
        leadSuit: newLeadSuit,
        turnIndex: nextTurn,
      };
    });
  };

  const resolveTrick = () => {
    setGameState(prev => {
      const winnerId = prev.winnerId !== null ? prev.winnerId! : determineTrickWinner(prev.trick, prev.trumpCard?.suit || null);
      const newPlayers = prev.players.map(p => 
        p.id === winnerId ? { ...p, tricksWon: p.tricksWon + 1, lastAction: 'Won Trick!' } : p
      );

      const roundOver = newPlayers[0]?.hand.length === 0;

      if (roundOver) {
        // Calculate scores for this round
        const roundPoints: { [id: number]: number } = {};
        const scoredPlayers = newPlayers.map(p => {
            const points = calculateRoundScore(p.bet!, p.tricksWon);
            roundPoints[p.id] = points;
            return { ...p, score: p.score + points };
        });
        
        // Record History
        const roundEntry: RoundResult = {
            roundIndex: prev.currentRoundIndex,
            cardCount: prev.roundSchedule[prev.currentRoundIndex],
            playerScores: roundPoints
        };

        return {
          ...prev,
          players: scoredPlayers,
          trick: [],
          leadSuit: null,
          phase: GamePhase.ROUND_SUMMARY,
          scoreHistory: [...prev.scoreHistory, roundEntry],
          turnIndex: -1, 
          winnerId: null,
          myPlayerId: prev.myPlayerId // Preserve ID
        };
      }

      return {
        ...prev,
        players: newPlayers,
        trick: [],
        leadSuit: null,
        turnIndex: winnerId,
        winnerId: null,
      };
    });
  };

  const nextRound = () => {
    setGameState(prev => {
      const nextRoundIndex = prev.currentRoundIndex + 1;

      if (nextRoundIndex >= prev.roundSchedule.length) {
         return { ...prev, phase: GamePhase.GAME_OVER };
      }

      return {
        ...prev,
        phase: GamePhase.DEALING,
        currentRoundIndex: nextRoundIndex,
        dealerIndex: (prev.dealerIndex + 1) % prev.players.length,
        deck: shuffleDeck(createDeck()),
        winnerId: null,
      };
    });
  };

  const handleAskAI = async () => {
    setLoadingAdvice(true);
    const adviceText = await getGeminiAdvice(gameState, gameState.myPlayerId);
    setAdvice(adviceText);
    setLoadingAdvice(false);
  };

  // --- RENDERING SCREENS ---

  // 1. LOGIN SCREEN
  if (gameState.phase === GamePhase.LOGIN) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-felt-dark p-4 relative overflow-hidden">
             {/* Background Pattern */}
             <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)', backgroundSize: '30px 30px' }}></div>
             
             <div className="max-w-md w-full bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl shadow-2xl p-8 text-white relative z-10 animate-in fade-in zoom-in duration-500">
                <div className="text-center mb-8">
                    <div className="inline-block p-4 rounded-full bg-felt mb-4 shadow-lg ring-4 ring-yellow-400">
                        <Crown size={48} className="text-yellow-400 fill-yellow-400/20" />
                    </div>
                    <h1 className="text-4xl font-serif font-bold text-white mb-2 text-shadow-lg">Mini Bridge</h1>
                    <p className="text-white/60">Enter your details to join the table</p>
                    
                    {pendingRoomCode && (
                        <div className="mt-4 bg-purple-600/50 border border-purple-400/50 rounded-lg p-2 text-sm font-bold text-purple-200 animate-pulse">
                            You are invited to Room {pendingRoomCode}
                        </div>
                    )}
                </div>

                <div className="space-y-6">
                    <div>
                        <label className="block text-xs uppercase tracking-wider font-bold mb-2 opacity-80">Your Name</label>
                        <input 
                            type="text" 
                            value={userName}
                            onChange={(e) => setUserName(e.target.value)}
                            placeholder="e.g. CardShark99"
                            className="w-full bg-black/20 border border-white/30 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-yellow-400 transition-all text-lg"
                            onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                        />
                    </div>

                    <div>
                        <label className="block text-xs uppercase tracking-wider font-bold mb-3 opacity-80">Choose Avatar</label>
                        <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide justify-center">
                            {AVATARS.map((avatar) => (
                                <button 
                                    key={avatar}
                                    onClick={() => setSelectedAvatar(avatar)}
                                    className={`relative flex-shrink-0 w-16 h-16 rounded-full border-2 transition-all ${selectedAvatar === avatar ? 'border-yellow-400 scale-110 shadow-[0_0_15px_rgba(250,204,21,0.5)]' : 'border-white/20 hover:scale-105 hover:border-white/50'}`}
                                >
                                    <img src={avatar} alt="Avatar" className="w-full h-full rounded-full bg-gray-800" />
                                    {selectedAvatar === avatar && (
                                        <div className="absolute -bottom-1 -right-1 bg-yellow-400 text-black rounded-full p-1">
                                            <CheckCircle size={12} />
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button 
                        onClick={handleLogin}
                        disabled={!userName.trim()}
                        className={`w-full py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02]
                            ${userName.trim() ? 'bg-gradient-to-r from-yellow-400 to-yellow-600 text-black shadow-lg' : 'bg-gray-600 text-gray-400 cursor-not-allowed'}
                        `}
                    >
                        {pendingRoomCode ? 'Join Room' : 'Enter Game'} <ArrowRight size={20} />
                    </button>
                </div>
             </div>
        </div>
    );
  }

  // 2. MAIN MENU SCREEN
  if (gameState.phase === GamePhase.MENU) {
    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-felt-dark p-4 gap-8">
             <div className="text-center animate-in slide-in-from-top-10 fade-in duration-700">
                <img src={selectedAvatar} alt="Me" className="w-24 h-24 rounded-full border-4 border-yellow-400 mx-auto mb-4 shadow-xl bg-gray-800" />
                <h2 className="text-3xl font-serif font-bold text-white">Welcome, {userName}!</h2>
                <p className="text-white/60">Ready to play?</p>
             </div>

             <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl">
                 <button 
                    onClick={startSoloGame}
                    className="group bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 rounded-2xl p-8 flex flex-col items-center text-center transition-all hover:-translate-y-2 relative"
                 >
                    <div className="w-16 h-16 bg-blue-500 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-lg">
                        <User size={32} className="text-white" />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-2">Solo Practice</h3>
                    <p className="text-white/60 text-sm mb-4">Play against intelligent bots.</p>
                    
                    <div className="flex flex-col gap-3 w-full" onClick={(e) => e.stopPropagation()}>
                        {/* Player Count Control */}
                        <div className="flex items-center justify-between bg-black/30 rounded-lg p-2">
                             <span className="text-xs text-white/50 uppercase font-bold ml-2">Players</span>
                             <div className="flex items-center gap-2">
                                <button onClick={() => setSoloPlayerCount(Math.max(3, soloPlayerCount - 1))} className="w-6 h-6 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded hover:text-yellow-400"><Minus size={12}/></button>
                                <span className="font-mono font-bold w-4 text-center">{soloPlayerCount}</span>
                                <button onClick={() => setSoloPlayerCount(Math.min(6, soloPlayerCount + 1))} className="w-6 h-6 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded hover:text-yellow-400"><Plus size={12}/></button>
                             </div>
                        </div>
                        {/* Max Cards Control */}
                         <div className="flex items-center justify-between bg-black/30 rounded-lg p-2">
                             <span className="text-xs text-white/50 uppercase font-bold ml-2">Peak Cards</span>
                             <div className="flex items-center gap-2">
                                <button onClick={() => setSelectedMaxCards(Math.max(1, selectedMaxCards - 1))} className="w-6 h-6 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded hover:text-yellow-400"><Minus size={12}/></button>
                                <span className="font-mono font-bold w-4 text-center">{selectedMaxCards}</span>
                                <button onClick={() => setSelectedMaxCards(Math.min(maxPossibleCardsSolo, selectedMaxCards + 1))} className="w-6 h-6 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded hover:text-yellow-400"><Plus size={12}/></button>
                             </div>
                        </div>
                    </div>
                 </button>

                 <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-8 flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-purple-600 rounded-full flex items-center justify-center mb-4 shadow-lg">
                        <Globe size={32} className="text-white" />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-4">Multiplayer</h3>
                    
                    <div className="flex flex-col gap-3 w-full">
                        <button 
                            onClick={createLobby}
                            className="w-full py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl font-bold shadow-lg transition-colors flex items-center justify-center gap-2"
                        >
                            <Plus size={18} /> Create Room
                        </button>
                        <div className="flex gap-2 relative">
                             {/* Pulsing glow if pending code exists */}
                             {pendingRoomCode && (
                                <div className="absolute inset-0 bg-yellow-400 rounded-xl blur opacity-30 animate-pulse"></div>
                             )}
                             <input 
                                type="text" 
                                placeholder="Code" 
                                maxLength={4}
                                value={lobbyCodeInput}
                                onChange={(e) => setLobbyCodeInput(e.target.value.toUpperCase())}
                                className={`w-24 bg-black/30 border rounded-xl px-3 text-center text-white font-mono uppercase focus:outline-none focus:border-purple-400 relative z-10 ${pendingRoomCode ? 'border-yellow-400 text-yellow-300 font-bold' : 'border-white/30'}`}
                             />
                             <button 
                                onClick={joinLobby}
                                className={`flex-grow py-3 rounded-xl font-bold border transition-colors flex items-center justify-center gap-2 relative z-10
                                    ${pendingRoomCode ? 'bg-yellow-500 text-black border-yellow-400 hover:bg-yellow-400' : 'bg-white/10 hover:bg-white/20 text-white border-white/30'}
                                `}
                            >
                                <LogIn size={18} /> {pendingRoomCode ? 'Join Now!' : 'Join'}
                             </button>
                        </div>
                    </div>
                 </div>
             </div>
        </div>
    );
  }

  // 3. LOBBY SCREEN
  if (gameState.phase === GamePhase.LOBBY) {
      const isHost = lobbyPlayers[0]?.id === 0 && lobbyPlayers[0]?.name === userName; // Simplified host check

      return (
        <div className="min-h-screen flex items-center justify-center bg-felt-dark p-4">
            <div className="max-w-3xl w-full bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl relative">
                {/* Header */}
                <div className="flex justify-between items-center mb-8 border-b border-white/10 pb-6">
                    <div>
                        <h2 className="text-2xl font-serif font-bold text-white flex items-center gap-2">
                            <Users /> Lobby
                        </h2>
                        <div className="flex items-center gap-4 mt-2">
                            <div className="flex items-center gap-2">
                                <span className="text-white/60 text-sm">Room Code:</span>
                                <div className="bg-black/40 px-3 py-1 rounded text-yellow-400 font-mono font-bold text-xl tracking-widest flex items-center gap-3">
                                    {gameState.roomCode}
                                </div>
                            </div>
                            
                            {/* Copy Link Button */}
                            <button 
                                onClick={copyInviteLink}
                                className="flex items-center gap-2 bg-purple-600/50 hover:bg-purple-600 border border-purple-400 text-purple-100 text-xs px-3 py-1.5 rounded-lg transition-all active:scale-95"
                            >
                                {copySuccess ? <CheckCircle size={14} className="text-green-400" /> : <Link size={14} />}
                                {copySuccess ? "Copied!" : "Copy Invite Link"}
                            </button>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-sm text-white/60 mb-1">Status</div>
                        <div className="text-green-400 font-bold flex items-center justify-end gap-2">
                            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                            Waiting for players...
                        </div>
                    </div>
                </div>

                {/* Players Grid */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
                    {lobbyPlayers.map((p, i) => (
                        <div key={i} className="bg-black/30 rounded-xl p-4 flex flex-col items-center justify-center border border-white/10 animate-in zoom-in duration-300">
                            <div className="relative">
                                <img src={p.avatarSeed} className="w-12 h-12 md:w-16 md:h-16 rounded-full bg-gray-700 mb-2 border-2 border-white/50" />
                                {i === 0 && <Crown size={16} className="absolute -top-1 -right-1 text-yellow-400 fill-yellow-400" />}
                            </div>
                            <div className="font-bold text-white text-center truncate w-full text-sm">{p.name}</div>
                            <div className="text-xs text-white/50">{i === 0 ? 'Host' : 'Ready'}</div>
                        </div>
                    ))}
                    
                    {/* Empty Slots */}
                    {Array.from({length: 6 - lobbyPlayers.length}).map((_, i) => (
                         <div key={`empty-${i}`} className="bg-white/5 rounded-xl p-4 flex flex-col items-center justify-center border border-white/5 border-dashed opacity-50">
                            <div className="w-12 h-12 md:w-16 md:w-16 rounded-full bg-white/10 mb-2 flex items-center justify-center">
                                <Users size={20} className="opacity-30" />
                            </div>
                            <div className="text-sm text-white/30 font-medium">Empty</div>
                         </div>
                    ))}
                </div>

                {/* Actions */}
                <div className="flex justify-between items-center bg-black/20 p-4 rounded-xl">
                    <div className="text-sm text-white/60 flex flex-col gap-1">
                        <div>{lobbyPlayers.length}/6 Players (Min 2)</div>
                        {isHost && (
                             <div className="flex items-center gap-2 mt-1">
                                <span className="uppercase font-bold text-xs opacity-70">Peak Cards:</span>
                                <div className="flex items-center gap-1">
                                    <button onClick={() => setSelectedMaxCards(Math.max(1, selectedMaxCards - 1))} className="bg-white/10 rounded px-1 hover:bg-white/20"><Minus size={10}/></button>
                                    <span className="font-mono font-bold text-white">{Math.min(selectedMaxCards, maxPossibleCardsLobby)}</span>
                                    <button onClick={() => setSelectedMaxCards(Math.min(maxPossibleCardsLobby, selectedMaxCards + 1))} className="bg-white/10 rounded px-1 hover:bg-white/20"><Plus size={10}/></button>
                                </div>
                             </div>
                        )}
                    </div>
                    <div className="flex gap-3">
                        {isHost && (
                            <button 
                                onClick={addBotToLobby}
                                disabled={lobbyPlayers.length >= 6}
                                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-sm font-medium transition-colors"
                            >
                                + Add Bot
                            </button>
                        )}
                        {isHost ? (
                             <button 
                                onClick={startGameFromLobby}
                                disabled={lobbyPlayers.length < 2}
                                className={`px-8 py-3 rounded-xl font-bold text-lg flex items-center gap-2 transition-all
                                    ${lobbyPlayers.length >= 2 ? 'bg-green-500 hover:bg-green-600 text-white shadow-lg' : 'bg-gray-600 text-gray-400 cursor-not-allowed'}
                                `}
                            >
                                Start Game <Play size={20} fill="currentColor" />
                            </button>
                        ) : (
                            <div className="text-white/60 italic px-4 py-2">
                                Waiting for host to start...
                            </div>
                        )}
                       
                    </div>
                </div>
            </div>
        </div>
      );
  }

  // 4. GAME OVER SCREEN
  if (gameState.phase === GamePhase.GAME_OVER) {
    const winner = [...gameState.players].sort((a,b) => b.score - a.score)[0];
    return (
      <div className="min-h-screen flex items-center justify-center bg-felt-dark p-4">
        <div className="bg-white text-gray-900 p-8 rounded-xl shadow-2xl text-center max-w-lg w-full">
            <h2 className="text-3xl font-serif font-bold text-felt mb-6">Game Over!</h2>
            <div className="mb-8">
                <div className="text-6xl mb-4">🏆</div>
                <div className="text-xl font-bold">{winner.name} Wins!</div>
                <div className="text-gray-500">Score: {winner.score}</div>
            </div>
            
            <div className="space-y-2 mb-8">
                {gameState.players.sort((a,b) => b.score - a.score).map((p, i) => (
                    <div key={p.id} className="flex justify-between border-b pb-2">
                        <span className="font-medium">#{i+1} {p.name}</span>
                        <span className="font-bold">{p.score} pts</span>
                    </div>
                ))}
            </div>

            <button 
                onClick={() => setGameState(prev => ({...createInitialState(), phase: GamePhase.MENU}))}
                className="px-6 py-3 bg-felt text-white rounded-lg font-bold hover:bg-felt-dark w-full"
            >
                Back to Menu
            </button>
        </div>
      </div>
    );
  }

  // --- MAIN GAME VIEW ---
  
  const user = gameState.players.find(p => p.id === gameState.myPlayerId);
  // Fallback if user not found (shouldn't happen)
  if (!user && gameState.players.length > 0) return <div>Loading...</div>;
  if (!user) return null;

  const isMyTurn = gameState.turnIndex === gameState.myPlayerId;
  const currentCardsInRound = gameState.roundSchedule[gameState.currentRoundIndex];

  // Helper to get relative position index (0=Me, 1=Left/BottomLeft, etc...)
  const getRelativePlayerIndex = (pId: number) => {
      const myIndex = gameState.players.findIndex(p => p.id === gameState.myPlayerId);
      const targetIndex = gameState.players.findIndex(p => p.id === pId);
      return (targetIndex - myIndex + gameState.players.length) % gameState.players.length;
  };

  const getPositionStyle = (pId: number): React.CSSProperties => {
    const relIndex = getRelativePlayerIndex(pId);
    const count = gameState.players.length;
    
    // Base styles (using inline styles for complex positioning)
    const base: React.CSSProperties = { position: 'absolute', transform: 'translate(-50%, -50%)' };

    // Player 0 (Me) is always bottom center
    if (relIndex === 0) return { ...base, bottom: '-20px', left: '50%', transform: 'translate(-50%, 0)' };

    if (count === 3) {
         if (relIndex === 1) return { ...base, top: '25%', left: '15%' };
         if (relIndex === 2) return { ...base, top: '25%', right: '0%' }; // Adjusted right for 3p
    }
    
    if (count === 4) {
         if (relIndex === 1) return { ...base, top: '50%', left: '10%' };
         if (relIndex === 2) return { ...base, top: '10%', left: '50%' };
         if (relIndex === 3) return { ...base, top: '50%', right: '0%' };
    }

    if (count === 5) {
         if (relIndex === 1) return { ...base, top: '60%', left: '10%' };
         if (relIndex === 2) return { ...base, top: '20%', left: '20%' };
         if (relIndex === 3) return { ...base, top: '20%', right: '10%' };
         if (relIndex === 4) return { ...base, top: '60%', right: '0%' };
    }

    if (count === 6) {
         if (relIndex === 1) return { ...base, top: '65%', left: '10%' };
         if (relIndex === 2) return { ...base, top: '25%', left: '15%' };
         if (relIndex === 3) return { ...base, top: '10%', left: '50%' };
         if (relIndex === 4) return { ...base, top: '25%', right: '5%' };
         if (relIndex === 5) return { ...base, top: '65%', right: '0%' };
    }

    return { display: 'none' };
  };

  const getProgressRailStyle = (pId: number): React.CSSProperties => {
    const relIndex = getRelativePlayerIndex(pId);
    
    // For me (0), rail is above
    if (relIndex === 0) return { bottom: '115%', left: '50%', transform: 'translateX(-50%)' };
    
    // For Top Center (depends on count), rail is below
    // Simple heuristic: If Y < 40%, rail is below. If Y > 60%, rail is above. If Side, rail is towards center.
    
    const count = gameState.players.length;
    
    // Top Player (always index 2 in 4p, 3 in 6p, etc)
    const isTop = (count === 4 && relIndex === 2) || (count === 6 && relIndex === 3);
    if (isTop) return { top: '115%', left: '50%', transform: 'translateX(-50%)' };

    // Left Side Players -> Rail to Right
    const isLeft = (count === 3 && relIndex === 1) || 
                   (count === 4 && relIndex === 1) ||
                   (count >= 5 && (relIndex === 1 || relIndex === 2));
    if (isLeft) return { left: '115%', top: '50%', transform: 'translateY(-50%)' };

    // Right Side Players -> Rail to Left
    const isRight = (count === 3 && relIndex === 2) || 
                    (count === 4 && relIndex === 3) ||
                    (count >= 5 && (relIndex === 3 || relIndex === 4 || relIndex === 5));
    if (isRight) return { right: '115%', top: '50%', transform: 'translateY(-50%)' };

    return { display: 'none' };
  };

  return (
    <div className="min-h-screen bg-felt relative overflow-hidden flex flex-col">
        {/* TOP BAR */}
        <div className="absolute top-0 left-0 w-full p-4 flex justify-between items-start pointer-events-none z-20">
            <div className="bg-black/30 backdrop-blur-md p-2 rounded-lg text-white text-sm pointer-events-auto">
                <div className="font-bold opacity-70">ROUND</div>
                <div className="text-xl font-mono">{currentCardsInRound} Cards</div>
                <div className="text-xs opacity-50">{gameState.currentRoundIndex + 1}/{gameState.roundSchedule.length}</div>
            </div>
            
            {gameState.trumpCard && (
               <div className="bg-white text-gray-900 p-3 rounded-lg shadow-xl pointer-events-auto flex flex-col items-center">
                  <div className="text-xs text-gray-500 font-bold uppercase tracking-wider">Trump</div>
                  <CardComponent card={gameState.trumpCard} small />
               </div>
            )}
        </div>

        {/* ROUND SUMMARY MODAL */}
        {gameState.phase === GamePhase.ROUND_SUMMARY && (
             <div className="absolute inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                <div className="bg-white text-gray-900 rounded-xl p-6 max-w-2xl w-full shadow-2xl animate-in fade-in zoom-in duration-300 overflow-y-auto max-h-[90vh]">
                    <h3 className="text-2xl font-serif font-bold text-center mb-4 text-felt">Round Summary</h3>
                    
                    {/* Current Round Recap */}
                    <div className="bg-gray-50 p-4 rounded-lg mb-6 border border-gray-200">
                        <h4 className="font-bold text-gray-500 text-xs uppercase mb-2">This Round Results</h4>
                        <div className="space-y-2">
                             {gameState.players.map(p => {
                                 const pts = calculateRoundScore(p.bet!, p.tricksWon);
                                 return (
                                    <div key={p.id} className="flex justify-between items-center text-sm">
                                        <div className="flex items-center gap-2">
                                            <span className="font-medium">{p.name}</span>
                                            <span className="text-gray-400 text-xs">(Bet {p.bet}, Won {p.tricksWon})</span>
                                        </div>
                                        <div className={`font-bold ${pts >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                                            {pts > 0 ? '+' : ''}{pts}
                                        </div>
                                    </div>
                                 );
                             })}
                        </div>
                    </div>

                    {/* Scoreboard Table */}
                    <div className="overflow-x-auto mb-6">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b-2 border-gray-200">
                                    <th className="px-2 py-2 text-left bg-gray-50">Rd</th>
                                    <th className="px-2 py-2 text-center bg-gray-50">Cards</th>
                                    {gameState.players.map(p => (
                                        <th key={p.id} className="px-2 py-2 text-center font-bold text-felt bg-gray-50">{p.name}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {gameState.scoreHistory.map((history, idx) => (
                                    <tr key={idx} className="border-b border-gray-100">
                                        <td className="px-2 py-2 font-mono text-gray-400">{idx + 1}</td>
                                        <td className="px-2 py-2 text-center font-bold text-gray-700">{history.cardCount}</td>
                                        {gameState.players.map(p => {
                                            const score = history.playerScores[p.id];
                                            return (
                                                <td key={p.id} className={`px-2 py-2 text-center font-medium ${score >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                                                    {score}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                                {/* Total Row */}
                                <tr className="bg-felt/10 border-t-2 border-felt/20">
                                    <td colSpan={2} className="px-2 py-3 text-right font-bold text-felt uppercase">Total Score</td>
                                    {gameState.players.map(p => (
                                        <td key={p.id} className="px-2 py-3 text-center font-bold text-lg text-felt">
                                            {p.score}
                                        </td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    {/* Only Host or Single Player can advance round */}
                    {(gameState.myPlayerId === 0 || gameState.roomCode === null) && (
                        <button 
                            onClick={nextRound}
                            className="w-full py-3 bg-felt text-white rounded-lg font-bold hover:bg-felt-dark flex items-center justify-center gap-2"
                        >
                            {gameState.currentRoundIndex + 1 >= gameState.roundSchedule.length ? 'Finish Game' : 'Next Round'} <CheckCircle size={18} />
                        </button>
                    )}
                     {(gameState.myPlayerId !== 0 && gameState.roomCode !== null) && (
                        <div className="text-center text-gray-500 italic">Waiting for host...</div>
                    )}
                </div>
             </div>
        )}

        {/* TABLE AREA */}
        <div className="flex-grow relative mt-16 mb-32 mx-4">
            
            {/* TRICK AREA (CENTER) */}
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-64 h-64 flex items-center justify-center">
                 {gameState.trick.map((t, i) => {
                    const isWinner = gameState.winnerId === t.playerId;
                    const isLead = i === 0;
                    // Calculate rotation based on total players
                    const degreesPerPlayer = 360 / gameState.players.length;
                    // We need to map playerId to its relative seat to determine rotation
                    const relIndex = getRelativePlayerIndex(t.playerId);
                    // 0 (Me) is at bottom (0 deg or 180 deg? CSS rotate starts from top usually)
                    // Let's just stack them slightly rotated or random for a messy pile feel, 
                    // OR use precise rotation based on seat.
                    // Seat rotation:
                    // Me (0) -> 0 deg
                    // Left (1) -> 60 deg...
                    const rotation = relIndex * degreesPerPlayer;
                    
                    return (
                        <div 
                            key={t.card.id}
                            className={`absolute transition-all duration-500 ${isWinner ? 'z-50 scale-110 drop-shadow-[0_0_15px_rgba(255,215,0,0.8)]' : ''}`}
                            style={{
                                // Using semi-random rotation for the pile effect, or structured
                                transform: `rotate(${rotation}deg) translateY(${isWinner ? '-30px' : '-40px'})`,
                                zIndex: isWinner ? 50 : i
                            }}
                        >
                            <CardComponent card={t.card} />
                            
                            {/* Player Name Label */}
                            <div className="text-xs text-center bg-black/50 text-white rounded px-1 mt-1 transform" style={{ transform: `rotate(${-rotation}deg)` }}>
                                {gameState.players.find(p => p.id === t.playerId)?.name}
                            </div>

                            {/* Badges */}
                            {isLead && !isWinner && (
                                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-500 text-white text-xs font-bold px-2 rounded-full shadow border border-white" style={{ transform: `rotate(${-rotation}deg)` }}>
                                    LEAD
                                </div>
                            )}
                            {isWinner && (
                                <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-yellow-400 text-black text-xs font-bold px-2 py-0.5 rounded-full shadow-lg border border-white flex items-center gap-1 animate-bounce" style={{ transform: `rotate(${-rotation}deg)` }}>
                                    <Crown size={12} /> WINNER
                                </div>
                            )}
                        </div>
                    );
                 })}
                 
                 {gameState.trick.length === 0 && gameState.phase === GamePhase.PLAYING && (
                     <div className="text-white/20 font-serif text-4xl font-bold animate-pulse text-center">
                        {gameState.players[gameState.turnIndex]?.id === gameState.myPlayerId ? "Your Turn" : `${gameState.players[gameState.turnIndex]?.name}'s Turn`}
                     </div>
                 )}
            </div>

            {/* PLAYERS */}
            {gameState.players.map((p) => {
                const totalSlots = p.bet !== null ? Math.max(p.bet, p.tricksWon) : 0;
                
                return (
                <div key={p.id} className="flex flex-col items-center gap-2 transition-all duration-500" style={getPositionStyle(p.id)}>
                    
                    {/* AVATAR */}
                    <div className={`
                        relative flex flex-col items-center z-10
                        ${gameState.turnIndex === p.id ? 'ring-4 ring-yellow-400 rounded-full scale-110' : ''}
                        ${gameState.winnerId === p.id ? 'ring-4 ring-green-400 scale-110' : ''}
                        transition-all
                    `}>
                        <img src={p.avatarSeed} alt={p.name} className="w-12 h-12 md:w-16 md:h-16 rounded-full bg-gray-200 border-2 border-white shadow-lg" />
                        <div className="absolute -bottom-2 bg-white text-gray-900 text-xs font-bold px-2 py-0.5 rounded-full shadow border border-gray-300 whitespace-nowrap">
                            {p.id === gameState.myPlayerId ? 'You' : p.name}
                        </div>
                        
                        {/* PROGRESS RAIL (BET + WINS) - "IN FRONT" */}
                        {p.bet !== null && (
                            <div 
                                className="absolute flex items-center justify-center z-20 filter drop-shadow-md bg-black/20 rounded-lg p-1"
                                style={getProgressRailStyle(p.id)}
                            >
                                {p.bet === 0 && p.tricksWon === 0 && (
                                    <div className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">0</div>
                                )}
                                
                                {Array.from({ length: totalSlots }).map((_, idx) => {
                                    const hasCoin = idx < (p.bet || 0);
                                    const hasPile = idx < p.tricksWon;
                                    
                                    return (
                                        <ProgressSlot 
                                            key={idx} 
                                            index={idx} 
                                            hasCoin={hasCoin} 
                                            hasPile={hasPile} 
                                        />
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    
                    {/* LAST ACTION BUBBLE */}
                    {p.lastAction && (
                        <div className="bg-black/60 text-white text-xs px-2 py-1 rounded animate-bounce z-20 whitespace-nowrap">
                            {p.lastAction}
                        </div>
                    )}

                    {/* OPPONENT HAND (BACKS) */}
                    {p.id !== gameState.myPlayerId && (
                        <div className="flex -space-x-8 mt-2">
                             {p.hand.map((c, idx) => (
                                 <div key={idx} style={{ transform: `rotate(${(idx - p.hand.length/2) * 5}deg)`}}>
                                    <CardComponent card={c} small hidden />
                                 </div>
                             ))}
                        </div>
                    )}
                </div>
            )})}
        </div>

        {/* BOTTOM CONTROLS (USER) */}
        <div className="absolute bottom-0 left-0 w-full bg-gradient-to-t from-black/80 to-transparent pt-12 pb-6 px-4">
             <div className="max-w-4xl mx-auto">
                 
                 {/* USER HAND */}
                 <div className="flex justify-center -space-x-8 md:-space-x-12 mb-6 overflow-x-visible py-4">
                     {user.hand.map((card, idx) => {
                         const playable = isMyTurn && gameState.phase === GamePhase.PLAYING && getPlayableCards(user.hand, gameState.leadSuit).includes(card);
                         return (
                            <div 
                                key={card.id} 
                                className={`transform transition-transform hover:-translate-y-6 origin-bottom`}
                                style={{ 
                                    transform: `rotate(${(idx - user.hand.length/2) * 3}deg) translateY(${playable ? '-20px' : '0px'})`,
                                    zIndex: idx 
                                }}
                            >
                                <CardComponent 
                                    card={card} 
                                    selected={playable} 
                                    disabled={!isMyTurn || gameState.phase !== GamePhase.PLAYING || !playable}
                                    onClick={() => isMyTurn && gameState.phase === GamePhase.PLAYING && playable && playCard(user.id, card)}
                                />
                            </div>
                         );
                     })}
                 </div>

                 {/* ACTION BAR */}
                 <div className="flex items-center justify-between gap-4 bg-white/10 backdrop-blur-md p-4 rounded-xl border border-white/10">
                    <div className="text-white">
                        <div className="text-xs opacity-70 uppercase tracking-wider">Score</div>
                        <div className="text-2xl font-bold">{user.score}</div>
                    </div>

                    <div className="flex-grow flex justify-center">
                        {gameState.phase === GamePhase.BETTING && isMyTurn ? (
                            <div className="flex gap-2">
                                <span className="text-white font-bold mr-2 self-center">Place Bet:</span>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => placeBet(user.id, 0)}
                                        className="w-10 h-10 bg-white text-felt font-bold rounded hover:bg-red-500 hover:text-white transition-colors"
                                    >
                                        0
                                    </button>
                                    {[...Array(currentCardsInRound)].map((_, i) => (
                                        <button
                                            key={i + 1}
                                            onClick={() => placeBet(user.id, i + 1)}
                                            className="w-10 h-10 bg-white text-felt font-bold rounded hover:bg-yellow-400 hover:text-black transition-colors flex items-center justify-center relative group"
                                        >
                                            <span className="z-10">{i + 1}</span>
                                            <div className="absolute inset-0 flex items-center justify-center opacity-20 group-hover:opacity-100 transition-opacity">
                                                <GoldenChip size="sm"/>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <div className="text-white/80 font-medium italic">
                                {gameState.phase === GamePhase.BETTING ? "Waiting for others to bet..." : 
                                 gameState.phase === GamePhase.PLAYING && !isMyTurn ? `Waiting for ${gameState.players[gameState.turnIndex]?.name || 'others'}...` : 
                                 gameState.phase === GamePhase.PLAYING && isMyTurn ? "Your turn to play!" : ""}
                            </div>
                        )}
                    </div>

                    {/* GEMINI ADVISOR */}
                    <div className="relative">
                        <button
                            onClick={handleAskAI}
                            disabled={loadingAdvice || !isMyTurn}
                            className={`
                                flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all
                                ${loadingAdvice ? 'bg-gray-500 cursor-wait' : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/30'}
                                ${!isMyTurn ? 'opacity-50 grayscale' : ''}
                            `}
                        >
                            <BrainCircuit size={18} />
                            {loadingAdvice ? 'Thinking...' : 'Ask AI'}
                        </button>
                        
                        {advice && (
                            <div className="absolute bottom-full right-0 mb-4 w-64 bg-indigo-900 text-indigo-50 p-4 rounded-xl shadow-2xl text-sm border border-indigo-400 animate-in slide-in-from-bottom-2 fade-in">
                                <div className="font-bold mb-1 flex items-center gap-2">
                                    <Bot size={14} /> AI Advisor
                                </div>
                                {advice}
                                <button 
                                    onClick={() => setAdvice(null)}
                                    className="absolute top-2 right-2 text-indigo-300 hover:text-white"
                                >
                                    &times;
                                </button>
                                <div className="absolute bottom-0 right-4 translate-y-1/2 rotate-45 w-4 h-4 bg-indigo-900 border-r border-b border-indigo-400"></div>
                            </div>
                        )}
                    </div>
                 </div>
             </div>
        </div>
    </div>
  );
}