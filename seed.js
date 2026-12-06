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
    caseNo: 'Case No. 1922-37',
    title: 'The Case of the Missing Envelope: A Gatsby Scandal',
    intro: [
      "# Summary of the Incident",
      "At the grandest party of the season, a sealed envelope vanished from the mantelpiece while guests looked on. Or rather, while guests were busy with the food.",
      "",
      "The envelope contains one word: Boy, or Girl. Word is that half the room has money on Boy, the other half has money on Girl, and both halves are lying about it.",
      "",
      "# You Are a Detective",
      "Every guest tonight is a detective on this case, including you. There is a bounty for cracking it, and the fastest detective takes it.",
      "",
      "# The Two Big Questions",
      "Solve the case by answering two questions:",
      "1. Whodunnit? Who took the envelope?",
      "2. What was the motive? Why did they do it?",
      "",
      "# How It Works",
      "There are three rounds. The host opens each one during the evening, and each round brings new clues, called exhibits.",
      "",
      "To see the clues: tap Case at the bottom of the screen, open a round, then tap any exhibit to see it up close. Use the arrows to move between exhibits.",
      "",
      "To answer: tap Answers at the bottom of the screen (or Submit Your Answers on any round), write your answers to the two big questions, and tap Submit.",
      "",
      "You can change your answers as often as you like until the host closes the case after Round III.",
      "",
      "# How to Win",
      "Every answer is time-stamped the moment you submit it. When the truth comes out, the detective who submitted the right answers to both questions first wins the bounty. If you answer correctly at 8:15 and later change it to something else, the 8:15 time is lost; changing it back to the right answer counts from the new time. So the winner is whoever had both answers right earliest and didn't change them afterwards.",
      "",
      "Nobody will tell you whether you're right until the big reveal. Trust your instincts, suspect everyone, and keep an eye on the dessert table.",
    ].join('\n'),
  },

  rounds: [
    {
      title: 'The Scene of the Crime',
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
        { prompt: 'Whodunnit? Who took the envelope?', answers: [], points: 50, main: true },
        { prompt: 'What was the motive? Why did they do it?', answers: [], points: 50, main: true },
      ],
    },
    {
      title: 'Persons of Interest',
      tagline: 'Everyone had a motive. Most of them had a cocktail.',
      tiles: [
        blank('Exhibit A'),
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
      questions: [],
    },
    {
      title: 'The Paper Trail',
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
