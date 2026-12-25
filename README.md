# Tropis

An open source tool that finds a product's vision, mission and strategy, then delivers finished work that serves them. It runs inside the user's own coding agent and shows the result on a web page on their own computer.

Tropis is Greek for a ship's keel, the part that stops it drifting sideways. The first two steps of the plan, the fit check and the local page, are built and not yet released.

## Try it

```sh
npm install && npm run build
node dist/cli.js demo          # a made-up company, no AI needed
```

To use it on a project, add it to Claude Code from that project's folder, then ask “Are we building the right things?”

```sh
claude mcp add tropis -- node /path/to/tropis/dist/cli.js mcp
```

## What is here

| Path | What it is |
|---|---|
| `CLAUDE.md` | How to work here. Read it first. |
| `docs/plan.md` | The full plan: product, checks, privacy, build order, launch, risks. |
| `docs/decisions.md` | What is decided, what is only proposed, and why. |
| `DESIGN.md` | The design rules. Read them before touching a screen. |
| `design/prototype.html` | A clickable prototype. Open it in a browser. |
| `design/screens/` | Pictures of the prototype, and in `built/` of the real page. |
| `src/` | The tool. `npm test` checks it. |
| `eval/` | Ten made-up companies and the measured results. |
