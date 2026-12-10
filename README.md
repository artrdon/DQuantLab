<div align="center">

# DQuant Lab

### *Build trading algorithms with AI.*

**The open-source AI development environment for algorithmic trading.**

DQuant Lab is an AI-powered desktop environment for MetaTrader 4 and MetaTrader 5. Describe a trading idea in plain language, let an AI agent write your Expert Advisor or indicator, compile it with your own MetaTrader installation, fix errors with AI help, and backtest the strategy in the MetaTrader Strategy Tester — all in one application.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platforms](https://img.shields.io/badge/Platforms-Windows%20%7C%20macOS%20%7C%20Linux-informational)](#installation)
[![Built on](https://img.shields.io/badge/Built%20on-Code--OSS-007ACC)](https://github.com/microsoft/vscode)

**[English](README.md) · [Русский](README.ru.md) · [Srpski](README.sr.md)**

---

[What is DQuant Lab](#what-is-dquant-lab) · [Key features](#key-features) · [How it works](#how-it-works) · [Getting started](#getting-started) · [Installation](#installation) · [Supported AI models](#supported-ai-models) · [FAQ](#faq) · [Roadmap](#roadmap) · [License](#license)

</div>

---

## Screenshots

> **TODO — screenshots are not yet available in this repository.** Before publication, capture and add real screenshots of the application, for example under `assets/screenshots/`:

1. **Main application window** — the editor with the chat panel and the session welcome screen.
2. **AI-assisted MQL development** — a chat conversation where the agent creates an Expert Advisor.
3. **Compilation and error correction** — compiler diagnostics with line numbers and the agent fixing an error.
4. **Strategy testing** — the AI reporting a backtest result (trades, profit, drawdown, profit factor) in the chat.

---

## What is DQuant Lab?

DQuant Lab is a desktop app for building trading algorithms with the help of AI agents. You talk to the agent, it writes and edits code for you, compiles it with the real MetaEditor, and can test the finished Expert Advisor in the Strategy Tester.

It is built **for the MetaTrader development workflow** — not a generic AI coding assistant bolted onto a text editor:

- Every chat session is bound to **one** MetaTrader generation — MQL4 or MQL5 — so the agent never mixes the two APIs.
- Projects live **directly inside your MetaTrader** `MQL4`/`MQL5` folder, so the terminal loads your code as soon as you save it.
- The agent compiles with **your own installed MetaEditor** and reads the **real compiler errors** — it does not guess whether the code works.
- It can run **real backtests** through your terminal's Strategy Tester and report the results.

### Who is it for?

- Algorithmic traders who want to create their own Expert Advisors and indicators.
- MQL4 / MQL5 developers who want to move faster with AI assistance.
- Traders without deep programming experience who want to turn an idea into a working, testable algorithm.
- Quant enthusiasts exploring AI-assisted strategy development.

### What DQuant Lab is *not*

- It is **not** a trading signal service and does not give buy/sell recommendations.
- It is **not** an automated profit-generating system and makes no performance promises.
- It is **not** a web-based backtesting service.
- It is **not** a trading bot — it builds and tests algorithms; it does not trade on your behalf.

---

## Key features

### AI-powered MQL development

Describe your trading idea in plain language. The AI agent creates, reads and modifies MQL4 / MQL5 code — Expert Advisors, indicators and scripts — directly in the editor. Every change is shown in a review panel, and you can rewind to an earlier checkpoint if you do not like the result. Fine-tune with follow-up prompts until the algorithm does what you want.

### MQL4 and MQL5, never mixed

Each session is locked to one language: MQL4 (MetaTrader 4) or MQL5 (MetaTrader 5). The agent follows that language's official reference and checks functions against the documentation before using them, so you do not end up with invented API calls or code that silently means something else in the other platform.

### Compile and fix

Compile from inside the app: the agent runs the MetaEditor of your installed MetaTrader — natively on Windows, through Wine on Linux and macOS — returns the **real** errors and warnings with line numbers, corrects the code and compiles again until the build is clean. No external compiler setup, no copy-pasting between tools.

### Backtesting in the MetaTrader Strategy Tester

After a successful compile, ask the agent to test the strategy. It launches your terminal's Strategy Tester over the chosen symbol and period, waits for the report, and summarises the results for you: trades, net profit, drawdown and profit factor. A clean compile and a good backtest are then both visible in one conversation.

### Your preferred AI models

Choose how you want to pay for the intelligence:

- **Hosted models** — sign in with a DQuant Lab account and use models from the built-in picker.
- **Bring your own key (BYOK)** — OpenAI, Anthropic, Google Gemini, xAI or OpenRouter, stored securely on your machine.
- **Custom API** — point the app at any OpenAI-compatible endpoint (DeepSeek and many others).
- **Your own subscription** — use an existing Claude or ChatGPT plan (where the platform supports it).

The model picker remembers your last selection, and API keys are validated before they are saved.

### A complete development workspace

DQuant Lab is a full-featured editor: files and folders, search, integrated terminal, Git and extensions — in the same window as the AI chat. MetaTrader terminals on your machine are detected automatically, and sessions can be organised by project, with several agents running side by side in isolated workspaces.

---
## How it works

1. **Install and launch DQuant Lab** — on your Windows, macOS or Linux computer.
2. **Connect an AI model** — sign in with a DQuant Lab account, add a provider API key, or connect your existing Claude/ChatGPT subscription.
3. **Pick your MetaTrader terminal** — the welcome screen finds the MetaTrader 4/5 installations on your machine; choose one, choose MQL4 or MQL5, and name the project.
4. **Describe your trading idea** — in plain language, for example: *"Create an Expert Advisor for MetaTrader 5 that buys when the RSI crosses above 30 and closes the position when it crosses below 70."*
5. **Let the AI write the code** — the agent creates or modifies the `.mq5` / `.mq4` file directly in your terminal's MQL folder and shows you every change for review.
6. **Compile the result** — the agent runs your real MetaEditor, reads the errors and warnings, and fixes them with you.
7. **Test the strategy** — the agent runs a backtest in your terminal's Strategy Tester and reports trades, profit, drawdown and profit factor.
8. **Iterate** — refine the strategy in the chat, recompile, re-test. You stay in control of the code at every step.

---

## Getting started

### What you need

- A computer running **Windows, macOS or Linux**.
- **MetaTrader 4 or 5** installed (free, from your broker). You need it for compiling and backtesting — DQuant Lab uses *your* MetaEditor and terminal and does not bundle MetaQuotes software. On Linux/macOS, MetaTrader can run through Wine (a standard `~/.wine` prefix, CrossOver or the macOS MetaTrader app).
- **AI access** — either sign in with a DQuant Lab account for hosted models, or bring your own API key (OpenAI, Anthropic, Google Gemini, xAI, OpenRouter, or any OpenAI-compatible endpoint), or connect your Claude/ChatGPT subscription.

### 1. Install and launch DQuant Lab

Official installers will be published on the [Releases page](https://github.com/artrdon/DQuantLab/releases) as soon as the first release is out. Until then, DQuant Lab is distributed as source code — see [Installation](#installation) for the build steps.

### 2. Connect an AI model

- **Hosted models:** open the account menu and sign in with your DQuant Lab account, then pick a model in the model picker next to the chat input.
- **Your own key:** open the account menu → **API Keys**, select a provider, and paste your key. It is validated before being saved. Supported: OpenAI, Anthropic, Google Gemini, xAI, OpenRouter, Custom API.
- **Custom API (OpenAI-compatible endpoints):** choose **Custom API** in the API Keys page and enter the base URL (for example `https://api.deepseek.com/v1`) and your model name.
- **Your subscription:** connect your Claude or ChatGPT plan through the model picker on supported platforms.

The model picker remembers the last model you used, so the next session starts with your usual choice.

### 3. Connect MetaTrader

Open a new session. The welcome screen automatically lists every MetaTrader 4/5 terminal found on your machine. Click the card of the terminal you want to work with — if detection misses it, use **“Specify the MQL folder manually”** and point at the `MQL4` or `MQL5` folder. If you do not have a terminal yet, you can still create a session and just choose MQL4 or MQL5.

### 4. Start your first project

1. On the welcome screen, select your MetaTrader terminal, choose **MQL4** or **MQL5**, type a project name and create the session.
2. In the chat, describe what you want to build.
3. Ask the agent to **compile** the code once it is written.
4. After a clean compile, ask the agent to **test the strategy** on a symbol and time range.

Your files are created directly in the terminal's `MQL4`/`MQL5` folder, so you can also open them in the chart right away — no copying files after saving.

---

## Installation

### Official installers (coming soon)

DQuant Lab targets **Windows, macOS and Linux**. Signed installers (Windows EXE, macOS DMG, Linux DEB/TAR.GZ) are produced by the project's release pipeline and will be published on the **[Releases page](https://github.com/artrdon/DQuantLab/releases)**. Watch that page for the first public release.

### Build from source

Until the first release is published, DQuant Lab is distributed as source code. The application is a fork of Code-OSS (the open-source core of Visual Studio Code); building it takes around 10–20 minutes on a modern machine.

<details>
<summary><b>macOS</b></summary>

**Prerequisites**

- Git
- [Node.js 24.15.0](https://nodejs.org/) (pinned in `backboard/.nvmrc`)
- [Bun](https://bun.sh/) — required by the AI runtime
- Xcode Command Line Tools

**Build and run**

```bash
git clone https://github.com/artrdon/DQuantLab.git
cd backboard
npm run dev-setup   # installs dependencies and downloads Electron (once)
npm run dev         # build, launch and watch for changes
npm run dev-logs    # optional: follow the build and app output
```

**Tip:** the launcher prepares built-in extensions on first run. For UI changes, run **Developer: Reload Window** in the app while the watcher is active.

</details>

<details>
<summary><b>Linux (Debian/Ubuntu, x86_64)</b></summary>

**Prerequisites**

- Git
- [Node.js 24.15.0](https://nodejs.org/)
- [Bun](https://bun.sh/)
- Electron build dependencies:

```bash
sudo apt-get install build-essential pkg-config python3 libx11-dev \
  libxkbfile-dev libsecret-1-dev libgtk-3-dev libnss3 libasound2
```

**Build and run**

```bash
git clone https://github.com/artrdon/DQuantLab.git
cd backboard
npm ci
npm run electron
npm run watch
./scripts/code.sh
```

**Note:** the project also packages a Linux `.deb`/tarball release via `scripts/build_vscode_release_linux.sh` (used by the CI pipeline).

</details>

<details>
<summary><b>Windows</b></summary>

Windows releases are built and signed by the project's release pipeline and are published as ready-made installers on the Releases page. A development build from source on Windows is currently not documented — the installers are the intended path on Windows.

</details>

> **Developer setup details** (toolchain, troubleshooting, release packaging) live in the existing developer documentation: [`backboard/DEV_ENVIRONMENT.md`](backboard/DEV_ENVIRONMENT.md), [`backboard/cli-ts/README.md`](backboard/cli-ts/README.md) and the [`scripts/`](scripts/) release guides.

---

## Supported AI models

You are never tied to one vendor. Bring your own API key and use your preferred model — *BYOK*, or “bring your own key”.

| Access | How it works | API key needed | Custom endpoint |
| --- | --- | --- | --- |
| **DQuant Lab hosted models** | Sign in with a DQuant Lab account and pick a model (Claude, GPT, Gemini and more from one picker) | No (account sign-in) | – |
| **OpenAI** | Add your OpenAI API key in **API Keys** | Yes | – |
| **Anthropic (Claude)** | Add your Anthropic API key | Yes | – |
| **Google Gemini** | Add your Google AI Studio key | Yes | – |
| **xAI (Grok)** | Add your xAI API key | Yes | – |
| **OpenRouter** | Add your OpenRouter key — one key, many models | Yes | – |
| **Custom API** | Any OpenAI-compatible endpoint; you set the base URL and model ID (e.g. `https://api.deepseek.com/v1` + a model name) | Yes | ✅ Yes |

**One more option:** if you already pay for Claude or ChatGPT, you can connect your existing subscription on supported platforms instead of an API key (not available on Windows).

---

## FAQ

**Is DQuant Lab free?**
Yes. DQuant Lab itself is free and open source. The AI models you use are billed by the provider you choose — through your own API key, your existing subscription, or the hosted service you sign in to.

**Is it open source?**
Yes. DQuant Lab is released under the [MIT License](LICENSE).

**Do I need an API key?**
No. Sign in with a DQuant Lab account for hosted models, or connect your Claude/ChatGPT subscription. An API key is optional and only needed if you want to use your own key directly with a provider.

**Do I need MetaTrader installed?**
For compiling and backtesting — yes. DQuant Lab uses the MetaEditor and terminal that *you* have installed and never downloads MetaQuotes binaries. Without a terminal you can still use DQuant Lab to write and edit MQL code. On Linux/macOS, MetaTrader runs through Wine (a `~/.wine` prefix, CrossOver or the macOS app).

**Does it support both MQL4 and MQL5?**
Yes. Each session is bound to one generation — MQL4 (MetaTrader 4) or MQL5 (MetaTrader 5) — and the agent keeps the two APIs strictly separate.

**Does DQuant Lab trade automatically on my account?**
No. DQuant Lab is a development environment: it writes, compiles and backtests algorithms. It does not place orders or manage your account, and a successful backtest is never a guarantee of future results.

**Can I use my own AI model?**
Yes. Bring your own key for OpenAI, Anthropic, Google Gemini, xAI or OpenRouter, or point DQuant Lab at any OpenAI-compatible endpoint through **Custom API**. You can also connect an existing Claude or ChatGPT subscription on supported platforms.

**Where are my files kept?**
Your MQL files are created directly in the `MQL4`/`MQL5` folder of the MetaTrader terminal you selected, exactly where the terminal expects them.

---

## Roadmap

**Available now**

- AI-assisted creation and editing of MQL4 / MQL5 Expert Advisors, indicators and scripts
- MQL4 and MQL5 sessions bound to your installed MetaTrader terminals
- Compilation through your real MetaEditor, with AI-driven error diagnosis and fixing
- Backtesting through the MetaTrader Strategy Tester with reported metrics
- BYOK for OpenAI, Anthropic, Google Gemini, xAI, OpenRouter and any OpenAI-compatible endpoint
- Chat review panel, checkpoints, parallel sessions and git-worktree isolation

**On the way**

- First signed public releases with installers for Windows, macOS and Linux on the [Releases page](https://github.com/artrdon/DQuantLab/releases)

**Planned / community-driven**

The roadmap beyond the first release is shaped by the community. Open an [issue](https://github.com/artrdon/DQuantLab/issues) to propose a feature or vote for one you need.

---

## Community and contributions

- **Report a bug** — open an [issue](https://github.com/artrdon/DQuantLab/issues) and include your OS, app version or commit, reproduction steps and expected behaviour.
- **Request a feature** — suggest it in the [Issues](https://github.com/artrdon/DQuantLab/issues) tracker.
- **Contribute** — bug fixes, documentation and improvements are welcome. Read [`backboard/CONTRIBUTING.md`](backboard/CONTRIBUTING.md) and the developer docs linked in [Installation](#installation) before opening a pull request.

---

## Built on

DQuant Lab is built on [Code - OSS](https://github.com/microsoft/vscode), the MIT-licensed open-source core of Visual Studio Code, and originates from the Backboard Desktop project. We thank Microsoft and the VS Code community for the editor, workbench, terminal, debugger and extension infrastructure this project is built on.

## License

Released under the [MIT License](LICENSE). Upstream Microsoft copyright and license notices are retained in [`backboard/LICENSE.txt`](backboard/LICENSE.txt); third-party components keep their own licenses and notices (see `backboard/ThirdPartyNotices.txt`).




