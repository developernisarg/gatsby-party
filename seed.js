// Starter content for "The Case of the Missing Envelope: A Gatsby Scandal".
// Copied into data/state.json the first time the server starts; after that, edit everything
// (text, images, videos, questions, answers) from the Inspector's Desk at /admin.html.
//
// The exhibits are left blank for the host to fill in. A tile media entry with `from` names a file in
// this folder that is copied into data/uploads/ when the state is seeded (images/ is not committed).

const blank = (label) => ({ label, title: '', text: '' });

module.exports = {
  caseInfo: {
    department: 'Fitzgerald Police Department',
    caseNo: 'Case No. 1922-37',
    title: 'The Case of the Missing Envelope: A Gatsby Scandal',
    intro: [
      '# Summary of Incident',
      'At approximately half past ten on the evening in question, a sealed envelope was removed from the mantelpiece of this residence while fifty guests looked on. Or rather, while fifty guests looked at the champagne.',
      '',
      'The envelope contains one word: Boy, or Girl. The Department is reliably informed that half the room has money on Boy, the other half has money on Girl, and both halves are lying about it.',
      '',
      'The household has requested discretion. The Department has requested a stiffer drink. Neither request has been granted.',
      '',
      '# Instructions to Witnesses',
      'Evidence will be released in three rounds, as the investigation (and the bar) allows. Examine each exhibit. File your conclusions with the Department. You may amend your statement as often as your conscience permits; the Department has met your conscience and is not worried.',
      '',
      'All fifty of you are witnesses. Several of you are suspects. The sharpest detective in the room will be named in the morning papers. The other forty-nine will be named in the gossip column.',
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
      questions: [],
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
        blank('Exhibit D'),
        blank('Exhibit E'),
        blank('Exhibit F'),
      ],
      questions: [],
    },
    {
      title: 'The Paper Trail',
      tagline: 'Envelopes leave trails. This one left several.',
      tiles: ['A', 'B', 'C', 'D', 'E', 'F'].map((x) => blank(`Exhibit ${x}`)),
      questions: [
        {
          prompt:
            'The Wager. The Department does not condone gambling, but notes that everyone is doing it. ' +
            'The envelope holds one word: Boy or Girl? (Settled when the envelope is opened.)',
          options: ['Boy', 'Girl'],
          answers: [],
          points: 20,
        },
      ],
    },
  ],
};
