export const WORD_LIST = [
  'apple', 'banana', 'cat', 'dog', 'elephant', 'fish', 'guitar', 'house', 'ice cream', 'jacket',
  'kangaroo', 'lion', 'mountain', 'notebook', 'orange', 'pizza', 'queen', 'rabbit', 'sun', 'tree',
  'umbrella', 'violin', 'whale', 'xylophone', 'yacht', 'zebra', 'airplane', 'bicycle', 'car', 'door',
  'egg', 'flower', 'glasses', 'hat', 'island', 'juice', 'key', 'lamp', 'moon', 'nose',
  'ocean', 'pencil', 'quilt', 'rocket', 'star', 'train', 'unicorn', 'vase', 'window', 'yo-yo'
];

export const THEME_WORDS = {
  space: ['astronaut', 'planet', 'galaxy', 'telescope', 'alien', 'ufo', 'satellite', 'asteroid', 'comet', 'black hole', 'star', 'moon', 'rocket'],
  nature: ['waterfall', 'volcano', 'rainbow', 'forest', 'desert', 'cactus', 'mushroom', 'butterfly', 'spider', 'river', 'tree', 'flower', 'mountain', 'island', 'cloud', 'sun'],
  food: ['hamburger', 'sushi', 'taco', 'pancake', 'donut', 'broccoli', 'watermelon', 'cheese', 'cupcake', 'spaghetti', 'apple', 'banana', 'pizza', 'orange', 'egg'],
  tech: ['computer', 'laptop', 'smartphone', 'robot', 'keyboard', 'mouse', 'monitor', 'internet', 'wifi', 'server', 'database', 'coding', 'software', 'hardware', 'circuit', 'battery']
};

export const BOT_PERSONALITIES = [
  { name: 'The Critic', messages: ['I\'ve seen better...', 'Is that a potato?', 'Interesting technique.', 'Hmm, not quite.', 'Needs more detail.'] },
  { name: 'The Enthusiast', messages: ['WOW! Amazing!', 'Best drawing ever!', 'I love it!', 'So creative!', 'Keep going!'] },
  { name: 'The Fast Guesser', messages: ['I know this!', 'Too easy.', 'Got it!', 'Piece of cake.', 'Next!'] },
  { name: 'The Confused', messages: ['What is that?', 'I\'m lost...', 'Wait, what?', 'Is it a... house?', 'I give up.'] }
];

export const REPLAY_SPEED = 50; // ms per line

export const MODE_CONFIG = {
  classic: {
    roundTime: 60,
    totalRounds: 5,
    pointsMultiplier: 1,
    category: 'Standard'
  },
  theme: {
    roundTime: 80,
    totalRounds: 5,
    pointsMultiplier: 1.5,
    category: 'Standard'
  },
  speed: {
    roundTime: 20,
    totalRounds: 5,
    pointsMultiplier: 2,
    category: 'Standard'
  },
  climb: {
    roundTime: 45,
    totalRounds: 10,
    pointsMultiplier: 2.5,
    category: 'Special Events'
  }
};

export const ROUND_TIME = 60; // Default fallback
export const TOTAL_ROUNDS = 5;
export const POINTS_PER_GUESS = 100;
export const COINS_PER_GUESS = 100;

export const BRUSH_SKINS = [
  { id: 'rainbow', name: 'Rainbow Brush', cost: 900, description: 'Draw with shifting colors!', icon: '🌈' },
  { id: 'neon', name: 'Neon Glow', cost: 1200, description: 'Bright glowing lines.', icon: '✨' },
  { id: 'chalk', name: 'Chalkboard', cost: 600, description: 'Textured chalk effect.', icon: '🖍️' },
  { id: 'glow', name: 'Magic Glow', cost: 1500, description: 'Sparkling trail effect.', icon: '🪄' },
  { id: 'galaxy', name: 'Galaxy Mist', cost: 2000, description: 'Stars follow your brush!', icon: '🌌' },
  { id: 'fire', name: 'Fire Trail', cost: 1800, description: 'Leave a trail of flames.', icon: '🔥' },
  { id: 'bubble', name: 'Bubble Pop', cost: 1000, description: 'Draw with bubbly lines.', icon: '🫧' },
  { id: 'pixel', name: 'Pixel Pen', cost: 800, description: 'Retro pixelated strokes.', icon: '👾' }
];

export const UNLOCKABLE_THEMES = [
  { id: 'space', name: 'Space Explorer', cost: 1800, description: 'Unlock the Space category!' },
  { id: 'nature', name: 'Nature Lover', cost: 1800, description: 'Unlock the Nature category!' },
  { id: 'food', name: 'Foodie', cost: 1800, description: 'Unlock the Food category!' },
  { id: 'tech', name: 'Tech Master', cost: 2000, description: 'Unlock the Technology category!' }
];

