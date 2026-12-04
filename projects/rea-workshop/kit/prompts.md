# REA quest prompts (AI4U, Oct 27)

Run these inside `claude` started from your `rea-lab` folder, with the REA Chrome window open.
If the AI answers without calling REA tools (like `inspect_web_page`), add: "Use REA's tools."

## Level 6 – test drive (tonight's goal)
Use REA to connect to my Chrome at http://127.0.0.1:9222, inspect the play2048.co tab and its scripts, and explain how it decides where new tiles spawn.

Follow-up to "ship it":
Now rebuild just the tile-spawn logic as a small standalone HTML + JS file in this folder, in my own code, and explain each part.

## Quest 1 – websites
- How does this site's search bar suggest results as I type?
- What data does this weather site load, and could my app use it too?
- How is this scroll animation made? Rebuild it for my portfolio.
- Side quest: Which trackers does this site load when I visit it? Group them by company.

## Quest 2 – desktop apps (Electron)
- Understand how the command palette works in VS Code, then build one for my web app.

## Quest 3 – game mechanics (use open-source games or your own)
- Figure out how this game's jump feels so floaty, then recreate it in Godot.

## Quest 4 – the mashup (your own Mari0)
Study the jump in game A (Godot "Platformer" demo) and the enemy waves in game B (Godot "Dodge the Creeps" demo). Explain both, then combine them into one new Godot game.
(Both are MIT-licensed Godot demos: github.com/godotengine/godot-demo-projects)

## Show & tell prompt (bring one find next meeting)
Summarize what we reverse engineered today as a 5-bullet show-and-tell: the feature, how it really works, the one clever trick, what I rebuilt, and what I'd do next.
