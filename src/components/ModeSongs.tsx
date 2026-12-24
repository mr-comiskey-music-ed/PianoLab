import React, { useEffect, useMemo, useState } from 'react';
import { Level } from '../types';
import { ALL_SONGS } from '../utils/batch';
import { floored, passed } from '../utils/grading';
import { loadBest, saveBest } from '../utils/autosave';
import { keyById } from '../utils/chords';
import { pianoTwin, songList, songOf, stars, taskLevels, taskText } from '../utils/songs';
import { HAND_LABEL } from '../utils/pianoPart';
import { LABEL_ORDER, Labels, ModeCtx, ModeParts } from './modeTypes';
import { SongDone, useSongLevel } from './SongLevel';
import { StageBox } from './StageRow';

interface Done {
  level: Level;
  raw: number;
  best: number;
  song: SongDone;
}

/**
 * Practice Room > Songs (his call: songs aren't a lesson; students pick one and play along with the video). Each song has
 * the chords (80% to pass) and, where there's a MIDI file, the real piano part (no pass mark). Results go into the code
 * like Challenge levels, so a link can ask for "a song of your choice" (`SongTask`).
 */
export function useSongs(ctx: ModeCtx, active: boolean): ModeParts {
  const task = ctx.assignment?.song;
  // A link with a song task shows only the songs it accepts.
  const allowed = useMemo(() => (task ? taskLevels(ALL_SONGS, task) : ALL_SONGS), [task]);
  const list = useMemo(() => songList(ALL_SONGS).filter((s) => allowed.some((l) => songOf(l.id) === s.id)), [allowed]);
  const levels = useMemo(() => ALL_SONGS.filter((l) => allowed.includes(l)), [allowed]);
  const [selected, setSelected] = useState(() => (task?.what === 'piano' ? levels.find((l) => l.unlisted)?.id : undefined) ?? list[0]?.id ?? ALL_SONGS[0].id);
  const level = levels.find((l) => l.id === selected) ?? levels[0] ?? ALL_SONGS[0];
  const [finished, setFinished] = useState<Done | null>(null);
  const [best, setBest] = useState<Record<string, number>>(() => loadBest());
  const [labels, setLabels] = useState<Labels>(level.labels);
  useEffect(() => setLabels(level.labels), [level.id, level.labels]);

  const record = (lv: Level, raw: number, done: SongDone) => {
    const prev = best[lv.id] ?? 0;
    saveBest(lv.id, raw);
    setBest(loadBest());
    ctx.setResults((p) => {
      const old = p.find((x) => x.levelId === lv.id);
      if (old && old.raw >= raw) return p;
      return [...p.filter((x) => x.levelId !== lv.id), { levelId: lv.id, raw, labels, at: Date.now(), ...(done.hand ? { hand: done.hand } : {}), ...(done.speed ? { speed: done.speed } : {}) }];
    });
    setFinished({ level: lv, raw, best: Math.max(prev, raw), song: done });
  };
  const run = useSongLevel(ctx, level, { onFinish: (raw, done) => record(level, raw, done), levels, onSwitch: (id) => setSelected(id) });
  useEffect(() => {
    if (!active && run.running) run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const pick = (id: string) => {
    if (run.running) return;
    setFinished(null);
    // Stay on the piano part when moving between songs that have one.
    const piano = level.unlisted ? pianoTwin(levels, id) : undefined;
    setSelected(piano?.id ?? id);
  };

  const left = (
    <div className="flex flex-col gap-1" data-testid="songs-list">
      {/* The stars say how hard a song is, not a score earned (design look-through): said once at the top. */}
      <div className="flex items-baseline justify-between">
        <span className="h text-[11px] uppercase text-muted">Songs</span>
        <span className="text-[12px] text-muted" data-testid="songs-stars-key">
          Difficulty: <span className="text-brass2">★☆☆</span> easy · <span className="text-brass2">★★★</span> hard
        </span>
      </div>
      {task && <div className="rounded-md bg-tint2 px-2 py-1 text-[13px] text-wal2" data-testid="songs-task">{taskText(ALL_SONGS, task)}</div>}
      {list.map((s) => {
        const on = songOf(level.id) === s.id;
        const piano = pianoTwin(ALL_SONGS, s.id);
        const b = best[s.id];
        const bp = piano ? best[piano.id] : undefined;
        return (
          <button
            key={s.id}
            disabled={run.running}
            className={`rounded-md border px-2 py-1 text-left ${on ? 'border-brass2 bg-tint2' : 'border-line bg-panel'} disabled:opacity-60`}
            onClick={(e) => {
              pick(s.id);
              e.currentTarget.blur();
            }}
            data-testid={`song-${s.id}`}
          >
            <div className="h text-[14px] leading-tight text-wal3">{s.title}</div>
            <div className="text-[12px] text-muted">
              Key: {keyById(s.song?.key ?? 'C').label}
            </div>
            <div className="flex flex-wrap gap-x-2 text-[12px] text-wal2">
              <span title="Difficulty of the chords">
                Chords <span className="text-brass2">{stars(s.stars)}</span>
                {b !== undefined ? ` ${floored(b)}%${passed(b, s) ? ' ✓' : ''}` : ''}
              </span>
              {piano && (
                <span title="Difficulty of the piano part">
                  Piano <span className="text-brass2">{stars(piano.stars)}</span>
                  {bp !== undefined ? ` ${floored(bp)}%` : ''}
                </span>
              )}
            </div>
          </button>
        );
      })}
      <div className="mt-1 text-[12px] leading-snug text-muted">
        Play along with the real recording. The chords: any rhythm, any inversion, 80% to pass. The piano part: every note counts, no pass mark.
      </div>
    </div>
  );

  let stage: React.ReactNode = run.stage;
  if (finished) {
    const f = finished;
    const ok = passed(f.raw, f.level);
    const piano = f.song.part === 'piano';
    const again = ctx.next?.();
    stage = (
      <StageBox phone={ctx.phone} className="gap-2 px-6" testid="song-result">
        <div className="h text-[14px] tracking-wide text-brass">
          {f.level.title}
          {piano && f.song.hand ? ` · ${HAND_LABEL[f.song.hand].toLowerCase()}` : ''}
        </div>
        <div className="h text-[64px] leading-none text-panel" data-testid="result-score">
          {floored(f.raw)}%
        </div>
        <div className="text-[16px] text-panel">{!f.level.pass ? 'Done! (No pass mark on the piano part: it’s your percentage.)' : ok ? `Passed! (${f.level.pass}% needed)` : `Not passed yet. You need ${f.level.pass}%. Try again!`}</div>
        <div className="text-[15px] text-line2" data-testid="song-total">
          {piano ? `Right notes on ${f.song.right} of ${f.song.total} notes (half timing, half right notes)` : `Right chord in ${f.song.right} of ${f.song.total} chords`}
          {f.song.early ? ` · stopped after ${f.song.early} bars` : ''}
          {f.song.speed ? ` · at ${f.song.speed}% speed` : ''}
        </div>
        <div className="text-[14px] text-line2">Your best on this device: {floored(f.best)}%</div>
        <div className="mt-1 flex gap-2">
          <button className="btn btn-brass" onClick={() => setFinished(null)} data-testid="try-again">
            Play it again
          </button>
          {task && again && again.mode !== 'sandbox' && (
            <button className="btn" onClick={() => ctx.goNext(again)} data-testid="next-step">
              Next: {again.label} →
            </button>
          )}
        </div>
      </StageBox>
    );
  }

  return {
    left,
    stage,
    labels,
    labelControl: { value: labels, allowed: LABEL_ORDER.slice(LABEL_ORDER.indexOf(level.labels)), set: setLabels, locked: run.running },
    lit: !finished ? run.lit : undefined,
    gutter: run.gutter || undefined,
    detector: false,
    strip: false,
    wide: true,
    navLabel: 'Songs',
  };
}
