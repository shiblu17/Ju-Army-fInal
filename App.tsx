
import React, { useState, useEffect, useCallback, useRef } from 'react';
import GameCanvas from './components/GameCanvas';
import Joystick from './components/Joystick';
import CharacterPicker from './components/CharacterPicker';
import MusicToggle from './components/MusicToggle';
import { CharacterClass, LobbyPlayer, ControlSettings, ChatMessage, Player } from './types';
import { getBattleBriefing } from './services/geminiService';
import { soundManager } from './services/soundManager';
import { NetworkManager } from './services/networkManager';
import { CHARACTER_DATA } from './constants';

const DEFAULT_CONTROLS: ControlSettings = {
    left: { x: 40, y: 40, scale: 0.85 },
    right: { x: 40, y: 40, scale: 0.85 }
};

const App: React.FC = () => {
  const [screen, setScreen] = useState<'home' | 'lobby' | 'game' | 'results'>('home');
  const [playerName, setPlayerName] = useState('Recruit');
  const [selectedClass, setSelectedClass] = useState<CharacterClass>(CharacterClass.COMMANDO);
  const [selectedSkinId, setSelectedSkinId] = useState<string>('default');
  const [briefing, setBriefing] = useState<string>('');
  const [hasStartedMusic, setHasStartedMusic] = useState(false);
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [timeLimit, setTimeLimit] = useState(2);
  const [finalPlayers, setFinalPlayers] = useState<Player[]>([]);
  
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [currentChatInput, setCurrentChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [isEditingControls, setIsEditingControls] = useState(false);
  const [controlSettings, setControlSettings] = useState<ControlSettings>(() => {
      const saved = localStorage.getItem('ju_army_controls');
      return saved ? JSON.parse(saved) : DEFAULT_CONTROLS;
  });

  const [isMultiplayer, setIsMultiplayer] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [inputRoomId, setInputRoomId] = useState('');
  const netManagerRef = useRef<NetworkManager | null>(null);

  const [inputs, setInputs] = useState({
    move: { x: 0, y: 0, active: false },
    aim: { x: 0, y: 0, active: false }
  });

  const prevLobbyCountRef = useRef<number>(0);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    if (screen !== 'lobby') {
      prevLobbyCountRef.current = 0;
      return;
    }
    if (lobbyPlayers.length > prevLobbyCountRef.current && prevLobbyCountRef.current !== 0) {
      soundManager.playJoinSound();
    } else if (lobbyPlayers.length < prevLobbyCountRef.current) {
      soundManager.playLeaveSound();
    }
    prevLobbyCountRef.current = lobbyPlayers.length;
  }, [lobbyPlayers.length, screen]);

  useEffect(() => {
    if (screen !== 'lobby' || !netManagerRef.current) return;
    const net = netManagerRef.current;

    net.setOnDisconnect((connId) => {
      if (isHost) {
        setLobbyPlayers(prev => {
          const updated = prev.filter(p => p.id !== connId);
          net.broadcast({ type: 'LOBBY_UPDATE', payload: updated });
          return updated;
        });
      }
    });

    net.setOnMessage((msg, connId) => {
      if (isHost) {
        if (msg.type === 'JOIN') {
          const newPlayer: LobbyPlayer = { id: connId, name: msg.payload.name, class: msg.payload.class, skinId: msg.payload.skinId };
          setLobbyPlayers(prev => {
            const updated = [...prev.filter(p => p.id !== connId), newPlayer];
            net.broadcast({ type: 'LOBBY_UPDATE', payload: updated });
            return updated;
          });
        } else if (msg.type === 'PLAYER_SYNC') {
          setLobbyPlayers(prev => {
            const updated = prev.map(p => p.id === connId ? { ...p, ...msg.payload } : p);
            net.broadcast({ type: 'LOBBY_UPDATE', payload: updated });
            return updated;
          });
        } else if (msg.type === 'CHAT_MESSAGE') {
          setChatMessages(prev => [...prev, msg.payload]);
          net.broadcast(msg);
        }
      } else {
        if (msg.type === 'LOBBY_UPDATE') {
          setLobbyPlayers(msg.payload);
        } else if (msg.type === 'START_GAME') {
          handleStartGameConfirmed(msg.payload.timeLimit);
        } else if (msg.type === 'CHAT_MESSAGE') {
          setChatMessages(prev => [...prev, msg.payload]);
        }
      }
    });

    if (isHost) {
      setLobbyPlayers([{ id: 'host', name: playerName, class: selectedClass, skinId: selectedSkinId }]);
    }
  }, [screen, isHost, playerName]);

  useEffect(() => {
    if (screen !== 'lobby' || !netManagerRef.current) return;
    if (isHost) {
      setLobbyPlayers(prev => {
        const updated = prev.map(p => p.id === 'host' ? { ...p, class: selectedClass, skinId: selectedSkinId } : p);
        netManagerRef.current?.broadcast({ type: 'LOBBY_UPDATE', payload: updated });
        return updated;
      });
    } else {
      netManagerRef.current.sendToHost({ type: 'PLAYER_SYNC', payload: { name: playerName, class: selectedClass, skinId: selectedSkinId } });
    }
  }, [selectedClass, selectedSkinId, screen]);

  const initMusic = () => {
    if (!hasStartedMusic) {
      soundManager.startMusic('menu');
      setHasStartedMusic(true);
    }
  };

  const saveControls = () => {
      localStorage.setItem('ju_army_controls', JSON.stringify(controlSettings));
      setIsEditingControls(false);
  };

  const resetControls = () => {
      setControlSettings(DEFAULT_CONTROLS);
  };

  const handleStartSolo = () => {
    initMusic();
    setIsMultiplayer(false);
    setScreen('lobby');
    setLobbyPlayers([{ id: 'local', name: playerName, class: selectedClass, skinId: selectedSkinId }]);
  };

  const handleCreateRoom = () => {
    initMusic();
    setIsMultiplayer(true);
    setIsHost(true);
    netManagerRef.current = new NetworkManager((id) => {
      setRoomId(id);
      setScreen('lobby');
    });
  };

  const handleJoinRoom = () => {
    if (!inputRoomId) return alert('Enter Room ID');
    initMusic();
    setIsMultiplayer(true);
    setIsHost(false);
    netManagerRef.current = new NetworkManager(() => {
      netManagerRef.current?.connectToHost(inputRoomId);
      setRoomId(inputRoomId);
      setScreen('lobby');
    });
  };

  const handleStartGameRequest = () => {
    if (isHost && lobbyPlayers.length >= 2) {
      netManagerRef.current?.broadcast({ type: 'START_GAME', payload: { timeLimit } });
      handleStartGameConfirmed(timeLimit);
    } else if (!isMultiplayer) {
      handleStartGameConfirmed(timeLimit);
    }
  };

  const handleStartGameConfirmed = useCallback(async (selectedTime: number) => {
    initMusic();
    soundManager.startMusic('battle');
    setScreen('game');
    setTimeLimit(selectedTime);
    const b = await getBattleBriefing(selectedClass);
    setBriefing(b);
    setTimeout(() => setBriefing(''), 5000);
  }, [selectedClass]);

  const onGameOver = (players: Player[]) => {
    soundManager.startMusic('menu');
    setFinalPlayers([...players].sort((a, b) => b.score - a.score));
    setScreen('results');
  };

  const quitToMenu = () => {
    soundManager.startMusic('menu');
    setScreen('home');
    window.location.reload();
  };

  const handleSendChat = () => {
    if (!currentChatInput.trim() || !netManagerRef.current) return;
    const msg: ChatMessage = {
      id: Math.random().toString(36).substr(2, 9),
      sender: playerName,
      text: currentChatInput.trim()
    };
    
    if (isHost) {
      setChatMessages(prev => [...prev, msg]);
      netManagerRef.current.broadcast({ type: 'CHAT_MESSAGE', payload: msg });
    } else {
      netManagerRef.current.sendToHost({ type: 'CHAT_MESSAGE', payload: msg });
    }
    setCurrentChatInput('');
  };

  const handleMove = (data: { x: number; y: number; active: boolean }) => {
    setInputs(prev => ({ ...prev, move: data }));
  };

  const handleAim = (data: { x: number; y: number; active: boolean }) => {
    setInputs(prev => ({ ...prev, aim: data }));
  };

  const handleClassChange = (cls: CharacterClass) => {
    setSelectedClass(cls);
    setSelectedSkinId('default');
  };

  const canDeploy = !isMultiplayer || (isHost && lobbyPlayers.length >= 2);

  const handleDrag = (side: 'left' | 'right', e: React.TouchEvent | React.MouseEvent) => {
      if (!isEditingControls) return;
      const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
      const screenWidth = window.innerWidth;
      const screenHeight = window.innerHeight;

      setControlSettings(prev => {
          const newSettings = { ...prev };
          if (side === 'left') {
              newSettings.left = { 
                  ...prev.left, 
                  x: Math.max(0, Math.min(clientX - (55 * prev.left.scale), screenWidth / 2 - 60)), 
                  y: Math.max(0, Math.min(screenHeight - clientY - (55 * prev.left.scale), screenHeight - 60))
              };
          } else {
              newSettings.right = { 
                  ...prev.right, 
                  x: Math.max(0, Math.min(screenWidth - clientX - (55 * prev.right.scale), screenWidth / 2 - 60)), 
                  y: Math.max(0, Math.min(screenHeight - clientY - (55 * prev.right.scale), screenHeight - 60))
              };
          }
          return newSettings;
      });
  };

  return (
    <div className="fixed inset-0 bg-slate-950 text-white font-sans overflow-hidden select-none touch-none" onClick={initMusic}>
      
      {/* Persistent Nav Bar */}
      <div className="absolute top-0 left-0 right-0 z-[100] flex justify-between items-center px-4 pt-2 sm:pt-4 pointer-events-none" style={{ paddingLeft: 'max(1rem, env(safe-area-inset-left))', paddingRight: 'max(1rem, env(safe-area-inset-right))' }}>
          <div className="flex gap-2 pointer-events-auto">
            {screen !== 'home' && screen !== 'results' && !isEditingControls && (
                <button 
                    onClick={() => screen === 'game' ? quitToMenu() : setScreen('home')}
                    className="p-1.5 bg-slate-900/90 hover:bg-slate-800 rounded-lg border border-slate-700 transition-all text-slate-300 backdrop-blur-md shadow-xl active:scale-90"
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
                    </svg>
                </button>
            )}
            {!isEditingControls && screen !== 'results' && <MusicToggle />}
          </div>
          
          {screen !== 'game' && screen !== 'results' && !isEditingControls && (
              <button 
                  onClick={() => setIsEditingControls(true)}
                  className="p-1.5 pointer-events-auto bg-slate-900/90 hover:bg-slate-800 rounded-lg border border-slate-700 transition-all text-slate-300 backdrop-blur-md shadow-xl active:scale-90"
              >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
              </button>
          )}
      </div>

      {isEditingControls && (
          <div className="fixed inset-0 z-[200] bg-slate-950/90 backdrop-blur-xl flex flex-col items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-700 p-5 rounded-3xl shadow-2xl flex flex-col gap-5 w-full max-w-sm">
                  <h2 className="text-base font-black uppercase italic text-blue-400 text-center tracking-tighter">Control Hub</h2>
                  <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[9px] font-black uppercase text-slate-500">
                            <span>Movement Stick</span>
                            <span>{Math.round(controlSettings.left.scale * 100)}%</span>
                        </div>
                        <input type="range" min="0.6" max="1.5" step="0.05" value={controlSettings.left.scale} onChange={(e) => setControlSettings(prev => ({...prev, left: {...prev.left, scale: parseFloat(e.target.value)}}))} className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[9px] font-black uppercase text-slate-500">
                            <span>Firing Stick</span>
                            <span>{Math.round(controlSettings.right.scale * 100)}%</span>
                        </div>
                        <input type="range" min="0.6" max="1.5" step="0.05" value={controlSettings.right.scale} onChange={(e) => setControlSettings(prev => ({...prev, right: {...prev.right, scale: parseFloat(e.target.value)}}))} className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-red-500" />
                      </div>
                  </div>
                  <div className="flex gap-2">
                      <button onClick={resetControls} className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-750 rounded-xl font-black uppercase text-[10px] transition-colors">Default</button>
                      <button onClick={saveControls} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-500 rounded-xl font-black uppercase text-[10px] shadow-lg shadow-blue-600/30 transition-colors">Apply</button>
                  </div>
              </div>
              <div className="fixed inset-0 pointer-events-none">
                  <Joystick side="left" config={controlSettings.left} onMove={() => {}} isEditing={true} />
                  <Joystick side="right" config={controlSettings.right} onMove={() => {}} isEditing={true} />
              </div>
          </div>
      )}

      {screen === 'home' && !isEditingControls && (
        <div className="h-full w-full flex flex-col items-center justify-center p-4 gap-4 animate-in fade-in zoom-in-95 duration-700 overflow-y-auto relative" style={{ paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}>
            <div className="text-center">
                <h1 className="text-6xl sm:text-7xl md:text-8xl font-black italic text-transparent bg-clip-text bg-gradient-to-br from-blue-400 via-indigo-500 to-purple-600 tracking-tighter uppercase leading-[0.8] drop-shadow-[0_5px_5px_rgba(0,0,0,0.5)] mb-1">
                    JU ARMY
                </h1>
                <p className="text-slate-500 font-black uppercase tracking-[0.5em] text-[8px] sm:text-[10px]">Tactical Combat Arena</p>
            </div>

            <div className="w-full max-w-[260px] flex flex-col gap-2.5 bg-slate-900/40 p-4 rounded-3xl border border-white/5 backdrop-blur-xl shadow-2xl">
                <div className="space-y-0.5">
                    <label className="text-[8px] font-black uppercase text-slate-600 ml-1 tracking-widest">Codename</label>
                    <input 
                        type="text"
                        value={playerName}
                        maxLength={12}
                        onChange={(e) => setPlayerName(e.target.value)}
                        className="w-full bg-slate-950/80 border border-slate-800 px-3 py-2 rounded-xl focus:border-blue-500/50 outline-none font-black text-xs text-center tracking-widest text-blue-100 uppercase"
                        placeholder="RECRUIT..."
                    />
                </div>
                
                <button onClick={handleStartSolo} className="w-full py-3 bg-slate-800/60 hover:bg-slate-750/80 rounded-xl font-black text-[10px] active:scale-95 transition-all uppercase border border-slate-700 tracking-wider">
                    Solo Ops
                </button>

                <div className="flex gap-2">
                    <button onClick={handleCreateRoom} className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 rounded-xl font-black text-[10px] shadow-lg active:scale-95 transition-all uppercase tracking-tight">
                        Host
                    </button>
                    <div className="flex-[2] flex gap-1">
                        <input 
                            type="text"
                            value={inputRoomId}
                            onChange={(e) => setInputRoomId(e.target.value)}
                            placeholder="ID..."
                            className="w-full bg-slate-950/80 border border-slate-800 p-2 rounded-xl focus:border-indigo-500 outline-none font-black text-[10px] text-center uppercase"
                        />
                        <button onClick={handleJoinRoom} className="px-3 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-black uppercase text-[10px] active:scale-95 transition-all">
                            Join
                        </button>
                    </div>
                </div>
            </div>

            <div className="absolute bottom-6 left-0 right-0 text-center pointer-events-none opacity-40">
                <p className="text-[9px] font-black uppercase text-slate-600 tracking-[0.4em]">Developed by ULBIHS</p>
            </div>
        </div>
      )}

      {screen === 'lobby' && !isEditingControls && (
        <div className="h-full w-full flex flex-col sm:flex-row p-3 pt-12 sm:pt-3 gap-3 overflow-hidden" style={{ paddingLeft: 'max(0.75rem, env(safe-area-inset-left))', paddingRight: 'max(0.75rem, env(safe-area-inset-right))', paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <div className="w-full sm:w-[200px] flex flex-col gap-2 h-[45%] sm:h-full shrink-0">
                <div className="bg-slate-900/60 p-2.5 rounded-2xl border border-white/5 flex flex-col gap-2 shadow-xl backdrop-blur-md">
                    <div className="flex justify-between items-center">
                        <div className="flex flex-col">
                            <span className="text-[7px] text-blue-400 font-black uppercase tracking-widest">Protocol</span>
                            <span className="text-xs font-mono font-black text-white">{roomId || 'TRAINING'}</span>
                        </div>
                        {isHost && (
                            <div className="flex flex-col items-end">
                                <span className="text-[7px] text-blue-400 font-black uppercase tracking-widest">Duration</span>
                                <div className="flex gap-1 mt-0.5">
                                    {[2, 5, 10].map(min => (
                                        <button 
                                            key={min}
                                            onClick={() => setTimeLimit(min)}
                                            className={`px-2 py-0.5 rounded text-[8px] font-black uppercase transition-all ${timeLimit === min ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-500'}`}
                                        >
                                            {min}M
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex-1 min-h-0 flex flex-col gap-2">
                    <div className="flex-1 min-h-0 bg-slate-900/40 rounded-2xl border border-white/5 p-2 overflow-y-auto no-scrollbar shadow-inner">
                        <h3 className="text-[8px] text-slate-500 font-black uppercase tracking-widest mb-2 flex items-center gap-1.5">
                            Squad ({lobbyPlayers.length})
                        </h3>
                        <div className="space-y-1.5">
                            {lobbyPlayers.map((player) => {
                                const config = CHARACTER_DATA[player.class];
                                const skin = config.availableSkins.find(s => s.id === player.skinId) || config.availableSkins[0];
                                return (
                                    <div key={player.id} className="flex items-center gap-2 bg-white/5 p-2 rounded-xl border border-white/5">
                                        <div className="w-5 h-5 rounded flex items-center justify-center shadow-lg" style={{ backgroundColor: config.color }}>
                                            <div className="w-1.5 h-1.5 rounded-full bg-white/40" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-black truncate text-white uppercase leading-none">{player.name}</div>
                                            <div className="text-[7px] font-bold text-slate-500 uppercase flex gap-1.5 items-center mt-0.5">
                                                <span className="truncate">{player.class}</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="h-[100px] sm:h-[130px] bg-slate-950/60 rounded-2xl border border-white/5 p-2 flex flex-col shrink-0">
                        <div className="flex-1 overflow-y-auto no-scrollbar mb-1.5 space-y-1">
                            {chatMessages.map((msg) => (
                                <div key={msg.id} className="text-[8px] leading-tight">
                                    <span className="font-black text-blue-500 uppercase mr-1">{msg.sender}:</span>
                                    <span className="text-slate-400 font-medium">{msg.text}</span>
                                </div>
                            ))}
                            <div ref={chatEndRef} />
                        </div>
                        <div className="flex gap-1 shrink-0">
                            <input 
                                type="text"
                                value={currentChatInput}
                                onChange={(e) => setCurrentChatInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                                placeholder="MESSAGE..."
                                className="flex-1 bg-slate-900/80 border border-slate-800 px-2 py-1 rounded-lg text-[9px] font-bold outline-none"
                            />
                            <button onClick={handleSendChat} className="bg-blue-600 hover:bg-blue-500 px-2 rounded-lg text-[9px] font-black uppercase">Go</button>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col gap-1.5 shrink-0">
                  <button 
                    disabled={!canDeploy} 
                    onClick={handleStartGameRequest} 
                    className={`w-full py-3 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${canDeploy ? 'bg-indigo-600 hover:bg-indigo-500 active:scale-95 shadow-lg shadow-indigo-600/20' : 'bg-slate-800 text-slate-600 cursor-not-allowed grayscale'}`}
                  >
                      Deploy
                  </button>
                </div>
            </div>

            <div className="flex-1 min-w-0 bg-slate-900/50 rounded-3xl border border-white/5 backdrop-blur-xl shadow-2xl overflow-y-auto no-scrollbar p-1">
                <CharacterPicker selectedClass={selectedClass} onSelectClass={handleClassChange} selectedSkinId={selectedSkinId} onSelectSkin={setSelectedSkinId} />
            </div>
        </div>
      )}

      {screen === 'game' && (
        <div className="absolute inset-0 bg-black">
          <GameCanvas localPlayerClass={selectedClass} localSkinId={selectedSkinId} playerName={playerName} isMultiplayer={isMultiplayer} isHost={isHost} netManager={netManagerRef.current} onGameOver={onGameOver} input={inputs} timeLimit={timeLimit} />
          <Joystick side="left" onMove={handleMove} config={controlSettings.left} />
          <Joystick side="right" onMove={handleAim} config={controlSettings.right} />
          {briefing && (
            <div className="fixed top-12 left-1/2 -translate-x-1/2 w-full max-w-xs p-3 z-50 pointer-events-none">
                <div className="bg-slate-950/90 backdrop-blur-xl px-4 py-2 rounded-xl border border-blue-500/20 text-center shadow-2xl animate-in fade-in slide-in-from-top-4 duration-700">
                    <div className="italic text-[9px] font-black text-blue-100 uppercase tracking-tight">"{briefing}"</div>
                </div>
            </div>
          )}
        </div>
      )}

      {screen === 'results' && (
        <div className="h-full w-full flex flex-col items-center justify-center p-4 bg-slate-950 animate-in fade-in duration-1000">
            <h2 className="text-3xl md:text-5xl font-black italic text-blue-400 tracking-tighter uppercase mb-4">Tactical Debrief</h2>
            <div className="w-full max-w-md bg-slate-900/40 rounded-3xl border border-white/5 p-4 backdrop-blur-xl shadow-2xl overflow-y-auto max-h-[50vh] no-scrollbar">
                <div className="space-y-2">
                    {finalPlayers.map((p, idx) => (
                        <div key={p.id} className={`flex items-center gap-3 p-3 rounded-xl border ${idx === 0 ? 'bg-blue-600/20 border-blue-500/30' : 'bg-slate-950/40 border-slate-800'}`}>
                            <div className={`w-6 h-6 rounded flex items-center justify-center font-black text-xs ${idx === 0 ? 'bg-yellow-500 text-black' : 'bg-slate-800 text-slate-500'}`}>
                                {idx + 1}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="text-xs font-black uppercase text-white truncate">{p.name} {p.name === playerName ? '(YOU)' : ''}</div>
                                <div className="text-[8px] font-bold text-slate-600 uppercase tracking-widest">{p.class}</div>
                            </div>
                            <div className="text-right">
                                <div className="text-[7px] font-black text-slate-500 uppercase tracking-widest">Kills</div>
                                <div className="text-xl font-black text-white tabular-nums">{p.score}</div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
            <button onClick={quitToMenu} className="mt-6 px-10 py-3.5 bg-blue-600 hover:bg-blue-500 rounded-xl font-black uppercase text-xs tracking-widest shadow-xl active:scale-95 transition-all">
                Return to Base
            </button>
        </div>
      )}
    </div>
  );
};

export default App;
