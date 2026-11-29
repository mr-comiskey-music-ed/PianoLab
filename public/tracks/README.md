# Jam Room backing tracks

Put audio files (MP3 is smallest) here, then add a line for each one to `src/data/tracks.json`:

```json
{ "id": "pop-c-96", "title": "Pop in C (96 BPM)", "url": "/tracks/pop-c-96.mp3", "bpm": 96, "key": "C", "mode": "major", "progression": ["I", "V", "vi", "IV"], "offset": 0.0 }
```

- `id`: never change it once students have used it.
- `progression`: Roman numerals, one per bar, repeating.
- `offset`: seconds from the start of the file to beat 1 (so the chord chart lines up).
- Keep files small: every Chromebook downloads the file when a student picks it.

## MIDI tracks (falling notes, gradable)

A `.mid` file works as a track too. One part (MIDI track) in the file is the student's: it falls onto the keys.
Every other part, drums included, plays as the band (chords and melody on the Electric Piano, low notes on the
Analog Bass, drums on the app's drum sounds). Bar 1 is the very start of the file, so leave any count-in out.

Add it to `src/data/tracks.json` like this:

    { "id": "my-song", "title": "My song", "url": "/tracks/my-song.mid", "key": "C", "mode": "major",
      "midi": true, "part": "Melody", "minSpeed": 0.75 }

- `part`: the name of the student's track in the file (as your DAW names it), or its number (1 = first).
- `minSpeed`: the slowest a student may play it (0.5 = half speed). The code records the speed they used.
- `bpm` is optional: the file's own tempo is used.

It then shows in the Jam Room's Tracks list (ungraded). To grade it, it also becomes a level in the Songs lesson.
