/*
  TREE OF KNOWLEDGE: the only file you need to edit to grow the tree.

  - Each object in `branches` is a big limb (a topic).
  - Each object in a branch's `leaves` is a project, skill, or idea.
  - To add a project: copy one leaf, paste it under the right branch, and change the text.
  - `href` is optional. Leave it out (or set it to "") for a leaf that has no page yet.
  - `status` is optional: "live", "growing" (in progress) or "seed" (planned).
  - To add a new branch: copy a whole branch block. Pick any CSS colour for `color`.
*/
window.TREE = {
  root: {
    label: "Elias",
    title: "Elias Chi-Tovar",
    summary: "Biomedical engineering student at the University of Utah. Every branch here is something I'm learning or building.",
  },
  branches: [
    {
      id: "ai",
      label: "AI & Agents",
      color: "#2f7d5b",
      summary: "Learning to work with AI agents: reverse engineering, automation, and building tools with Claude.",
      leaves: [
        {
          label: "Reverse Engineer Anything kit",
          href: "projects/rea-workshop/",
          status: "live",
          summary: "A setup kit and quest prompts for the AI4U club workshop on REA, an MCP server that lets Claude Code inspect how websites work.",
          tags: ["MCP", "Claude Code", "PowerShell"],
        },
        {
          label: "This website",
          href: "https://github.com/thechez100/my-website",
          status: "growing",
          summary: "Plain HTML, CSS and JavaScript, built with Claude as a pair programmer and hosted free on GitHub Pages.",
          tags: ["HTML", "CSS", "JavaScript"],
        },
      ],
    },
    {
      id: "web",
      label: "Web & Browser",
      color: "#3b6fb6",
      summary: "Small tools that make the browser work the way I want.",
      leaves: [
        {
          label: "YT Quiet extension",
          href: "projects/youtube-adblock/",
          status: "live",
          summary: "A personal Chrome/Edge extension that hides, strips and skips YouTube ads in three layers.",
          tags: ["Chrome extension", "Manifest V3", "JavaScript"],
        },
        {
          label: "Typing trainer",
          href: "typing/",
          status: "live",
          summary: "An offline typing game for speed, accuracy, numbers and the odd symbols that code uses.",
          tags: ["JavaScript", "Works offline"],
        },
      ],
    },
    {
      id: "bme",
      label: "Biomedical Eng.",
      color: "#b5523b",
      summary: "My major and long-term direction: neurotechnology and better healthcare.",
      leaves: [
        {
          label: "BME at the U of U",
          status: "growing",
          summary: "Honors College, Biomedical Engineering track, expected graduation 2030.",
          tags: ["Engineering", "Calculus", "Chemistry"],
        },
        {
          label: "Neurotech",
          status: "seed",
          summary: "Where this branch is heading: devices that read and help the nervous system.",
          tags: ["Neuroengineering"],
        },
      ],
    },
    {
      id: "make",
      label: "Making",
      color: "#9a6a1f",
      summary: "Hands-on building, from welding to 3D models.",
      leaves: [
        {
          label: "Welding & cabinetry",
          status: "live",
          summary: "Years of custom cabinet work, MIG welding, framing and remodeling. Certified Entry Welding Technician.",
          tags: ["MIG welding", "Carpentry"],
        },
        {
          label: "3D design",
          status: "growing",
          summary: "Digital models in SketchUp, now learning Blender.",
          tags: ["SketchUp", "Blender"],
        },
      ],
    },
    {
      id: "lang",
      label: "Languages",
      color: "#7a4fa8",
      summary: "Spanish (native), English, Japanese (advanced, self-taught) and French (intermediate).",
      leaves: [
        { label: "Spanish", status: "live", summary: "Native speaker.", tags: ["Native"] },
        { label: "Japanese", status: "live", summary: "Advanced and self-taught.", tags: ["Advanced"] },
        { label: "French", status: "growing", summary: "Intermediate. Utah Seal of Biliteracy, 2023.", tags: ["Intermediate"] },
      ],
    },
  ],
};
