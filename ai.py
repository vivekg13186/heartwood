from __future__ import annotations

import random

NPCS = {
    "smithIdle": {"name": "Bram", "persona": "a gruff but warm-hearted blacksmith who loves iron and respect",
                  "smalltalk": ["The forge runs hot today.", "Steel needs patience, friend.",
                                "Mind the sparks."]},
    "gardenerIdle": {"name": "Fern", "persona": "a cheerful gardener fond of trees, soil and growing things",
                     "smalltalk": ["The tomatoes are coming along nicely.", "A little rain would do the beds good.",
                                   "Every seed has its season."]},
    "medicineIdle": {"name": "Maeve", "persona": "a calm, wise apothecary fond of herbs and quiet kindness",
                     "smalltalk": ["A tonic for your troubles?", "Breathe slow, all is well.",
                                   "Herbs heal more than the body."]},
    "hotelManIdle": {"name": "Pop Hollis", "persona": "a jolly but lonely old innkeeper who loves bread and company",
                     "smalltalk": ["Pull up a chair, traveler!", "Fresh bread's nearly out of the oven.",
                                   "Now THAT reminds me of a story..."]},
}

COLLECTABLES = ["ale_mug", "ancient_coins", "daisy", "diamond", "emerald_ring", "gold_coins",
                "healing_herb", "jade_stones", "mandrake_root", "royal_goblet", "slime_gel",
                "treasure_chest", "white_lotus", "wild_tulips", "witch_cauldron"]

REWARDS = [
    {"key": "relic", "name": "Ancient Relic", "icon": "🏆"},
    {"key": "charm", "name": "Lucky Charm", "icon": "🍀"},
    {"key": "crown", "name": "Village Crown", "icon": "👑"},
    {"key": "totem", "name": "Harvest Totem", "icon": "🗿"},
]

# Each villager wants something from the player; the model judges whether they got it.
MOODS = {
    "cheer": {
        "want": "cheer them up with something kind, warm or hopeful",
        "open": ["*sighs* What a gloomy day... I could use some cheering.",
                 "Everything feels heavy today, friend.",
                 "My spirits are low. Say something to lift them?"],
        "yes": "Ah... that does warm my heart. Here, this is yours.",
        "no": "Hm. That doesn't lift me much — try again, kindly.",
    },
    "flatter": {
        "want": "flatter them with a genuine compliment about them or their work",
        "open": ["Hmph. Nobody appreciates good work anymore.",
                 "Go on then — say something nice, if you can.",
                 "Folk pass by and never a kind word. Well?"],
        "yes": "Hah! You flatterer — take it, take it.",
        "no": "Pfft. You'll have to do better than that.",
    },
    "joke": {
        "want": "make them laugh with a joke or something genuinely funny",
        "open": ["I'm bored stiff. Make me laugh and we'll talk.",
                 "Know any good jokes? I could use a laugh.",
                 "Tickle my funny bone and the prize is yours."],
        "yes": "Hahaha! Oh, that's a good one — here you go.",
        "no": "*crickets* ...not quite a knee-slapper. Try again?",
    },
    "comfort": {
        "want": "reassure or comfort them about a worry",
        "open": ["I'm so worried about the harvest... tell me it'll be alright.",
                 "My nerves are frayed today, traveler.",
                 "I can't stop fretting. Ease my mind?"],
        "yes": "Thank you... I feel lighter already. This is yours.",
        "no": "I'm still uneasy. A few kind words more?",
    },
    "befriend": {
        "want": "be friendly and show genuine interest in them",
        "open": ["You never stop to chat. Tell me about yourself!",
                 "It gets lonely here. Talk with me a while?",
                 "A friendly face! Share something with me?"],
        "yes": "Why, I think we're friends now. Take this with my thanks.",
        "no": "Oh... you're a bit distant. Open up a little?",
    },
}

_NO_WORDS = {"no", "idk", "dunno", "nothing", "nope", "nah", "", "."}


def _label(item: str) -> str:
    return item.replace("_", " ").title()


