/**
 * A short, media-free demo storyboard used to power the landing page's live
 * animated hero. It only uses gradient + text scenes so it renders instantly
 * with the in-browser Renderer.
 */
export const DEMO_FILM = `canvas 1280x720
fps 30

scene
  duration 3.5s
  gradient #0B1026 #4F47C7
  chapter "Write"
  text "WRITE" size=24 y=0.14 color=#A79BFF bold=true
  text "Plain text. Real video." size=68 y=0.32 color=#FFFFFF bold=true
  text "No timeline, no fuss — compose scenes as text." size=28 y=0.74 color=#C3CDE4
  transition fade 0.7s

scene
  duration 3.5s
  gradient #101827 #39376A
  chapter "Validate"
  text "VALIDATE" size=24 y=0.14 color=#3BE0C0 bold=true
  text "Checked as you type." size=68 y=0.32 color=#FFFFFF bold=true
  text "Live errors and a clear outline keep you moving." size=28 y=0.74 color=#C3CDE4
  transition fade 0.7s

scene
  duration 3.5s
  gradient #10002b #5a189a
  chapter "Render"
  text "RENDER" size=24 y=0.14 color=#FFD66B bold=true
  text "Renders right here." size=68 y=0.32 color=#FFFFFF bold=true
  text "Export a video without leaving your browser." size=28 y=0.74 color=#C3CDE4
`;
