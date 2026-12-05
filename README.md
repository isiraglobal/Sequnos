# Sequnos

**Your local-first AI LinkedIn co-pilot for builders.**  
Sequnos monitors your daily Git commits, drafts authentic technical posts in your own voice using **NVIDIA NIM**, and runs safe, human-paced LinkedIn networking in a **headed Playwright browser** with a live visual cursor and thinking bubble.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Playwright](https://img.shields.io/badge/Playwright-1.51-2EAD33?logo=playwright&logoColor=white)](https://playwright.dev/)
[![NVIDIA NIM](https://img.shields.io/badge/NVIDIA-NIM-76B900?logo=nvidia&logoColor=white)](https://build.nvidia.com/)

---

## Why Sequnos?

Most LinkedIn tools are cloud SaaS bots that share your session cookies on remote servers, blast generic AI slop, and risk account bans.

**Sequnos runs 100% locally on your machine:**
- **Real work in, authentic posts out** — Scans your local Git repositories for today's commits and turns real engineering progress into concise posts.
- **Ask-Before-Posting Gate** — Nothing is ever published to your profile or company page without your explicit approval in the dashboard.
- **Zero-trust browser automation** — Uses a persistent, headed Chromium profile on your own machine (`~/.sequnos/chrome-profile`) so you can watch every click, scroll, and thought in real time.

---

## Architecture

```mermaid
flowchart LR
    Git["Local Git Repos (SEQUNOS_SCAN_DIRS)"] --> Monitor["Daily Git Work Monitor"]
    Monitor --> NIM["NVIDIA NIM API (OpenAI-compatible)"]
    KB["Account Knowledge Base (SQLite)"] --> NIM
    NIM --> Gate["Ask-Before-Posting Gate (Next.js Dashboard)"]
    Gate -->|"Approved Drafts & Replies"| Runner["Playwright Session Runner"]
    Niches["Target Niches & Daily Budgets"] --> Runner
    Runner --> Browser["Headed Chromium + Visual Cursor & Thinking Bubble"]
    Browser --> LinkedIn["LinkedIn Feed, Posts & Company Pages"]
    Runner --> DB["Local SQLite (~/.sequnos/sequnos.db)"]
    DB --> Analytics["Analytics & CSV Export"]
```

---

## Key Features

- **Daily Git Work Monitor**: Automatically scans configured local directories (`SEQUNOS_SCAN_DIRS`, defaulting to `~/Documents/Repos`) for recent Git commits across your active projects, with configurable project exclusions.
- **Ask-Before-Posting Gate**: All AI-generated posts and comment replies land in an approval queue first. Pick a post angle (*Ship Update*, *Technical Deep-Dive*, or *Lesson Learned*), regenerate or edit the copy, and approve only what you want published.
- **Headed Playwright Browser with Live Visual Cursor & Thinking Bubble**: Watch Sequnos operate in real time inside a visible Chromium window—complete with an animated cursor overlay and floating status/thinking bubble explaining each action.
- **Account Knowledge Base**: Learns your writing voice, recurring topics, and style directly from your LinkedIn profile and past posts, storing structured context in local SQLite.
- **Niche Networking**: Define target niches, keywords, and personas to guide feed engagement, thoughtful comments, and connection requests within your domain.
- **Company Page Support**: Configure linked LinkedIn Company Pages in Settings and publish approved drafts either from your personal profile or a company page.
- **Analytics & CSV Export**: Track Likes, Comments, Connections, Posts, and Session runs with a 7-day activity breakdown, top engaged authors/niches, and one-click CSV export.

---

## Quickstart

### Prerequisites

- **Node.js** 20+ (22+ recommended)
- **NVIDIA NIM API Key** (free tier available at [build.nvidia.com](https://build.nvidia.com))
- **Git** (for local repository scanning)

### 1. Clone & Install

```bash
git clone https://github.com/isiraglobal/Sequnos.git
cd Sequnos
npm install
npx playwright install chromium
```

### 2. Configure Environment

```bash
cp .env.example .env.local
```

Open `.env.local` and set your `NVIDIA_API_KEY`:

```env
NVIDIA_API_KEY=nvapi-your-key-here
NVIDIA_NIM_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
SEQUNOS_SCAN_DIRS=~/Documents/Repos
SEQUNOS_DATA_DIR=~/.sequnos
```

### 3. Start the Dashboard

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser:
1. Follow the onboarding checklist to verify your NVIDIA NIM key and Git scan directories.
2. Click **Open Browser / Login** to sign into LinkedIn inside the persistent headed Chromium window.
3. Scan your daily Git work, draft a post, approve it, and start a timed networking session.

---

## NVIDIA NIM Setup

Sequnos connects to NVIDIA NIM's OpenAI-compatible endpoint (`https://integrate.api.nvidia.com/v1`).

1. Sign in at [build.nvidia.com](https://build.nvidia.com) and generate an API key (`nvapi-...`).
2. Add `NVIDIA_API_KEY` to `.env.local`.
3. Choose any supported model in **Settings** or via `NVIDIA_NIM_MODEL`:
   - `nvidia/nemotron-3.5-lightning-30b-a3b` *(default — fast & concise)*
   - `nvidia/nemotron-3.5-super-vl-120b-a12b`
   - `mistralai/mistral-large-4-1t-a52b`
   - `google/gemma-3-12b-it`

---

## Safety & Rate Limits

Sequnos is built with conservative, local-first guardrails to protect your LinkedIn account:

- **Strict Daily Budgets** (configurable in Settings):
  - **Session Duration**: `10 minutes/day` default
  - **Likes**: `15/day` default
  - **Comments**: `4/day` default
  - **Connection Requests**: `5/day` default
  - **Comment Replies**: `6/day` default
- **Ask-Before-Posting Gate**: Original posts and replies are **never** auto-published without your explicit approval.
- **Human-Paced Execution**: Randomized delays, natural scrolling, and visible headed Chromium interactions rather than headless burst scraping.
- **Local Data & Session Isolation**: Your SQLite database (`~/.sequnos/sequnos.db`) and browser profile (`~/.sequnos/chrome-profile`) never leave your machine.

> **Disclaimer:** Automating LinkedIn actions may violate LinkedIn's Terms of Service if abused. Use conservative daily limits, keep the Ask-Before-Posting gate enabled, and monitor sessions responsibly.

---

## Roadmap

- [ ] Scheduled daily digest & desktop notifications for Git-to-post drafts
- [ ] Multi-account / multi-profile workspace switching
- [ ] Rich media & code-screenshot attachments for drafted posts
- [ ] Custom prompt templates per niche and post angle
- [ ] Docker / headless-with-VNC mode for home-lab servers

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and use our [issue templates](.github/ISSUE_TEMPLATE) for bug reports or feature requests.

## License

Released under the [MIT License](LICENSE).
