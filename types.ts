
export enum CharacterClass {
  COMMANDO = 'Commando',
  SCOUT = 'Scout',
  HEAVY = 'Heavy',
  ENGINEER = 'Engineer'
}

export interface Skin {
  id: string;
  name: string;
  colors: string[];
}

export interface PlayerStats {
  hp: number;
  maxHp: number;
  speed: number;
  jetpackFuel: number;
  maxFuel: number;
  damage: number;
}

export interface CharacterConfig {
  class: CharacterClass;
  color: string;
  stats: PlayerStats;
  abilityName: string;
  abilityDescription: string;
  weaponType: 'Rifle' | 'SMG' | 'Rocket' | 'Shotgun';
  availableSkins: Skin[];
}

export interface Point {
  x: number;
  y: number;
}

export interface JoystickConfig {
  x: number;
  y: number;
  scale: number;
}

export interface ControlSettings {
  left: JoystickConfig;
  right: JoystickConfig;
}

export interface GameEntity {
  id: string;
  pos: Point;
  vel: Point;
  radius: number;
  color: string;
}

export interface Projectile extends GameEntity {
  ownerId: string;
  damage: number;
  life: number;
}

export interface Player extends GameEntity {
  name: string;
  class: CharacterClass;
  skinId: string;
  hp: number;
  maxHp: number;
  fuel: number;
  maxFuel: number;
  isFiring: boolean;
  angle: number;
  isFlying: boolean;
  score: number;
  lastFired: number;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  class: CharacterClass;
  skinId: string;
}

export interface GameState {
  players: Player[];
  projectiles: Projectile[];
  mapWidth: number;
  mapHeight: number;
  timeRemaining: number;
}

export interface ChatMessage {
  sender: string;
  text: string;
  id: string;
}

// Network Message Types
export type NetworkMessage = 
  | { type: 'JOIN', payload: { name: string, class: CharacterClass, skinId: string } }
  | { type: 'LOBBY_UPDATE', payload: LobbyPlayer[] }
  | { type: 'PLAYER_SYNC', payload: { name: string, class: CharacterClass, skinId: string } }
  | { type: 'START_GAME', payload: { timeLimit: number } }
  | { type: 'STATE_UPDATE', payload: GameState }
  | { type: 'INPUT_UPDATE', payload: { move: Point, aim: Point, active: boolean } }
  | { type: 'CHAT_MESSAGE', payload: ChatMessage };
