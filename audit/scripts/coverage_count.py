#!/usr/bin/env python3
"""
audit/scripts/coverage_count.py
C1 coverage check: machine-count events/flags/endings in psi-field vs §11.1 spec.
Read-only. Produces: counts, delta from spec, identifies extras.
"""
import json, glob, os, sys

base = os.path.join(os.path.dirname(__file__), "../../content/psi-field")

events  = sorted(glob.glob(os.path.join(base, "events/*.json")))
flags   = json.load(open(os.path.join(base, "flags.json")))
endings = json.load(open(os.path.join(base, "endings.json")))
inst    = json.load(open(os.path.join(base, "instance.json")))

print("=== C1 Coverage Count ===")
print(f"Events:  actual={len(events)}, spec=10")
for f in events:
    eid = json.load(open(f))["id"]
    spec_events = ["PF-E01","PF-E02","PF-E03","PF-E04","PF-E05","PF-E06","PF-E07","PF-E08","PF-E09","PF-E10"]
    tag = "SPEC" if eid in spec_events else "EXTRA"
    print(f"  {tag}: {eid}")

print(f"\nFlags:   actual={len(flags)}, spec=8")
spec_flags = ["cube_witnessed","systematic_records","obsession","person_encountered",
              "person_lost","reality_bleed","coordinates_confirmed","symbol_found"]
for fl in flags:
    tag = "SPEC" if fl["id"] in spec_flags else "EXTRA"
    print(f"  {tag}: {fl['id']} (group={fl['group']})")

print(f"\nEndings: actual={len(endings)}, spec=4")
spec_endings = ["confirmation","dissolution","collapse","quiet_life"]
for en in endings:
    note = en.get("_note", "")
    tag = "SPEC" if en["id"] in spec_endings else "EXTRA"
    print(f"  {tag}: {en['id']}")
    if note:
        print(f"       _note: {note[:80]}")

print(f"\ndefaultEnding: {inst.get('defaultEnding', 'NONE')}")
print(f"\nspec says 4 endings; EXTRA endings beyond spec:")
extras = [en["id"] for en in endings if en["id"] not in spec_endings]
print(f"  {extras}")

# Confirmation condition
conf = [e for e in endings if e["id"]=="confirmation"][0]
print(f"\nconfirmation condition (actual): {conf['condition']}")
print(f"confirmation condition (spec §11.1): flags=['coordinates_confirmed'], resources.insight.gte=40")
