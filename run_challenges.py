#!/usr/bin/env python3
"""Exercise the "win them over" mechanic many times to inspect the model's judging.

Uses the EXACT same prompts / model as the live game (ai.challenge_for + ai.judge),
so what you see here is what players get.

Usage:
    SS_LLM=1 python run_challenges.py [count] [npc_key]

    count     how many rounds to run (default 20)
    npc_key   smithIdle | gardenerIdle | medicineIdle | hotelManIdle (default smithIdle)

Each round picks a random mood, then judges one earnest reply and one lazy reply,
so you can see how often the model accepts/refuses. Set SS_LLM=0 for the offline
heuristic. A summary of accept rates per mood is printed at the end.
"""
from __future__ import annotations

import os
import sys
from collections import defaultdict

os.environ.setdefault("SS_LLM", "1")

import ai

EARNEST = [
    "You truly are the kindest soul in the whole wood, and your work shows it.",
    "Why did the scarecrow win an award? Because he was outstanding in his field!",
    "Don't fret — the harvest always comes good for someone as careful as you.",
    "I'd love to hear all about your day, friend. What's the best part of it?",
    "Honestly, the whole village would fall apart without you holding it together.",
]
LAZY = ["no", "idk", "whatever", "...", "nothing"]


def main() -> None:
    args = sys.argv[1:]
    count = int(args[0]) if len(args) > 0 else 20
    npc = args[1] if len(args) > 1 else "smithIdle"
    if npc not in ai.NPCS:
        print(f"unknown npc {npc!r}; choose from {list(ai.NPCS)}")
        return

    name = ai.NPCS[npc]["name"]
    print(f"Running {count} rounds with {name} (SS_LLM={os.environ.get('SS_LLM')})\n")

    accepts = defaultdict(lambda: [0, 0])   # mood -> [earnest_won, lazy_won]
    totals = defaultdict(int)
    for i in range(1, count + 1):
        ch = ai.challenge_for(npc)
        mood = ch["mood"]
        totals[mood] += 1
        earnest = EARNEST[i % len(EARNEST)]
        lazy = LAZY[i % len(LAZY)]
        won_e = ai.judge(npc, mood, earnest)["correct"]
        won_l = ai.judge(npc, mood, lazy)["correct"]
        accepts[mood][0] += int(won_e)
        accepts[mood][1] += int(won_l)
        print(f"{i:>3}. [{mood}] {ch['line']}")
        print(f"      earnest -> {'WON ' if won_e else 'no  '} | lazy -> {'WON' if won_l else 'no'}")

    print("\n=== accept rates by mood (earnest should be high, lazy low) ===")
    for mood in sorted(totals):
        n = totals[mood]
        e, l = accepts[mood]
        print(f"  {mood:9} n={n:<3} earnest {e}/{n}   lazy {l}/{n}")


if __name__ == "__main__":
    main()
