// Starter content for "The Case of the Missing Envelope: A Gatsby Scandal".
// Copied into data/state.json the first time the server starts; after that, edit everything
// (text, images, videos, questions, answers) from the host's desk at /admin.html.
//
// The exhibits are left blank for the host to fill in. A tile media entry with `from` names a file in
// this folder that is copied into data/uploads/ when the state is seeded (images/ is not committed).

const blank = (label) => ({ label, title: '', text: '' });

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
      "Tonight, you are all detectives. You have **one hour** to uncover the mystery, expose the suspects, and discover what really happened.",
      "",
      "Only one detective will walk away with **the Grand Prize**.",
      "",
      "**Tonight, gossip is your friend. The clues are your currency. And trust is a luxury you cannot afford.**",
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
      "The detective with the highest total score claims the Grand Prize. In case of a tie, the earliest correct final submission wins.",
      "",
      "**One hour. One mystery. One winner.**",
      "",
      "Let the investigation begin!",
    ].join('\n'),
  },

  rounds: [
    {
      title: 'Behind the Glamour',
      tagline: 'Before anyone else touches the mantelpiece.',
      tiles: [
        {
          label: 'Exhibit A',
          title: 'A Photograph',
          text: '',
          media: { type: 'image', url: '/uploads/round1-receipt.jpeg', from: 'images/round1-receipt.jpeg' },
        },
        {
          label: 'Exhibit B',
          title: 'Reaction Collage',
          text: '',
          media: {
            type: 'gallery',
            items: [1, 2].map((n) => ({ type: 'image', url: `/uploads/round1-exhibitb-${n}.jpg`, from: `images/round1-exhibitb-${n}.jpg` })),
          },
        },
        {
          label: 'Exhibit C',
          title: 'A Drawing',
          text: '',
          media: { type: 'image', url: '/uploads/laptop-bag.jpeg', from: 'images/laptop-bag.jpeg' },
        },
        {
          label: 'Exhibit D',
          title: 'Urgent Texts',
          text: '',
          media: {
            type: 'gallery',
            items: [1, 2, 3].map((n) => ({ type: 'image', url: `/uploads/exhibit-d-whatsapp-${n}.png`, from: `images/exhibit-d-whatsapp-${n}.png` })),
          },
        },
        {
          label: 'Exhibit E',
          title: 'Two T-Shirts',
          text: '',
          media: {
            type: 'gallery',
            items: ['boy', 'girl'].map((s) => ({ type: 'image', url: `/uploads/tshirt-${s}.png`, from: `images/tshirt-${s}.png` })),
          },
        },
        {
          label: 'Exhibit F',
          title: 'Suspicious Texts',
          text: '',
          media: {
            type: 'gallery',
            items: [1, 2].map((n) => ({ type: 'image', url: `/uploads/exhibit-f-whatsapp-${n}.png`, from: `images/exhibit-f-whatsapp-${n}.png` })),
          },
        },
      ],
      // The two main questions open with Round I and stay open until the last round closes.
      // Their answers are settled at the reveal (edit them on the host's desk).
      questions: [
        { prompt: 'WHO HAS THE ENVELOPE?', answers: [], points: 50, main: true },
        { prompt: 'WHAT WAS THEIR MOTIVE?', answers: [], points: 50, main: true },
      ],
    },
    {
      title: 'Secrets & Scandals',
      tagline: 'Everyone had a motive. Most of them had a cocktail.',
      tiles: [
        {
          label: 'Exhibit A',
          title: 'Three Photographs',
          text: '',
          media: {
            type: 'gallery',
            items: [1, 2, 3].map((n) => ({ type: 'image', url: `/uploads/round2-exhA-${n}.jpeg`, from: `images/round2-exhA-${n}.jpeg` })),
          },
        },
        blank('Exhibit B'),
        {
          label: 'Exhibit C',
          title: 'A Photograph',
          text: '',
          media: { type: 'image', url: '/uploads/round2-exhibitc.jpeg', from: 'images/round2-exhibitc.jpeg' },
        },
        {
          label: 'Exhibit D',
          title: 'A Voicemail',
          text: '',
          media: { type: 'video', url: '/uploads/round2-exhibitd.mp4', from: 'images/round2-exhibitd.mp4' },
        },
        {
          label: 'Exhibit E',
          title: 'A Film',
          text: '',
          // images/sujit-boyorgirl.mp4, side bars cropped and compressed for phones (21 MB -> 3 MB).
          media: { type: 'video', url: '/uploads/round2-exhibite.mp4', from: 'images/round2-exhibite.mp4' },
        },
        blank('Exhibit F'),
      ],
      // Bonus questions: pick the suspects (up to 10), then a motive for each one picked.
      // The suspect list is a starting point; edit the choices and settle the answers on the host's desk.
      questions: [
        {
          id: 'whos-who',
          prompt: "Bonus Question 1 · WHO'S WHO? Identify all the suspects.",
          type: 'multi',
          options: ['Friend 1', 'Friend 2', 'Host', 'Nephew', 'Husband', 'Uncle'],
          max: 10,
          answers: [],
          points: 5,
        },
        {
          id: 'their-game',
          prompt: "Bonus Question 2 · WHAT'S THEIR GAME? Match each suspect to their potential motive.",
          type: 'match',
          source: 'whos-who',
          answers: [],
          points: 5,
        },
      ],
    },
    {
      title: 'The Truth Unmasked',
      tagline: 'Envelopes leave trails. This one left several.',
      tiles: [
        blank('Exhibit A'),
        blank('Exhibit B'),
        {
          label: 'Exhibit C',
          title: 'A Film',
          text: '',
          media: { type: 'video', url: '/uploads/round3-exhibitc.mp4', from: 'images/round3-exhibitc.mp4' },
        },
        blank('Exhibit D'),
        blank('Exhibit E'),
        blank('Exhibit F'),
      ],
      questions: [
        {
          prompt:
            'The side bet. Nobody here condones gambling, but everyone is doing it. ' +
            'The envelope holds one word: Boy or Girl? (Settled when the envelope is opened.)',
          options: ['Boy', 'Girl'],
          answers: [],
          points: 20,
        },
      ],
    },
  ],
};