def new_quest(level: int = 1) -> dict:
    level = max(1, int(level))
    n_crafts = level
    n_items = n_crafts * 2

    pool = COLLECTABLES[:]
    random.shuffle(pool)
    items = []
    while len(items) < n_items:
        if not pool:
            pool = COLLECTABLES[:]
            random.shuffle(pool)
        items.append(pool.pop())

    keys = list(NPCS.keys())
    random.shuffle(keys)
    guardians = {it: keys[i % len(keys)] for i, it in enumerate(items)}
    npc_names = {it: NPCS[k]["name"] for it, k in guardians.items()}
    labels = {it: _label(it) for it in items}

    crafts = []
    for c in range(n_crafts):
        reward = REWARDS[c % len(REWARDS)]
        pair = items[c * 2:c * 2 + 2]
        name = reward["name"] if c < len(REWARDS) else f"{reward['name']} #{c // len(REWARDS) + 1}"
        crafts.append({"id": f"c{c}", "result": reward["key"], "name": name,
                       "icon": reward["icon"], "items": pair})

    chat_npcs = [k for k in NPCS if k not in guardians.values()]
    time_limit = 300 * (2 ** (level - 1))

    return {"level": level, "time_limit": time_limit, "crafts": crafts,
            "guardians": guardians, "npc_names": npc_names, "labels": labels,
            "chat_npcs": chat_npcs}


def challenge_for(npc_key: str) -> dict:
    """A villager states what they want; the player must satisfy it."""
    npc = NPCS.get(npc_key, {"name": "?", "persona": "a friendly villager"})
    mood = random.choice(list(MOODS))
    line = random.choice(MOODS[mood]["open"])
    print(f"[ai] challenge ({npc['name']}) mood={mood} -> {line!r}", flush=True)
    return {"npc": npc_key, "name": npc["name"], "mood": mood, "line": line}


def _earnest(text: str) -> bool:
    t = (text or "").strip().lower()
    return len(t.split()) >= 2 and t not in _NO_WORDS


def judge(npc_key: str, mood: str, text: str) -> dict:
    """The villager decides whether the player's free-text won them over."""
    npc = NPCS.get(npc_key, {"name": "Villager", "persona": "a friendly villager"})
    m = MOODS.get(mood, {"want": "respond warmly", "yes": "Well said! This is yours.",
                         "no": "Not quite — try again?"})
    ok = _earnest(text)
    react = m["yes"] if ok else m["no"]
    try:
        import llm
        out = llm.chat(
            [{"role": "system", "content": f"You are {npc['name']}, {npc['persona']}. "
                                           "You judge whether a traveler satisfied your wish, then react in character."},
             {"role": "user", "content": (f"Your wish: {m['want']}. The traveler said: \"{text}\". "
                                          "If they satisfied your wish, reply 'YES| <one short happy in-character line>'. "
                                          "Otherwise reply 'NO| <one short in-character nudge>'. "
                                          "Reply with exactly one line starting with YES| or NO|.")}],
            temperature=0.5, max_tokens=55)
        verdict, _, line = out.partition("|")
        v = verdict.strip().upper()
        line = line.strip()
        if v.startswith("YES"):
            ok, react = True, (line or m["yes"])
        elif v.startswith("NO"):
            ok, react = False, (line or m["no"])
        elif line or out.strip():
            react = line or out.strip()
    except Exception as exc:
        print(f"[ai] judge fallback ({exc})", flush=True)
    print(f"[ai] judge ({npc['name']}) mood={mood} player={text!r} -> {'WON' if ok else 'not yet'} | {react!r}", flush=True)
    return {"correct": ok, "line": react}


def chat_line(npc_key: str, text: str) -> str:
    npc = NPCS.get(npc_key, {"name": "Villager", "persona": "a friendly villager", "smalltalk": ["Hello there!"]})
    fallback = random.choice(npc.get("smalltalk", ["Hello there!"]))
    try:
        import llm
        out = llm.chat(
            [{"role": "system", "content": (f"You are {npc['name']}, {npc['persona']} in the village of Heartwood. "
                                            "Reply in ONE short, friendly, in-character sentence.")},
             {"role": "user", "content": text}],
            temperature=0.7, max_tokens=50)
        if out:
            print(f"[ai] chat ({npc['name']}) <- {text!r} -> {out.strip()!r}", flush=True)
            return out.strip()
    except Exception as exc:
        print(f"[ai] chat fallback ({exc})", flush=True)
    print(f"[ai] chat ({npc['name']}) <- {text!r} -> {fallback!r} (fallback)", flush=True)
    return fallback
