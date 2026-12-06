// Demo cases only. They are unrelated to the real game, whose answers stay in the database.
window.WWSD_DEMO_SCENARIOS = [
  {
    id: "demo_calendar",
    title: "The Calendar With No Agenda",
    time: "9:00 AM · DEMO",
    story: "A 45-minute invite arrives with no agenda and 17 optional attendees. Nobody has asked you to decide anything.",
    art: "URGENT SYNC?",
    say: [
      { text: "Ask the organizer what decision the meeting is for.", points: 500 },
      { text: "Join, listen, and quietly multitask.", points: 250 },
      { text: "Accept and prepare a presentation.", points: 0 },
      { text: "Invite the rest of the department.", points: 0 }
    ],
    think: [
      { text: "Could this have been a two-line message?", points: 500 },
      { text: "Maybe the agenda will arrive eventually.", points: 250 },
      { text: "This is the most exciting meeting of my week.", points: 0 },
      { text: "We should make this a recurring series.", points: 0 }
    ],
    real_say: "What decision are we making in this meeting?",
    real_think: "Could this have been a two-line message?",
    roast: "You survived the invitation. The meeting did not.",
    twist: "No agenda usually means no decision. He asks once, politely, and declines if the answer is a shrug."
  },
  {
    id: "demo_document",
    title: "The Living Document",
    time: "11:45 AM · DEMO",
    story: "A process document is named final_v7_revised_REALFINAL. Three people are editing it at once, and someone asks you to approve it.",
    art: "FINAL_FINAL_v7",
    say: [
      { text: "Ask for one owner and one controlled final version.", points: 500 },
      { text: "Approve the latest-looking file.", points: 0 },
      { text: "Schedule a formatting review.", points: 0 },
      { text: "Ask for a summary of what changed.", points: 250 }
    ],
    think: [
      { text: "The filename has more revisions than the process.", points: 500 },
      { text: "Maybe a new template would help.", points: 0 },
      { text: "What a healthy sign of collaboration.", points: 0 },
      { text: "I should probably check the version history.", points: 250 }
    ],
    real_say: "Who owns the final version?",
    real_think: "The filename has more revisions than the process.",
    roast: "The document is now in witness protection.",
    twist: "He won't approve a moving target. One owner, one file, then he signs."
  }
];
