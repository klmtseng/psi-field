#!/usr/bin/env python3
"""
audit/scripts/spec_diff.py
Challenge #30:派工禁令 — diff content vs §11.1 table for each psi-field event.
Checks: type, requiredFlags, plantsFlags(via choices), key mechanism.
Read-only.
"""
import json, glob, os

SPEC = {
    "PF-E01": {"type":"seed","requiredFlags":[],"mechanism":"種cube_witnessed；能力啟動"},
    "PF-E02": {"type":"seed","requiredFlags":[],"mechanism":"resonance起跳；記錄→systematic_records，著迷→obsession"},
    "PF-E03": {"type":"reactive","requiredFlags":[],"mechanism":"systematic_records+40；insight上升；A5錨點"},
    "PF-E04": {"type":"reactive","requiredFlags":[],"mechanism":"A2錨點；onceOnly；兩選項均種person_encountered"},
    "PF-E05": {"type":"reactive","requiredFlags":["person_lost"],"mechanism":"obsession+35；reality-"},
    "PF-E06": {"type":"reactive","requiredFlags":["reality_bleed"],"mechanism":"A6錨點；玩家在現實看到異常"},
    "PF-E07": {"type":"reactive","requiredFlags":[],"mechanism":"systematic_records+30；insight門檻事件"},
    "PF-E08": {"type":"compound","requiredFlags":["systematic_records"],"mechanism":"required insight≥30；種coordinates_confirmed；A4錨點四位重合"},
    "PF-E09": {"type":"compound","requiredFlags":["coordinates_confirmed","reality_bleed"],"mechanism":"種symbol_found；A3錨點"},
    "PF-E10": {"type":"compound","requiredFlags":["reality_bleed","obsession"],"mechanism":"strain大增；dissolution岔口"},
}

base = os.path.join(os.path.dirname(__file__), "../../content/psi-field/events")
events = {json.load(open(f))["id"]: json.load(open(f)) for f in glob.glob(os.path.join(base, "*.json"))}

print("=== §11.1 vs actual content diff ===\n")
ok_count = 0
flag_count = 0

for eid, spec in SPEC.items():
    e = events.get(eid)
    if not e:
        print(f"MISSING {eid}")
        flag_count += 1
        continue

    issues = []

    # type
    if e["type"] != spec["type"]:
        issues.append(f"type: spec={spec['type']} actual={e['type']}")

    # requiredFlags
    actual_req = sorted(e.get("requiredFlags", []))
    spec_req   = sorted(spec["requiredFlags"])
    if actual_req != spec_req:
        issues.append(f"requiredFlags: spec={spec_req} actual={actual_req}")

    # requiredResources for E08
    if eid == "PF-E08":
        rr = e.get("requiredResources", {})
        insight_gate = rr.get("insight", {}).get("gte", "ABSENT")
        if insight_gate != 30:
            issues.append(f"E08 requiredResources.insight.gte: spec=30 actual={insight_gate}")

    # onceOnly for PF-E04
    if eid == "PF-E04" and not e.get("onceOnly"):
        issues.append("E04 should be onceOnly")

    # person_encountered planted by both choices for E04
    if eid == "PF-E04":
        all_plant = [f for ch in e.get("choices",[]) for f in ch.get("plantsFlags",[])]
        if not all(ch.get("plantsFlags",[]).__contains__("person_encountered") for ch in e.get("choices",[])):
            issues.append(f"E04 not all choices plant person_encountered; plantsFlags per choice: {[ch.get('plantsFlags') for ch in e.get('choices',[])]}")

    if issues:
        print(f"FLAG {eid}:")
        for iss in issues:
            print(f"  - {iss}")
        flag_count += len(issues)
    else:
        print(f"PASS {eid}")
        ok_count += 1

print(f"\nTotal: {ok_count} PASS, {flag_count} FLAG(s)")
