// Starter content for "The Case of the Missing Envelope: A Gatsby Scandal".
// Copied into data/state.json the first time the server starts; after that, edit everything
// (text, images, videos, questions, answers) from the host's desk at /admin.html.
//
// The exhibits are left blank for the host to fill in. A tile media entry with `from` names a file in
// this folder that is copied into data/uploads/ when the state is seeded (images/ is not committed).

const blank = (label) => ({ label, title: '', text: '' });

// The choices for "WHO HAS THE ENVELOPE?" (pick one) and the Round II "WHO'S WHO?" (pick any).
const SUSPECTS = [
  'Nisha (Friend)',
  'Gargi (Friend)',
  "Aryan (Friend's kid)",
  'Nivin (Nephew)',
  'Aarush (Nephew)',
  'Sujit (Uncle)',
  'Nisarg (Father to be)',
  'Kshitij (Uncle)',
  'Selvi (Aunt)',
  'Priya (Aunt)',
  'Mauli (Mother to be)',
  'Sumil (Friend)',
  'Rachit (Friend)',
];

module.exports = {
  caseInfo: {
    department: 'The San Diego Detective Club',
    caseNo: 'An Evening of Secrets, Suspects & Intrigue',
    title: 'The Case of the Missing Envelope: A Gatsby Scandal',
    intro: [
      "# The Incident",
      "A mysterious envelope containing a secret about the baby has vanished.",
      "",
      "There are people in this room who know more than they're letting on. A few have secrets worth keeping, motives worth questioning, and perhaps enough ambition to steal a secret just to be the first to know.",
      "",
      "# Your Mission",
      "You have **one hour** to uncover the mystery, expose the suspects, and discover what really happened.",
      "",
      "Only one detective will walk away with **the Grand Prize**.",
      "",
      "**Today, gossip is your friend. The clues are your currency. And trust is a luxury you cannot afford.**",
      "",
      "# The Investigation",
      "Three rounds. A growing trail of evidence. New revelations at every turn.",
      "",
      "Tap **Case** at the bottom of the screen to explore the rounds and examine each exhibit. Use the arrows to move between clues.",
      "",
      "# Answer the Questions",
      "As the investigation unfolds, answer the questions on the **Answers** tab and update your theories whenever you uncover something new.",
      "",
      "Your mission is to solve two things:",
      "1. **WHO HAS THE ENVELOPE?**",
      "2. **WHAT WAS THEIR MOTIVE?**",
      "",
      "You can update your answers anytime until the case closes after Round III.",
      "",
      "Keep an eye out for **bonus questions** along the way. Every point counts, and a clever detective can still climb the leaderboard!",
      "",
      "The detective with the highest total score claims the Grand Prize.",
      "",
      "**One hour. One mystery. One winner.**",
      "",
      "Let the investigation begin!",
    ].join('\n'),
  },

  rounds: [
    {
      title: 'Behind the Glamour',
      tagline: 'Hush-hush receipts, nosy wires, and loose lips.',
      tiles: [
        {
          label: 'Exhibit A',
          title: 'A Receipt, Strictly Hush-Hush',
          text: 'Who goes shopping for the baby before the envelope has even been opened?',
          media: { type: 'image', url: '/uploads/round1-receipt-boy.jpeg', from: 'images/round1-receipt-boy.jpeg' },
        },
        {
          label: 'Exhibit B',
          title: 'Blackmail by Wire',
          text: 'Somebody is awfully curious about boy or girl. "A normal amount," my foot.',
          media: { type: 'image', url: '/uploads/exhibit-f-whatsapp-1.png', from: 'images/exhibit-f-whatsapp-1.png' },
        },
        {
          label: 'Exhibit C',
          title: 'Out of the Mouths of Babes',
          text: 'The little ones hear everything at these parties, and they simply cannot keep a secret.',
          // images/round1exhibitc.mp4 made 1280 x 720 for phones.
          media: { type: 'video', url: '/uploads/round1exhibitc-web.mp4', from: 'images/round1exhibitc-web.mp4' },
        },
        {
          label: 'Exhibit D',
          title: 'Caught in the Cutting Room',
          text: 'Somebody was seen splicing the big reveal reel after hours. Whatever were they cutting, darling?',
          media: { type: 'video', url: '/uploads/gender_edit.mp4', from: 'images/gender_edit.mp4' },
        },
        {
          label: 'Exhibit E',
          title: 'A Phonograph Recording, Most Indiscreet',
          text: "Somebody's whispers were caught on the phonograph. Lean in close, and mind who's listening.",
          // images/host_cropped.mp4 made 720 x 1280 for phones (1.4 MB instead of 32 MB).
          media: { type: 'video', url: '/uploads/host_cropped-web.mp4', from: 'images/host_cropped-web.mp4' },
        },
      ],
      // The two main questions open with Round I and stay open until the last round closes.
      // Their answers are settled at the reveal (edit them on the host's desk).
      questions: [
        { prompt: 'WHO HAS THE ENVELOPE?', options: SUSPECTS, answers: [], points: 60, main: true },
        { prompt: 'WHAT WAS THEIR MOTIVE?', answers: [], points: 80, main: true, judge: 'rules' },
      ],
    },
    {
      title: 'Secrets & Scandals',
      tagline: 'Everyone had a motive. Most of them had a cocktail.',
      tiles: [
        {
          label: 'Exhibit A',
          title: 'The Man Behind the Reel',
          text: "Guess who's been burning the midnight oil over the big reveal reel? Why, the father-to-be himself, and he won't let a soul peek.",
          media: { type: 'video', url: '/uploads/husband-gender-video-editing.mp4', from: 'images/husband-gender-video-editing.mp4' },
        },
        {
          label: 'Exhibit B',
          title: 'A Sketch by a Small Hand',
          text: "Drawn by a very small artist with a very big secret. Look closely at what's tucked inside.",
          media: { type: 'image', url: '/uploads/laptop-bag.jpeg', from: 'images/laptop-bag.jpeg' },
        },
        {
          label: 'Exhibit C',
          title: 'A Swell Little Tux',
          text: 'One of our dearest friends, caught cooing over a teeny tuxedo. Shopping for somebody, are we?',
          media: {
            type: 'gallery',
            items: [1, 2, 3].map((n) => ({ type: 'image', url: `/uploads/round2-exhA-${n}.jpeg`, from: `images/round2-exhA-${n}.jpeg` })),
          },
        },
        {
          label: 'Exhibit D',
          title: 'An Envelope, Eyed Most Hungrily',
          text: 'A certain little friend was spotted toting an envelope all over the house. Curiosity killed the cat, darling.',
          media: {
            type: 'gallery',
            items: [1, 2, 3, 4].map((n) => ({ type: 'image', url: `/uploads/Aryan_envelope_${n}.jpeg`, from: `images/Aryan_envelope_${n}.jpeg` })),
          },
        },
        {
          label: 'Exhibit E',
          title: 'Wires Most Compromising',
          text: 'Somebody has the father-to-be over a barrel, and these wires are positively dripping with threats.',
          // Made by tools/make_whatsapp_exhibit.py images r2e (the host's phone, chatting with Nisarg).
          media: { type: 'image', url: '/uploads/exhibit-r2e-whatsapp-1.png', from: 'images/exhibit-r2e-whatsapp-1.png' },
        },
        {
          label: 'Exhibit F',
          title: 'A Gentleman Glued to His Telephone',
          text: "Our dear uncle hasn't looked up from that glowing gadget all evening. The society pages, or something far juicier?",
          media: { type: 'image', url: '/uploads/hihu_scrolling_blurred.jpg', from: 'images/hihu_scrolling_blurred.jpg' },
        },
      ],
      // Bonus questions: pick the suspects (any number), then a motive for each one picked.
      // Question 1: +5 per right suspect, -5 per wrong one. Question 2: 5 per right motive (written
      // answers judged by rules), plus 10 when the host loves the answers (the heart on the desk).
      // No answer is ever written here (this repository is public): the host's private answer key
      // (data/answer-key.json) is put on each party with tools/set_answers.js.
      questions: [
        {
          id: 'whos-who',
          prompt: "Bonus Question 1 · WHO'S WHO? Identify all the suspects.",
          type: 'multi',
          options: SUSPECTS,
          answers: [],
          points: 5,
          penalty: 5, // per wrong suspect
        },
        {
          id: 'their-game',
          prompt: "Bonus Question 2 · WHAT'S THEIR GAME? Match each suspect to their potential motive.",
          type: 'match',
          source: 'whos-who',
          answers: [],
          points: 5, // per right motive
          judge: 'rules',
          extra: 10,
        },
      ],
    },
    {
      title: 'The Truth Unmasked',
      questionsTitle: 'The Final Guess', // its card on the Answers page
      tagline: 'Envelopes leave trails. This one left several.',
      tiles: [
        {
          label: 'Exhibit A',
          title: 'Caught Peeking by Torchlight',
          text: "Somebody couldn't wait and held the secret up to the light. First just a hand... and then a face!",
          media: {
            type: 'gallery',
            items: ['gargi_2.jpeg', 'Gargi_3.jpeg'].map((f) => ({ type: 'image', url: `/uploads/${f}`, from: `images/${f}` })),
          },
        },
        {
          label: 'Exhibit B',
          title: 'The Father-to-Be\'s Many Faces',
          text: 'Puzzled, astonished, pleased as punch: the father-to-be has a face for every occasion. Which one is the real McCoy?',
          media: {
            type: 'gallery',
            items: ['father-to-be-expressions1.jpeg', 'father-to-be-expressions2.jpeg', 'father-to-be-expressions3.jpeg'].map((f) => ({ type: 'image', url: `/uploads/${f}`, from: `images/${f}` })),
          },
        },
        {
          label: 'Exhibit C',
          title: 'A Magician Waits in the Wings',
          text: 'A dapper little magician in his finest cape, with one last trick up his sleeve. Abracadabra, darling!',
          media: { type: 'video', url: '/uploads/NivinTheMagician.mp4', from: 'images/NivinTheMagician.mp4' },
        },
        {
          label: 'Exhibit D',
          title: 'Red-Handed, Old Sport',
          text: 'Caught in the act! Someone small is squirreling something away where nobody would think to look.',
          // images/round2-exhibitc.jpeg with the envelope wiped clean and a golden heart added, 2400 px wide.
          media: { type: 'image', url: '/uploads/round3-exhibitd-heart.jpeg', from: 'images/round3-exhibitd-heart.jpeg' },
        },
        {
          label: 'Exhibit E',
          title: 'The Voice on the Phonograph, Unmasked',
          text: 'Remember those whispers on the phonograph? The voice finally has a face, and my, my, what a face it is.',
          media: { type: 'video', url: '/uploads/host_video.mp4', from: 'images/host_video.mp4' },
        },
        {
          label: 'Exhibit F',
          title: 'The Envelope, at Long Last',
          text: 'Not every secret lives on a screen. Some are tucked away in plain sight.',
          // The same envelope as Exhibit D (plain, golden heart in the bottom-left corner) lying on the real wood from that photo.
          media: { type: 'image', url: '/uploads/round3-envelope-table.jpeg', from: 'images/round3-envelope-table.jpeg' },
        },
      ],
      questions: [
        {
          prompt: 'The side bet. Gambling is frowned upon, but everyone is doing it. Make the final guess.',
          options: ['Boy', 'Girl'],
          answers: [],
          points: 0, // a side bet: not on the leaderboard
        },
      ],
    },
  ],
};
