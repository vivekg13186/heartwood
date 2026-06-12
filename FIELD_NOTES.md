# Field Notes — Heartwood

A build log for **Heartwood**, our entry in the *An Adventure in Thousand Token
Wood* track: a cozy pixel village where a tiny **Llama 3.2 1B** model is the game
master.

## What we set out to make

A small, real game where the model isn't decoration — it actually runs the
moment-to-moment play. We wanted a 1B model doing something a lookup table
*can't*, on a tiny footprint, ideally fully offline.

## The core idea we kept landing on

Across every prototype the reliable pattern was the same: **deterministic core,
LLM flavor.** The game code owns anything the player can fail on — the level
plan, which villager guards which treasure, inventory, crafting, completion — so
it can never softlock or hallucinate the rules. The model owns *language and
judgement*, where variety is the point and the occasional odd line is harmless.

## The big pivot: from riddles to "win them over"

Our first version had each villager guard a treasure behind an **AI riddle**
(the model returned the riddle *and* its answer, and we verified the player's
guess against the model's own answer). It worked, but it had two problems:

1. A riddle can be faked with a hand-written bank, so the model wasn't really
   *needed* — it was a nice-to-have.
2. A 1B model sometimes produced vague riddles or odd one/two-word answers, which
   felt unfair even though verification technically passed.

So we replaced riddles with a mechanic only an LLM can do well: **win them
over.** Each villager has a mood or wish — cheer me up, flatter me, make me
laugh, comfort me, befriend me — and the player answers in **free text**. There's
no correct word; the **model judges**, in character, whether you satisfied them.
That turned each villager into a tiny personality you have to read, and it made
the model load-bearing instead of optional.

## Why Llama 3.2 1B

The game has a per-call latency budget (you're standing in front of a villager
waiting for a reply). On a free CPU Space, a 3B model's load + judgement was slow
enough to risk our timeout and fall back to canned lines, which undersells the
whole point. The **1B** model is snappy, keeps the experience live, runs offline
via llama.cpp — and lands us under the 4B **Tiny Titan** bar as a bonus. We left
`SS_LLAMA_REPO` configurable so anyone wanting richer dialogue can drop in the 3B.

## Things that bit us (and the fixes)

- **Repeating output.** Fresh processes replayed an identical sequence — a fixed
  llama.cpp RNG seed. Fix: randomize the seed at load and reseed per call
  (`SS_LLAMA_SEED` pins it when you *want* reproducibility).
- **Off-world hallucinations.** Early prompts let villagers invent treasures and
  people that weren't in the quest. Fix: keep all facts (who guards what, the
  recipes, redirects) deterministic on the game side; the model only writes the
  words.
- **Latency under a timer.** We had a countdown; it added stress without adding
  fun and fought the model's response time. We cut it — the HUD now just shows an
  elapsed clock. Calm beats frantic for this kind of game.
- **Graceful degradation.** `SS_LLM=0` (or any model failure) drops to templated
  moods and a lenient heuristic judge, so the game is always playable with no
  download.

## What the model actually does

Three jobs, all language: state a villager's mood/wish (`/challenge`), judge the
player's free-text attempt in character (`/judge`), and hold normal conversation
(`/chat`). Everything else is plain, testable Python.

## What we'd do next

- Pre-generate challenge openings in the background so even the first interaction
  is instant.
- Per-villager signature moods + a little memory of what you've already said.
- A small published dataset of villager moods + sample judgements (Sharing is
  Caring).

