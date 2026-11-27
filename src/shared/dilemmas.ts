/**
 * The curated dilemma bank.
 *
 * Rules for entries here:
 *  - binary, low-stakes, and answerable in a couple of seconds
 *  - no politics, no religion, no personal attacks, no NSFW, no targeted groups
 *  - both options must be *defensible*; the fun is that the room is split
 *  - prompts stay short so a card fits an inline post viewport
 *
 * The bank is rotated deterministically (`selectDailyCards`) so every UTC day
 * gets five cards, and no card repeats inside a full rotation.
 */

export type Dilemma = {
  /** Stable id — never reuse or renumber, Redis keys reference these. */
  id: string;
  /** The question shown in bold. */
  prompt: string;
  /** Short label for option A. */
  a: string;
  /** Short label for option B. */
  b: string;
  /** One-word flavour tag, shown as a small chip. */
  tag: string;
};

export const DILEMMA_BANK: readonly Dilemma[] = [
  // ---- food -------------------------------------------------------------
  { id: 'd001', prompt: 'Pineapple on pizza?', a: 'An upgrade', b: 'A crime', tag: 'Food' },
  { id: 'd002', prompt: 'Cereal goes in the bowl…', a: 'Milk first', b: 'Cereal first', tag: 'Food' },
  { id: 'd003', prompt: 'Pizza crusts are…', a: 'The best part', b: 'A dog snack', tag: 'Food' },
  { id: 'd004', prompt: 'Ketchup on eggs?', a: 'Every time', b: 'Never, thanks', tag: 'Food' },
  { id: 'd005', prompt: 'Soup is…', a: 'A whole meal', b: 'A warm side', tag: 'Food' },
  { id: 'd006', prompt: 'Cold leftover pizza?', a: 'Straight from the box', b: 'Reheat or nothing', tag: 'Food' },
  { id: 'd007', prompt: 'Your coffee order is…', a: 'Black, no notes', b: 'Mostly milk and sugar', tag: 'Food' },
  { id: 'd008', prompt: 'Sandwiches should be cut…', a: 'On the diagonal', b: 'Straight across', tag: 'Food' },
  { id: 'd009', prompt: 'A hot dog is…', a: 'A sandwich', b: 'Its own thing', tag: 'Food' },
  { id: 'd010', prompt: 'When the food is spicy, you…', a: 'Ask for more heat', b: 'Reach for the water', tag: 'Food' },
  { id: 'd011', prompt: 'Soda with ice?', a: 'Fill the glass', b: 'Skip the ice, more drink', tag: 'Food' },
  { id: 'd012', prompt: 'Chocolate of choice?', a: 'Dark and bitter', b: 'Milk and creamy', tag: 'Food' },

  // ---- tech / internet --------------------------------------------------
  { id: 'd013', prompt: 'Read receipts are…', a: 'On, always', b: 'Off, forever', tag: 'Internet' },
  { id: 'd014', prompt: 'Phone at 1%?', a: 'Hunt for a charger', b: 'Ride it out', tag: 'Internet' },
  { id: 'd015', prompt: 'Your inbox is…', a: 'At zero, thank you', b: 'A thousand unread', tag: 'Internet' },
  { id: 'd016', prompt: 'When the group chat floods memes, you…', a: 'Add three more', b: 'Mute the chat', tag: 'Internet' },
  { id: 'd017', prompt: 'A brand new phone gets…', a: 'Case and protector', b: 'Nothing at all', tag: 'Internet' },
  { id: 'd018', prompt: 'The mystery cable drawer: keep or toss?', a: 'Keep everything', b: 'Toss it all', tag: 'Internet' },
  { id: 'd019', prompt: 'Notification badges?', a: 'Clear them instantly', b: 'Let the red dots win', tag: 'Internet' },
  { id: 'd020', prompt: 'Browser tabs open right now?', a: 'Five or fewer', b: 'Forty, minimum', tag: 'Internet' },
  { id: 'd021', prompt: 'Spoilers for a new show…', a: 'Ask before posting', b: 'Fair game after a week', tag: 'Internet' },
  { id: 'd022', prompt: 'Replying to a text from three days ago…', a: 'Apologise first', b: 'Just answer it', tag: 'Internet' },
  { id: 'd023', prompt: 'Your photos are…', a: 'Sorted into albums', b: 'One endless camera roll', tag: 'Internet' },

  // ---- social -----------------------------------------------------------
  { id: 'd024', prompt: 'At a party you arrive…', a: 'First, and it is awkward', b: 'Late, and it is perfect', tag: 'Social' },
  { id: 'd025', prompt: 'The restaurant bill?', a: 'Split it evenly', b: 'Everyone pays their own', tag: 'Social' },
  { id: 'd026', prompt: "A friend's questionable haircut?", a: 'Tell them the truth', b: 'Compliment it anyway', tag: 'Social' },
  { id: 'd027', prompt: 'A wedding invitation says "no kids"…', a: 'Completely fair', b: 'A bit much', tag: 'Social' },
  { id: 'd028', prompt: '"Can I call you?" in a text…', a: 'Instant dread', b: 'Happy to talk', tag: 'Social' },
  { id: 'd029', prompt: "It's someone's birthday. You…", a: 'Call them', b: 'Send a good text', tag: 'Social' },
  { id: 'd030', prompt: 'Someone talks during the movie…', a: 'Whisper the plot back', b: 'Shush them', tag: 'Social' },
  { id: 'd031', prompt: 'Small talk in the elevator?', a: 'Chat away', b: 'Watch the floor numbers', tag: 'Social' },
  { id: 'd032', prompt: "The neighbour's music is loud at 11pm…", a: 'Knock on the door', b: 'Endure it quietly', tag: 'Social' },
  { id: 'd033', prompt: 'On a group project you are…', a: 'Take charge', b: 'Do my part quietly', tag: 'Social' },
  { id: 'd034', prompt: 'A stranger asks to borrow your phone…', a: 'Say yes, stay close', b: 'Politely decline', tag: 'Social' },

  // ---- habits -----------------------------------------------------------
  { id: 'd035', prompt: 'The snooze button is…', a: 'A daily ritual', b: 'A trap I avoid', tag: 'Life' },
  { id: 'd036', prompt: 'Making the bed?', a: 'Every single day', b: 'Why bother?', tag: 'Life' },
  { id: 'd037', prompt: 'Dishes during cooking?', a: 'Wash as you go', b: 'Face the pile later', tag: 'Life' },
  { id: 'd038', prompt: 'Laundry comes out of the dryer and…', a: 'Gets folded now', b: 'Lives in the basket', tag: 'Life' },
  { id: 'd039', prompt: 'Your gym playlist is…', a: 'The same album forever', b: 'Full shuffle chaos', tag: 'Life' },
  { id: 'd040', prompt: 'Packing for a trip happens…', a: 'The night before', b: 'Weeks in advance', tag: 'Life' },
  { id: 'd041', prompt: 'Mornings or late nights?', a: 'A morning person', b: 'A night owl', tag: 'Life' },
  { id: 'd042', prompt: 'On a plane you take…', a: 'The window seat', b: 'The aisle seat', tag: 'Life' },
  { id: 'd043', prompt: 'Driving somewhere new?', a: 'GPS from the driveway', b: 'Figure it out on the way', tag: 'Life' },
  { id: 'd044', prompt: 'Grocery shopping is…', a: 'A list, in and out', b: 'A slow wander', tag: 'Life' },
  { id: 'd045', prompt: 'Your ideal Sunday is…', a: 'Planning the whole week', b: 'Doing absolutely nothing', tag: 'Life' },
  { id: 'd046', prompt: 'A long walk means…', a: 'Headphones on', b: 'Just the world', tag: 'Life' },
  { id: 'd047', prompt: 'Houseplants in your home?', a: 'A full jungle', b: 'One brave survivor', tag: 'Life' },
  { id: 'd048', prompt: 'Your calendar is…', a: 'Colour coded', b: 'Total chaos', tag: 'Life' },

  // ---- culture / media ---------------------------------------------------
  { id: 'd049', prompt: 'Subtitles?', a: 'Always on', b: 'Never, they distract me', tag: 'Culture' },
  { id: 'd050', prompt: 'The credits start rolling and you…', a: 'Stay to the very end', b: 'Leave at the fade', tag: 'Culture' },
  { id: 'd051', prompt: 'A book you cannot finish…', a: 'Push through it', b: 'Abandon it, guilt free', tag: 'Culture' },
  { id: 'd052', prompt: 'Re-reading or rewatching?', a: 'Comfort, on repeat', b: 'Always something new', tag: 'Culture' },
  { id: 'd053', prompt: 'Audiobooks or paper?', a: 'Audio all day', b: 'Paper, always', tag: 'Culture' },
  { id: 'd054', prompt: 'During a mystery you…', a: 'Guess the twist out loud', b: 'Stay quiet and wait', tag: 'Culture' },
  { id: 'd055', prompt: 'At a live show, you are…', a: 'Front row', b: 'Where the sound is best', tag: 'Culture' },
  { id: 'd056', prompt: 'In a museum you…', a: 'Read every plaque', b: 'Walk through and vibe', tag: 'Culture' },
  { id: 'd057', prompt: 'A new board game arrives. You…', a: 'Read the manual first', b: 'Learn by playing badly', tag: 'Culture' },
  { id: 'd058', prompt: 'A great album: front to back, or one song?', a: 'Perfect, front to back', b: 'There is one great song', tag: 'Culture' },
  { id: 'd059', prompt: 'Podcast speed?', a: 'Normal speed', b: '1.5x with chores', tag: 'Culture' },

  // ---- absurd / hypothetical --------------------------------------------
  { id: 'd060', prompt: 'You can pause time. You…', a: 'Extra naps', b: 'Too risky', tag: 'What if' },
  { id: 'd061', prompt: 'You can talk to one species…', a: 'Dogs only', b: 'All of them', tag: 'What if' },
  { id: 'd062', prompt: 'Free groceries for life, or free restaurants for life?', a: 'Groceries', b: 'Restaurants', tag: 'What if' },
  { id: 'd063', prompt: 'Never wait in a line again, or never sit in traffic again?', a: 'No lines', b: 'No traffic', tag: 'What if' },
  { id: 'd064', prompt: 'Your pets learn to talk but they roast you…', a: 'Worth it', b: 'Keep them quiet', tag: 'What if' },
  { id: 'd065', prompt: 'You can fly, but only three feet off the ground…', a: 'Still flying', b: 'Keep walking', tag: 'What if' },
  { id: 'd066', prompt: 'A robot does all your chores but narrates them in your voice…', a: 'Deal', b: 'No deal', tag: 'What if' },
];

export const CARDS_PER_DAY = 5;

/** Fast lookup used when a queued community pitch replaces a bank slot. */
export function findDilemmaById(id: string): Dilemma | undefined {
  return DILEMMA_BANK.find((card) => card.id === id);
}

export const BANK_SIZE = DILEMMA_BANK.length;
