// Starter content: "The Case of Daisy's Missing Pearls".
// Loaded only when data/state.json does not exist yet. Edit freely, or manage
// everything from the host page during the party.

module.exports = {
  title: "The Case of Daisy's Missing Pearls",
  intro:
    "West Egg, summer of 1922. Midway through Mr. Gatsby's grandest soirée, Daisy Buchanan's " +
    "$350,000 string of pearls vanished from her jewel box. Solve the puzzles, follow the clues " +
    "your host releases, and unmask the thief before the last foxtrot.",
  puzzles: [
    {
      title: 'A Note Beneath the Champagne',
      prompt:
        'Pinned beneath a coupe of champagne: "JUHHQ OLJKW". Old sport, Julius would shift ' +
        'each letter back three places.',
      answers: ['green light', 'the green light'],
      points: 10,
      released: true,
    },
    {
      title: 'The Parlor Riddle',
      prompt:
        'I have keys but open no doors. I sit in the ballroom and play until dawn while ' +
        'everyone dances around me. What am I?',
      answers: ['piano', 'a piano', 'the piano'],
      points: 10,
      released: true,
    },
    {
      title: 'Where the Gin Flows',
      prompt: 'Unscramble EASY PEAKS to find where Prohibition is politely ignored.',
      answers: ['speakeasy', 'speak easy'],
      points: 10,
      released: true,
    },
    {
      title: 'The Clock in the Hall',
      prompt:
        'The party began at 9:00 PM. Gatsby made his entrance exactly 3 hours and 27 minutes ' +
        'later. The pearls vanished 45 minutes before his entrance. At what time did they ' +
        'vanish? (answer as HH:MM)',
      answers: ['11:42', '11:42 pm', '11:42pm', '2342', '23:42'],
      points: 15,
      released: false,
    },
    {
      title: 'The Guest List',
      prompt:
        'Read the first letter of each name on the butler\'s list: Jay, Owl Eyes, Rosy, ' +
        'Daisy, Ambrose, Nelly. Whose name is hidden?',
      answers: ['jordan'],
      points: 15,
      released: false,
    },
    {
      title: "J'accuse! Who Took the Pearls?",
      prompt:
        'Weigh every clue your host has released. Name the thief (first name, or first and last).',
      answers: ['jordan', 'jordan baker', 'miss baker', 'miss jordan baker'],
      points: 50,
      released: false,
    },
  ],
  clues: [
    {
      text: 'The butler glimpsed a gloved hand near the jewel box. The glove smelled of fresh-cut grass.',
      released: false,
    },
    {
      text: 'Tom Buchanan was in the library the whole evening, loudly arguing about polo ponies. Three witnesses confirm it.',
      released: false,
    },
    {
      text: "Myrtle Wilson left for the city early. Her train ticket is stamped 10:50 PM.",
      released: false,
    },
    {
      text: "A wooden golf tee was found inside Daisy's empty jewel box.",
      released: false,
    },
    {
      text: 'Nick Carraway mutters that one guest is "incurably dishonest" and was the only woman who kept her gloves on all night.',
      released: false,
    },
  ],
};
