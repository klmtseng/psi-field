#!/usr/bin/env python3
"""
audit/scripts/activity_check.py
Challenge #7 / #19 / #32: sub-system activity check.
Checks comboOverrides, character reactions, memory layer, cancelledByFlags usage
in the actual psi-field and epoch-of-ashes content.
Read-only.
"""
import json, glob, os

def check_instance(base_path, label):
    print(f"\n=== {label} ===")
    events = [json.load(open(f)) for f in sorted(glob.glob(os.path.join(base_path, "events/*.json")))]

    # comboOverrides usage
    combo_used = [(e["id"], len(e.get("comboOverrides",[]))) for e in events if e.get("comboOverrides")]
    print(f"comboOverrides non-empty: {combo_used}")

    # cancelledByFlags usage
    cancel_used = []
    for e in events:
        for ch in e.get("choices", []):
            for t in ch.get("timers", []):
                if t.get("cancelledByFlags"):
                    cancel_used.append((e["id"], ch["id"], t["id"], t["cancelledByFlags"]))
    print(f"cancelledByFlags non-empty: {cancel_used}")

    # character reactions (characters.json)
    char_file = os.path.join(base_path, "characters.json")
    if os.path.exists(char_file):
        chars = json.load(open(char_file))
        print(f"characters.json exists: {len(chars)} chars")
    else:
        print("characters.json: ABSENT (Layer 3 not exercised)")

    # memory layer: check if any event has stateModifiers keyed on memory states
    # (the spec says character reactions use memoryRules - but that's in Character schema)
    print(f"Total stateModifiers across all events: {sum(len(e.get('stateModifiers',[])) for e in events)}")
    print(f"Events with stateModifiers>0: {[e['id'] for e in events if e.get('stateModifiers')]}")

    # tension field usage
    tensions = {e["id"]: e.get("tension","MISSING") for e in events}
    print(f"Tension values: {set(tensions.values())}")

    # cycleRange usage - check if any None
    no_range = [e["id"] for e in events if not e.get("cycleRange")]
    print(f"Events without cycleRange: {no_range}")

root = os.path.join(os.path.dirname(__file__), "../..")
check_instance(os.path.join(root, "content/psi-field"), "psi-field")
check_instance(os.path.join(root, "content/epoch-of-ashes"), "epoch-of-ashes")
