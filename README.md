# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![make.fun rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/mikeytenji/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![make.fun reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/mikeytenji/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty above: `main.ts` (Node 22, standard library
only) reads the one file in `/input` and writes the ten most frequent
lowercase words to `/output`, count descending, byte order ascending on ties.

Technique: single pass over the input bytes with zero per-word allocation.
Words up to 12 letters pack exactly into two int32 keys (5 bits per letter);
1-3 letter words count in a direct array indexed by their packed key;
longer words key on their first six letters plus a sign-tagged hash and are
verified byte for byte, so hash collisions never merge distinct words.
Counts live in a custom open-addressing table over typed arrays, sized to
the input, and the top 10 come from one threshold-reject scan with exact
byte-order tie-breaking (no sorting of all distinct words).

Measured locally: all four public examples exact, including the 1.37 MB
practice case, which runs in about 9 ms warm in-process on the build VM
(the split-and-Map reference shape measured several times slower there).
Edge cases verified against an independent reference: `constructor`,
counts past 131,074, 3,000-letter words sharing a 2,999-letter prefix,
mixed whitespace/CRLF/lone CR, ties at 10th place, fewer than ten distinct
words, and randomized fuzzing.