export const DAILY_REWARDS = [
  { day: 1, type: 'coins', amount: 500, label: 'Welcome Gift' },
  { day: 2, type: 'powerup', id: 'hint', amount: 3, label: 'Helper' },
  { day: 3, type: 'coins', amount: 1000, label: 'Big Stash' },
  { day: 4, type: 'powerup', id: 'freeze', amount: 2, label: 'Chill out' },
  { day: 5, type: 'skin', id: 'chalk', label: 'Artistic' },
  { day: 6, type: 'coins', amount: 1500, label: 'Rich!' },
  { day: 7, type: 'powerup', id: 'reveal', amount: 5, label: 'Eagle Eye' },
  { day: 8, type: 'coins', amount: 2000, label: 'Jackpot' },
  { day: 9, type: 'powerup', id: 'magnet', amount: 3, label: 'Attractive' },
  { day: 10, type: 'skin', id: 'neon', label: 'Glow Up' },
  { day: 11, type: 'coins', amount: 3000, label: 'Fortune' },
  { day: 12, type: 'powerup', id: 'booster', amount: 2, label: 'High Stakes' },
  { day: 13, type: 'coins', amount: 5000, label: 'Mega Stash' },
  { day: 14, type: 'powerup', id: 'skip', amount: 10, label: 'Master' },
  { day: 15, type: 'powerup', id: 'all', amount: 2, label: 'Ultimate Gift' },
];

export const AVATARS = [
  "https://api.dicebear.com/7.x/avataaars/svg?seed=Felix",
  "https://api.dicebear.com/7.x/avataaars/svg?seed=Aneka",
  "https://api.dicebear.com/7.x/avataaars/svg?seed=Milo",
  "https://api.dicebear.com/7.x/avataaars/svg?seed=Luna",
  "https://api.dicebear.com/7.x/avataaars/svg?seed=Oscar",
  "https://api.dicebear.com/7.x/avataaars/svg?seed=Zoe",
  "https://api.dicebear.com/7.x/avataaars/svg?seed=Jasper",
  "https://api.dicebear.com/7.x/avataaars/svg?seed=Ruby",
  "https://api.dicebear.com/7.x/bottts/svg?seed=Buster",
  "https://api.dicebear.com/7.x/bottts/svg?seed=Coco",
  "https://api.dicebear.com/7.x/pixel-art/svg?seed=Pixel",
  "https://api.dicebear.com/7.x/pixel-art/svg?seed=Voxel",
  "https://api.dicebear.com/7.x/adventurer/svg?seed=Adventurer",
  "https://api.dicebear.com/7.x/adventurer/svg?seed=Explorer",
  "https://api.dicebear.com/7.x/big-ears/svg?seed=Ears",
  "https://api.dicebear.com/7.x/big-smile/svg?seed=Smile",
  "https://api.dicebear.com/7.x/fun-emoji/svg?seed=Cool",
  "https://api.dicebear.com/7.x/fun-emoji/svg?seed=Heart",
  "https://api.dicebear.com/7.x/lorelei/svg?seed=Lorelei",
  "https://api.dicebear.com/7.x/lorelei/svg?seed=Aria",
  "https://api.dicebear.com/7.x/notionists/svg?seed=Notion",
  "https://api.dicebear.com/7.x/notionists/svg?seed=Sketch",
  "https://api.dicebear.com/7.x/open-peeps/svg?seed=Peep",
  "https://api.dicebear.com/7.x/open-peeps/svg?seed=Person"
];

export const LEGENDARY_BUNDLES = [
  {
    id: 'legendary_starter',
    name: 'Legendary Starter Pack',
    price: 299, // $2.99
    description: 'Get 10,000 coins and the Rainbow Brush skin!',
    items: {
      coins: 10000,
      skins: ['rainbow']
    },
    icon: '💎'
  },
  {
    id: 'mega_vault',
    name: 'Mega Coin Vault',
    price: 799, // $7.99
    description: 'A massive stash of 50,000 coins!',
    items: {
      coins: 50000
    },
    icon: '💰'
  },
  {
    id: 'ultimate_artist',
    name: 'Ultimate Artist Bundle',
    price: 1099, // $10.99
    description: 'Unlock ALL themes, ALL current skins, and 10 of every power-up!',
    items: {
      themes: ['space', 'nature', 'food', 'tech'],
      skins: ['rainbow', 'neon', 'chalk', 'glow', 'galaxy', 'fire', 'bubble', 'pixel'],
      powerups: {
        freeze: 10,
        hint: 10,
        reveal: 10,
        skip: 10,
        magnet: 10,
        booster: 10,
        streak_saver: 10
      }
    },
    icon: '👑'
  },
  {
    id: 'powerup_overload',
    name: 'Power-up Overload',
    price: 999, // $9.99
    description: 'Get 20 of every single power-up and 20,000 coins!',
    items: {
      coins: 20000,
      powerups: {
        freeze: 20,
        hint: 20,
        reveal: 20,
        skip: 20,
        magnet: 20,
        booster: 20,
        streak_saver: 20
      }
    },
    icon: '⚡'
  },
  {
    id: 'collector_edition',
    name: 'Collector\'s Edition',
    price: 1999, // $19.99
    description: 'The ultimate collection: 100,000 coins, all themes, all skins, and 50 of every power-up!',
    items: {
      coins: 100000,
      themes: ['space', 'nature', 'food', 'tech'],
      skins: ['rainbow', 'neon', 'chalk', 'glow'],
      powerups: {
        freeze: 50,
        hint: 50,
        reveal: 50,
        skip: 50,
        magnet: 50,
        booster: 50,
        streak_saver: 50
      }
    },
    icon: '🏆'
  }
];
