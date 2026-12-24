# compare-balance

Compares the game balance at two commits. It plays 10,000 random games per version with that
commit's own engine and content. It changes no game content.

```bash
npm ci
tools/compare-balance/compare.sh              # 9334a5c vs a961a0b
tools/compare-balance/compare.sh <old> <new>  # any two commits
```

## Result for the 2026-07-10 audit fixes

| | Before (`9334a5c`) | After (`a961a0b`) | After, PF-E10 back in rounds 7–20 |
|---|---|---|---|
| Resource collapse by round 17 (limit: 5%) | 1.9% | 0% | 15.4% |
| Resource collapse by round 18 | 3.7% | 15.7% | 15.4% |
| Resource collapse in any round | 31.4% | 15.7% | 15.4% |
| Ends in `unfinished_observation` | 30.3% | 48.0% | 46.6% |

After the fixes every collapse happens in round 18, one round past the death-spiral cutoff, because
PF-E10 choice B went from +8 to +45 strain and its `cycleRange` from [7, 20] to [18, 20]. The change
is recorded for human decision as CC-11 and CC-12 in `docs/CANDIDATE_CANON.md`.

## Reading the numbers

- Choices are uniformly random. Real players may behave differently.
- Rounds come from the last event in the log. The simulator report for `9334a5c` gives 1.60%
  because the engine then counted one extra round after an ending (fixed in `a9c62b8`), and because
  it ran a single seed.
- The third column keeps PF-E10's new effects and changes only when it can appear.
