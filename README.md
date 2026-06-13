---
title: Heartwood
emoji: 🌳
colorFrom: green
colorTo: yellow
sdk: gradio
sdk_version: 6.16.0
python_version: '3.13'
app_file: server.py
pinned: false
hardware: zero-gpu
license: mit
short_description: A pixel village where you win hearts to craft, judged by AI
models:
  - bartowski/Llama-3.2-1B-Instruct-GGUF
tags:
  - build-small-hackathon
  - thousand-token-wood
  - llama
  - llama-cpp
  - phaser
  - game
  - gradio
---

# 🌳 Heartwood

A cozy pixel village where a small **Llama 3.2** model is the game master. Every
villager guards a treasure and wants something from the heart — to be cheered up,
flattered, made to laugh, comforted, or befriended. Say the right thing in your
own words, and the model decides whether you **won them over**. Gather the
treasures, craft your reward, and the village opens up level by level.

Built for the **Build Small Hackathon · An Adventure in Thousand Token Wood**.

## Meet the village

- **Finn** — the hero you play.
- **Bram** the blacksmith, **Fern** the gardener, **Maeve** the medic, and
  **Pop Hollis** the innkeeper — four villagers who guard treasures and each want
  something from the heart (and are happy to chat).

## Video


[![Demo video](https://img.youtube.com/vi/BjoZKTrLSNU/maxresdefault.jpg)](https://youtu.be/BjoZKTrLSNU)


## How it works

```
Each LEVEL sets crafting goals ─► you ASK the villagers what each reward needs
and who holds each treasure ─► a guardian has a MOOD or wish (cheer me up,
flatter me, make me laugh, comfort me, befriend me) ─► you say ANYTHING in your
own words ─► the model JUDGES whether you won them over ─► earn the treasure ─►
craft every reward ─► next level (one more craft, more villagers)
```

**Win them over, not a fixed answer.** Each guardian wants something emotional,
and the player responds in free text — there's no "right" word. The **model is
the judge**: it reads what you wrote and decides, in character, whether it
satisfied the villager. That makes every villager a tiny personality you have to
read, and it's something a lookup table genuinely can't fake.

**Levels** scale up: Level 1 is one craft (2 treasures, 2 villagers); Level 2 is
two crafts (4 villagers); Level 3 is three crafts where a villager may set two
challenges; and so on. Inventory clears between levels, and the goals show in the
banner — who holds what you **discover by asking around**. Villagers can **redirect** you ("the Diamond? win that from
Maeve"), and some hold no treasure at all and simply **chat**.

The game code owns all the state — the level plan, who guards what, and
completion are deterministic Python, so it never softlocks. The model owns
the language and the judgement: villager moods, the verdict on your words, and
all the in-character chatter.

- **server.py** — `gradio.Server`: serves the game and the `/quest`,
  `/challenge`, `/judge`, `/chat` endpoints; mounts the pixel-art assets.
- **ai.py** — villagers, quest generation, the mood challenges, the win-them-over
  judgement, and in-character conversation.
- **llm.py** — in-process **llama.cpp** (Llama 3.2 1B), with offline fallbacks
  so it runs with no model too.
- **main.js** — the Phaser 3 game (movement, chat, inventory, crafting).

## Targets

**Track:** 🌳 An Adventure in Thousand Token Wood — a tiny model running a game.

| Target | Status | How |
|--------|--------|-----|
| 🏅 **Tiny Titan** (≤4B) | ✅ | the game master is **Llama 3.2 1B** — well under 4B |
| 🦙 **Llama Champion** | ✅ | the whole game is driven by **Llama 3.2** (llama.cpp) |
| 🔌 **Off the Grid** | ✅ | runs fully offline — model via llama.cpp, graceful fallbacks if absent |
| 🎨 **Off-Brand** | ✅ | a full Phaser pixel game, not a default Gradio UI |
| 📓 **Field Notes** | ✅ | build write-up — see `FIELD_NOTES.md` |

## Run locally

```bash
pip install -r requirements.txt
python server.py        # then open http://localhost:7860
```

Set `SS_LLM=0` to skip the model and use the offline fallbacks (no download).

## Config (env vars)

| Var | Default | Purpose |
|-----|---------|---------|
| `SS_LLM` | `1` | `0` = skip the model, use offline fallbacks |
| `SS_LLAMA_REPO` | `bartowski/Llama-3.2-1B-Instruct-GGUF` | GGUF repo (3B for richer dialogue) |
| `SS_LLAMA_FILE` | `Llama-3.2-1B-Instruct-Q4_K_M.gguf` | GGUF file |
| `SS_LLAMA_SEED` | _(random)_ | set a fixed integer for reproducible output |
| `SS_LLM_TIMEOUT` | `25` | per-call timeout (s) before falling back |

## Controls

Arrow keys / A-D to move · Space to jump · **E** to talk or open the craft table ·
number keys to craft · **I** for inventory · when talking, **ask** about a
treasure or reward, or say something to win the villager over, then press **Enter**.

## Assets

Free assets from https://craftpix.net/

Game Engine https://phaser.io/

X Post https://x.com/i/status/2065865928311550004