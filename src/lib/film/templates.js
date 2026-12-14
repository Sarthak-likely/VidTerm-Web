/**
 * Ready-to-edit `.film` templates. Each uses only features the in-browser
 * renderer supports (gradients, text, transitions, a few effects) so they can
 * be previewed/rendered without any media assets.
 */

export const TEMPLATES = [
  {
    id: 'youtube-intro',
    name: 'YouTube Intro',
    category: 'Creator',
    blurb: 'A punchy 3-scene opener + outro for a channel.',
    film: `canvas 1920x1080
fps 30

scene "Welcome" 4s
  gradient #0f2027 #2c5364
  text "Welcome back" size=110 color=#FFFFFF y=0.35 bold=true
  text "Subscribe for more stories" size=56 color=#B8C6DB y=0.58
  transition fade 1s

scene "Today" 3s
  gradient #1a2a6c #b21f1f
  text "Today's Story" size=120 color=#FFFFFF y=0.4 bold=true
  transition fade 0.8s

scene "Outro" 3s
  gradient #101827 #39376A
  text "Thanks for watching!" size=90 color=#FFFFFF y=0.4 bold=true
  text "See you next time" size=50 color=#A79BFF y=0.58
`,
  },
  {
    id: 'product-promo',
    name: 'Product Promo',
    category: 'Business',
    blurb: 'Announce and pitch a product in two clean scenes.',
    film: `canvas 1280x720
fps 30

scene "Reveal" 5s
  gradient #0B1026 #4F47C7
  text "Introducing" size=60 color=#A79BFF y=0.3
  text "VidTerm" size=120 color=#FFFFFF y=0.45 bold=true
  text "Write once. Watch it render." size=48 color=#C3CDE4 y=0.62
  transition fade 0.8s

scene "Features" 4s
  gradient #101827 #39376A
  text "Plain-text control" size=64 color=#FFFFFF y=0.32
  text "True-colour rendering" size=64 color=#FFFFFF y=0.47
  text "One-command export" size=64 color=#FFFFFF y=0.62
`,
  },
  {
    id: 'explainer',
    name: 'Explainer / Hook',
    category: 'Education',
    blurb: 'Problem → solution arc for a short explainer.',
    film: `canvas 1280x720
fps 30

scene "Hook" 3s
  gradient #10131f #2b3a67
  text "Ever wished editing video was this simple?" size=64 color=#FFFFFF y=0.4
  transition dissolve 1s

scene "Problem" 4s
  gradient #1a1a2e #16213e
  text "Big software. Steep curves." size=70 color=#FFFFFF y=0.35
  text "There's a better way." size=54 color=#A79BFF y=0.55
  transition fade 0.8s

scene "Solution" 5s
  gradient #0f2027 #2c5364
  text "Meet VidTerm." size=96 color=#FFFFFF y=0.35 bold=true
  text "Storyboards in plain text." size=52 color=#C3CDE4 y=0.55
`,
  },
  {
    id: 'social-teaser',
    name: 'Social Teaser',
    category: 'Social',
    blurb: 'Square 1:1 teaser for an announcement.',
    film: `canvas 1080x1080
fps 30

scene 4s
  gradient #10002b #5a189a
  text "NEW" size=130 color=#ffd66b y=0.28 bold=true
  text "Something exciting is coming" size=64 color=#FFFFFF y=0.5
  text "Stay tuned" size=44 color=#C3CDE4 y=0.68
  transition fade 0.8s

scene 2s
  gradient #5a189a #10002b
  text "Soon." size=120 color=#FFFFFF y=0.45 bold=true
`,
  },
  {
    id: 'event-announcement',
    name: 'Event Announcement',
    category: 'Events',
    blurb: 'Invite + call-to-action for an event.',
    film: `canvas 1280x720
fps 30

scene "Invite" 5s
  gradient #0b1026 #4f47c7
  text "You're invited" size=80 color=#FFFFFF y=0.32 bold=true
  text "VidTerm Demo Day · Fri 5pm" size=52 color=#C3CDE4 y=0.5
  text "Live. From your browser." size=42 color=#A79BFF y=0.65
  transition fade 1s

scene "Action" 3s
  gradient #101827 #39376A
  text "Save your seat" size=84 color=#ffd66b y=0.42 bold=true
`,
  },
  {
    id: 'outro-endcard',
    name: 'Outro / End Card',
    category: 'Creator',
    blurb: 'A final card with subscribe prompts.',
    film: `canvas 1280x720
fps 30

scene "End card" 4s
  gradient #10131f #2b3a67
  text "Thanks for watching" size=72 color=#FFFFFF y=0.36 bold=true
  text "Like · Comment · Subscribe" size=48 color=#A79BFF y=0.55
  text "VidTerm" size=40 color=#C3CDE4 y=0.7
`,
  },
  {
    id: 'section-titles',
    name: 'Section Titles',
    category: 'Utility',
    blurb: 'A crisp title card you can reuse between segments.',
    film: `canvas 1280x720
fps 30

scene "Section" 3s
  gradient #101827 #39376A
  text "PART ONE" size=54 color=#A79BFF y=0.3
  text "The Idea" size=110 color=#FFFFFF y=0.45 bold=true
  text "Chapter 1 of 3" size=40 color=#C3CDE4 y=0.62
`,
  },
];
