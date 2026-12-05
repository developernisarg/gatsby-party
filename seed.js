// Starter content for "The Case of the Missing Envelope".
// Copied into data/state.json the first time the server starts; after that, edit everything
// (text, images, videos, questions, answers) from the Inspector's Desk at /admin.html.
//
// Spoilers below: the culprit and the hiding place are in the Round III answers.

const SUSPECTS = ['Tom Buchanan', 'Daisy Buchanan', 'Jordan Baker', 'Nick Carraway', 'Meyer Wolfsheim', 'Mr. Klipspringer'];

module.exports = {
  caseInfo: {
    department: 'West Egg Police Department',
    caseNo: 'Case No. 1922-37',
    title: 'The Case of the Missing Envelope',
    intro: [
      '# Summary of Incident',
      'At approximately half past ten on the evening in question, a sealed envelope was removed from the mantelpiece of this residence while two hundred guests looked on. Or rather, while two hundred guests looked at the champagne.',
      '',
      'The envelope contains one word. The Department is reliably informed that half the room has money on which word, and the other half is lying about not having money on it.',
      '',
      'The household has requested discretion. The Department has requested a stiffer drink. Neither request has been granted.',
      '',
      '# Instructions to Witnesses',
      'Evidence will be released in three rounds, as the investigation (and the bar) allows. Examine each exhibit. File your conclusions with the Department. You may amend your statement as often as your conscience permits; the Department has met your conscience and is not worried.',
      '',
      'Everyone here is a witness. Several of you are suspects. The sharpest detective in the room will be named in the morning papers. Everyone else will be named in the gossip column.',
    ].join('\n'),
  },

  rounds: [
    {
      title: 'The Scene of the Crime',
      tagline: 'Before anyone else touches the mantelpiece.',
      tiles: [
        {
          label: 'Exhibit A',
          title: 'The Mantelpiece',
          text:
            'Statement of the butler: "The envelope stood against the clock at a quarter past ten, when I refilled the ice. ' +
            'At a quarter to eleven the clock was alone. I have served this house eleven years, and that clock has never once been alone."',
        },
        {
          label: 'Exhibit B',
          title: 'What Was Left Behind',
          text:
            "In the envelope's place: one wooden golf tee, slightly chewed, and a ring on the marble that the laboratory " +
            'describes as "gin, optimistically."',
        },
        {
          label: 'Exhibit C',
          title: 'A Telegram from the Bandstand',
          text: 'Received at the precinct shortly before eleven.',
          media: { type: 'image', url: '/seed/telegram-bandleader.svg' },
        },
        {
          label: 'Exhibit D',
          title: 'The Fuse Box',
          text:
            'The fuse box in the hall was not tripped. It was switched off and on again by hand, from a height. ' +
            'The step-stool kept beside it was found unused, under a cocktail napkin, which is where most things in this house end up.',
        },
        {
          label: 'Exhibit E',
          title: 'The Carpet',
          text:
            'A faint trail of grass clippings runs from the terrace doors to the mantelpiece and back again. ' +
            'The lawn was cut this afternoon. Only a guest who came in through the garden would be wearing it.',
        },
        {
          label: 'Exhibit F',
          title: 'The Betting Book',
          text:
            'Found in the coat room: a ledger of odds on the contents of the envelope, revised four times tonight. ' +
            'The handwriting is neat, confident, and in no particular hurry to be identified.',
        },
      ],
      questions: [
        { prompt: 'At what time was the envelope taken? (HH:MM)', answers: ['10:32', '10:32 pm', '22:32'], points: 10 },
        { prompt: 'What did the thief leave on the mantelpiece?', answers: ['golf tee', 'a golf tee', 'tee', 'a tee', 'wooden golf tee', 'a wooden golf tee'], points: 10 },
      ],
    },
    {
      title: 'Persons of Interest',
      tagline: 'Everyone had a motive. Most of them had a cocktail.',
      tiles: [
        {
          label: 'Exhibit G',
          title: 'Mr. Tom Buchanan',
          text:
            'Spent the evening explaining polo to people who had not asked. Three of them confirm he was mid-explanation at 10:32. ' +
            'All three would like that time back.',
        },
        {
          label: 'Exhibit H',
          title: 'Mr. Meyer Wolfsheim',
          text:
            'Fixed the World Series of 1919. Insists he would never fix anything as small as an envelope. ' +
            'Was in the kitchen at 10:32, negotiating with the caterer over the last of the shrimp. ' +
            'Stands, by his own generous account, "a fine five foot four."',
        },
        {
          label: 'Exhibit I',
          title: 'Miss Jordan Baker',
          text:
            'Professional golfer. Five foot nine, in flats. Came in from the garden at ten, by way of the putting green. ' +
            'Spent the blackout "on the terrace, getting air." The terrace had air to spare. Nobody saw her taking any.',
        },
        {
          label: 'Exhibit J',
          title: 'Mr. Nick Carraway',
          text:
            'Inclined to reserve all judgements. Reserved his alibi too, until pressed: he was in the library with the gentleman in owl-eyed spectacles, ' +
            'who confirms it. The same gentleman also confirms that the books are real and that he is the Duke of Westphalia.',
        },
        {
          label: 'Exhibit K',
          title: 'Mr. Klipspringer',
          text:
            'Lives here, apparently. Nobody remembers inviting him. Was at the piano throughout the blackout and played the entire time, ' +
            'in the dark, from memory, which several guests found more unsettling than the theft.',
        },
        {
          label: 'Exhibit L',
          title: 'Mrs. Daisy Buchanan',
          text:
            'Describes the envelope as "the loveliest thing in the room, after the room." Was posing on the staircase for the society pages; ' +
            "the photographer's flash went off at 10:32 exactly, which is how the Department knows the time at all.",
        },
      ],
      questions: [
        { prompt: 'Which person of interest had no one to vouch for them at 10:32?', options: SUSPECTS, answers: ['Jordan Baker'], points: 15 },
        { prompt: 'Who could not have reached the fuse box unaided?', options: SUSPECTS, answers: ['Meyer Wolfsheim'], points: 15 },
      ],
    },
    {
      title: 'The Paper Trail',
      tagline: 'Envelopes leave trails. This one left several.',
      tiles: [
        {
          label: 'Exhibit M',
          title: 'The Coat Check',
          text:
            'Miss Baker checked a small handbag at 10:36 and collected it at 10:50. The attendant searched it in between, ' +
            'out of what he calls professional curiosity: one compact, two cigarettes, and a scorecard with a suspiciously low number. No envelope.',
        },
        {
          label: 'Exhibit N',
          title: 'The Piano',
          text:
            'Mr. Klipspringer reports that the B-flat below middle C has sounded "papery" since about twenty to eleven. ' +
            'He has been playing around it all night, out of professional courtesy.',
        },
        {
          label: 'Exhibit O',
          title: 'The Odds, Revised',
          text:
            'Final entry in the betting book, 10:41: every price reversed. Same neat hand as the scorecard in the handbag. ' +
            'Either the bookmaker received excellent information, or would very much like everyone to think so.',
        },
        {
          label: 'Exhibit P',
          title: 'An Anonymous Telegram',
          text: 'Delivered by a boy who was paid not to remember who paid him.',
          media: { type: 'image', url: '/seed/telegram-friend.svg' },
        },
        {
          label: 'Exhibit Q',
          title: 'The Seal',
          text:
            'Laboratory report: the wax seal is unbroken. Whoever took the envelope has either remarkable restraint ' +
            'or a strong interest in looking as if they do. The Department believes very little after ten o\'clock.',
        },
        {
          label: 'Exhibit R',
          title: 'The Tee, Examined',
          text:
            'The golf tee from the mantelpiece carries faint initials, J.B., and the tooth marks of someone who chews things while thinking. ' +
            'Miss Baker was observed chewing a cocktail stick at 10:15 and a golf pencil at 10:45.',
        },
      ],
      questions: [
        { prompt: 'Who took the envelope?', options: SUSPECTS, answers: ['Jordan Baker'], points: 25 },
        { prompt: 'Where is the envelope now?', answers: ['piano', 'the piano', 'in the piano', 'inside the piano', 'piano strings', 'under the b flat'], points: 25 },
        {
          prompt:
            'The Wager. The Department does not condone gambling, but notes that everyone is doing it. Which word is in the envelope? ' +
            '(Settled when the envelope is opened.)',
          options: ['Boy', 'Girl'],
          answers: [],
          points: 20,
        },
      ],
    },
  ],
};
