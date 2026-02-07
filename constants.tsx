
import { CharacterClass, CharacterConfig, Skin } from './types';

export const GRAVITY = 0.25;
export const FRICTION = 0.92;
export const JETPACK_THRUST = 0.6;
export const MAX_PROJECTILES = 100;

const COMMON_SKINS: Skin[] = [
  { id: 'default', name: 'Standard', colors: [] }, // Will use class default
  { id: 'desert', name: 'Desert Camo', colors: ['#d4a373', '#e9edc9', '#faedcd'] },
  { id: 'night', name: 'Night Ops', colors: ['#1a1a1a', '#333333', '#4d4d4d'] },
  { id: 'neon', name: 'Neon Strike', colors: ['#f0abfc', '#86efac', '#60a5fa'] },
];

export const CHARACTER_DATA: Record<CharacterClass, CharacterConfig> = {
  [CharacterClass.COMMANDO]: {
    class: CharacterClass.COMMANDO,
    color: '#3b82f6', // blue
    abilityName: 'Frag Grenade',
    abilityDescription: 'A balanced fighter with standard assault capabilities.',
    weaponType: 'Rifle',
    availableSkins: [
        { id: 'default', name: 'Marine', colors: ['#3b82f6', '#1e40af', '#60a5fa'] },
        ...COMMON_SKINS.slice(1)
    ],
    stats: {
      hp: 100,
      maxHp: 100,
      speed: 4,
      jetpackFuel: 100,
      maxFuel: 100,
      damage: 15
    }
  },
  [CharacterClass.SCOUT]: {
    class: CharacterClass.SCOUT,
    color: '#10b981', // green
    abilityName: 'Dash',
    abilityDescription: 'Extremely fast but fragile. Great for hit and run.',
    weaponType: 'SMG',
    availableSkins: [
        { id: 'default', name: 'Forest', colors: ['#10b981', '#064e3b', '#34d399'] },
        ...COMMON_SKINS.slice(1)
    ],
    stats: {
      hp: 70,
      maxHp: 70,
      speed: 7,
      jetpackFuel: 150,
      maxFuel: 150,
      damage: 10
    }
  },
  [CharacterClass.HEAVY]: {
    class: CharacterClass.HEAVY,
    color: '#ef4444', // red
    abilityName: 'Tank Mode',
    abilityDescription: 'No jetpack, but massive health and explosive power.',
    weaponType: 'Rocket',
    availableSkins: [
        { id: 'default', name: 'Crimson', colors: ['#ef4444', '#7f1d1d', '#f87171'] },
        ...COMMON_SKINS.slice(1)
    ],
    stats: {
      hp: 250,
      maxHp: 250,
      speed: 2,
      jetpackFuel: 0,
      maxFuel: 0,
      damage: 40
    }
  },
  [CharacterClass.ENGINEER]: {
    class: CharacterClass.ENGINEER,
    color: '#f59e0b', // amber
    abilityName: 'Deploy Turret',
    abilityDescription: 'Tactical specialist with balanced stats and utility.',
    weaponType: 'Shotgun',
    availableSkins: [
        { id: 'default', name: 'Hazmat', colors: ['#f59e0b', '#78350f', '#fbbf24'] },
        ...COMMON_SKINS.slice(1)
    ],
    stats: {
      hp: 120,
      maxHp: 120,
      speed: 3.5,
      jetpackFuel: 80,
      maxFuel: 80,
      damage: 12
    }
  }
};
