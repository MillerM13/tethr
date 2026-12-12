# tethr

**Live site:** https://tethr-three.vercel.app

tethr is a node-based canvas for organizing school, work and personal life. Instead of separate apps for to-do lists, notes, calendars and boards, everything lives on one zoomable canvas, and you link things together so they share the same information.

Built for CSCI 331 (Fall 2026).

## Features

- **Six node types:** checklists, notes, calendars, kanban boards, timers and quick notes
- **Linking:** link a checklist or note to a kanban board and its items become cards. Moving a card updates the original checklist, so there's one source of truth
- **Calendar:** shows every due date on the canvas, plus your own events, in month, week, day, year and upcoming views
- **Presenting:** press **P** to turn a canvas into a slideshow that flies the camera from node to node
- **Templates:** start a new canvas from a ready-made layout
- **Guided tour:** an interactive walkthrough for new users
- **Search:** **Ctrl+K** finds any node, including text inside checklists and notes
- **Tidy up, undo/redo, lock, layering, colors and dark mode**
- **Zoomed-out summary cards** so large canvases stay readable
- **Guest mode or an account:** guests save in the browser; signed-in users save to the cloud and can open their canvases on any device
- **Export, import and delete your data** from Settings

## Tech stack

| Tool | Used for |
| --- | --- |
| Next.js + React | The app |
| TypeScript | Type-checked code |
| React Flow | The canvas engine (panning, zooming, dragging) |
| Supabase | Accounts and the database |
| Vercel | Hosting and deployments |

## Running it locally

You'll need Node.js and pnpm.

```bash
pnpm install
pnpm dev
```

Then open http://localhost:3000.

To enable accounts and cloud saving, create a `.env.local` file in the project folder:

```
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

Without these, tethr still runs in guest mode and saves to the browser.

## How it works

A canvas is two lists, **nodes** and **links**, saved as JSON. When you change something, the app updates the list, React redraws the node that changed, and after a short pause the canvas is saved: to localStorage for guests, or to a Supabase `canvases` table for signed-in users. Row Level Security in the database makes sure users can only read and change their own canvases.

## Project structure

| Folder | What's in it |
| --- | --- |
| `app/` | The page, layout, font and tab icon |
| `components/` | The canvas, top bar, search, menus, presenting, tour and settings |
| `components/nodes/` | One file per node type, plus shared pieces (links, summary cards, due dates) |
| `components/ui/` | Shared pop-ups and controls (dialogs, pickers, sign-in) |
| `lib/` | Logic with no screen: saving, dates, templates, tidy, undo, camera movement |

## Deployment

The site is hosted on Vercel. Every push to `main` deploys the live site, and every other branch gets its own preview link for testing.

## Team

- **Maverick Miller:** 
- **Ethan Johnson:** 
- **Jaret Johnson:** 
