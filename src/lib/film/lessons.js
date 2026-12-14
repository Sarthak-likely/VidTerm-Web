/**
 * The 7 guided lessons, ported faithfully from vidterm.c LESSONS[].
 */
export const LESSONS = [
  {
    title: 'Your first storyboard',
    intro:
      'A .film script becomes a video. Start with a canvas, then describe scenes. A scene is one ' +
      'shot: inside it you paint backgrounds, titles, images, effects and audio.\n\n' +
      'Press Enter to load the example, then Render (F5) to make a video.',
    script:
      '# Lesson 1 — your first storyboard\ncanvas 960x540\n\nscene "Hello, world" 3s\n  bg #101827\n' +
      '  text "Welcome to Vidterminal" size=42\n',
  },
  {
    title: 'Scenes & timing',
    intro:
      'Each scene is a shot. Give it a duration on the scene line (2.5s) or let it fit its ' +
      'narration. canvas sets the resolution, fps the frame rate and export 720p re-encodes to a ' +
      'publish-ready size. Watch the timeline strip near the status bar grow as you add scenes.',
    script:
      '# Lesson 2 — scenes & timing\ncanvas 960x540\nfps 30\n\nscene "First shot" 2.5s\n' +
      '  gradient #101827 #39376A\n\nscene "Second shot" 2.5s\n  bg #133C45\n\n' +
      'scene "Third shot" 2.5s\n  bg #18304A\n',
  },
  {
    title: 'Text & gradients',
    intro:
      'text draws a title on the scene; gradient paints a two-colour backdrop. Positions are ' +
      'fractions of the frame (x, y), so y=0.35 is a third of the way down. Colour literals are ' +
      'previewed right in the editor.',
    script:
      '# Lesson 3 — text & gradients\ncanvas 960x540\n\nscene "Titles" 3s\n  gradient #0d1117 #39376A\n' +
      '  text "Made in the terminal" size=44 y=0.35\n  text "by you" size=22 color=#9aa7c0 y=0.55\n',
  },
  {
    title: 'Effects & transitions',
    intro:
      'effect styles the picture; transition blends a scene into the next and sits before the next ' +
      'scene starts. Open the effect catalogue (F7) for every parameter and its range.',
    script:
      '# Lesson 4 — effects & transitions\ncanvas 960x540\n\nscene "Opening" 3s\n' +
      '  gradient #441e1e #6b2b2b\n  effect vignette\n  transition fade 400ms\n\n' +
      'scene "After the cut" 3s\n  bg #1a2b3c\n  effect noise\n  transition wipe-left 400ms\n\n' +
      'scene "Final" 3s\n  bg #0f2a1d\n  effect vignette\n',
  },
  {
    title: 'Media, audio & captions',
    intro:
      'Put images, clips, audio, .srt and fonts next to your .film file (or in media/). Use ' +
      'Media… (F4) to insert them. Short clips hold their last frame; add audio=true to keep a ' +
      'video\'s sound.',
    script:
      '# Lesson 5 — media, audio & captions\ncanvas 960x540\n\nscene "Bring your media" 3s\n' +
      '  bg #101827\n  # image "media/wallpaper.png"\n  # video "media/clip.mp4" audio=true\n' +
      '  # sound "media/hit.wav" at=500ms\n  caption 500ms 2.5s "[Captions are burned or soft]"\n' +
      '  text "Press F4 to insert media" size=26\n',
  },
  {
    title: 'Narration',
    intro:
      'say turns text into speech with Supertonic (desktop only). Without a duration a narrated ' +
      'scene fits its speech; voice-fx shapes the voice. captions auto adds subtitles from it.',
    script:
      '# Lesson 6 — narration\ncanvas 960x540\ncaptions auto\nlang en\n\nscene "Hello from Vidterminal"\n' +
      '  say "A few lines of text become a narrated video."\n  transition wipe-left 300ms\n\n' +
      'scene "Bonjour !"\n  bg #273C60\n  say "Vous pouvez aussi choisir la langue." lang=fr voice=F2\n' +
      '  voice-fx fade-out duration=200ms\n',
  },
  {
    title: 'Render & share',
    intro:
      'Render (F5) produces your video while you keep editing; the status bar shows progress. ' +
      'Check (F2) jumps straight to a problem, and the scenes panel (F8) shows timings as the ' +
      'engine computes them.',
    script:
      '# Lesson 7 — render & share\ncanvas 960x540\nexport 720p\n\nscene "That\'s a wrap" 3s\n' +
      '  gradient #0d1117 #39376A\n  text "You rendered your first film" size=38\n  effect vignette\n',
  },
];
