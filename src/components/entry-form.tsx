"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { SpotifyPicker } from "@/components/music/spotify-picker";
import { MediaView } from "@/components/media-view";
import { updateEntry, writeEntry } from "@/lib/garden/actions";
import { catalog, peonySteps, type FlowerType } from "@/lib/garden/catalog";
import { readDraft, saveDraft } from "@/lib/garden/drafts";
import { characters, draftValid, ENTRY_TEXT_LIMIT, entryPayload, SONG_FIELD_LIMIT, type Draft } from "@/lib/garden/entry-draft";
import type { Entry, GardenState, Plant, Written } from "@/lib/garden/model";
import { MOOD_NOTE_LIMIT, moods, OTHER_MOOD, toggleMood } from "@/lib/garden/moods";
import { questionFor } from "@/lib/garden/questions";
import { preparePhoto, uploadPrivate } from "@/lib/media/photo";
import { useVoiceRecorder, voiceTime } from "@/lib/media/use-voice-recorder";

type Common = { type: FlowerType; spotify: boolean };
type Props = Common & (
  | { entry: Entry; onSaved: (entry: Entry) => void; onCancel: () => void; state?: never; plant?: never }
  | { entry?: never; state: GardenState; plant: Plant | null; onSaved: (written: Written) => void; onCancel?: never }
);

/** Writes a new entry, or edits a saved one. New words are kept on this device until saved. */
export function EntryForm({ type, spotify, entry, state, plant, onSaved, onCancel }: Props) {
  const item = catalog[type];
  const user = state?.garden.user_id ?? "";
  const [draft, setDraft] = useState<Draft>(() => (entry ? Object.fromEntries(Object.entries(entry.payload).filter(([k]) => k !== "step")) : readDraft(user, type)));
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const voice = useVoiceRecorder();
  const requestId = useRef("");
  const uploaded = useRef<{ file: File; path: string } | null>(null);
  const saved = useRef(false);

  const question = entry ? entry.payload.question : questionFor(state!.garden_day);
  const step = peonySteps[Math.min((entry ? Number(entry.payload.step) - 1 : (plant?.growth ?? 0)) || 0, 3)]!;
  const ask = type === "daisy" ? question : type === "peony" ? step.ask : item.ask;
  const placeholder = type === "peony" ? step.placeholder : item.placeholder;
  const media = type === "sunflower" || type === "bluebell";
  const file = type === "sunflower" ? photo?.file : type === "bluebell" ? voice.file : null;
  const needsIntention = type === "dandelion" && !entry && !plant;
  const closed = type === "moonflower" && !entry && !state!.moonflower_open;

  const full: Draft = { ...draft, ...(type === "daisy" && question ? { question } : {}), ...(media && !entry ? { path: file ? "pending" : "" } : {}) };
  const ready = draftValid(type, full) && (!needsIntention || (!!draft.intention?.trim() && characters(draft.intention.trim()) <= 500));
  const set = (key: string, value: string) => setDraft((old) => ({ ...old, [key]: value }));

  useEffect(() => {
    if (entry || saved.current) return;
    const timer = setTimeout(() => saveDraft(user, type, draft), 250);
    return () => clearTimeout(timer);
  }, [draft, entry, type, user]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy || closed) return;
    setError(null);
    setBusy("Saving…");
    try {
      if (entry) {
        const result = await updateEntry(entry.id, entryPayload(type, full));
        return result.ok ? onSaved(result.data) : setError(result.error);
      }
      let path = "";
      if (file) {
        // A retry after a failed save reuses the finished upload.
        if (uploaded.current?.file !== file) {
          setBusy("Uploading…");
          uploaded.current = { file, path: await uploadPrivate(file, user) };
          setBusy("Saving…");
        }
        path = uploaded.current.path;
      }
      // One ID per attempt at this entry, so a lost reply never saves it twice.
      requestId.current ||= crypto.randomUUID();
      const result = await writeEntry({ requestId: requestId.current, type, payload: entryPayload(type, { ...full, path }), intention: needsIntention ? draft.intention : undefined });
      if (!result.ok) return setError(result.error);
      saved.current = true;
      saveDraft(user, type, null);
      onSaved(result.data);
    } catch {
      setError(file ? "The upload didn’t finish. Nothing was lost; try again." : "That didn’t go through. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function choosePhoto(chosen: File | undefined) {
    if (!chosen) return;
    setError(null);
    setBusy("Preparing photo…");
    try {
      const prepared = await preparePhoto(chosen);
      setPhoto({ file: prepared, url: URL.createObjectURL(prepared) });
    } catch {
      setError("This photo couldn’t be opened. Try a JPEG or PNG.");
    } finally {
      setBusy(null);
    }
  }

  const showText = type !== "cactus" && type !== "hydrangea";
  return (
    <form className="stack" onSubmit={submit}>
      {closed && <p>The moonflower opens at 10 p.m. and closes at 4 a.m. You can start here now; your words will wait.</p>}
      {needsIntention && (
        <label className="field">
          What do you intend?
          <input className="input" value={draft.intention ?? ""} maxLength={500} placeholder="Something you want to come true" onChange={(e) => set("intention", e.target.value)} />
        </label>
      )}
      {type === "dandelion" && plant && <p><span className="soft">Your intention: </span><strong>{plant.intention}</strong></p>}
      {type === "cactus" && !entry && <p className="asked">{item.ask}</p>}
      {type === "cactus" && entry && <p>There’s nothing to edit on this one.</p>}

      {type === "hydrangea" && (
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <legend className="asked" style={{ marginBottom: 12 }}>{ask} <span className="soft small">Pick one, or two to blend.</span></legend>
          <div className="moods">
            {moods.map((mood) => (
              <button type="button" className="mood" key={mood.key} aria-pressed={draft.mood === mood.key || draft.mood2 === mood.key} onClick={() => setDraft((d) => toggleMood(d, mood.key))}>
                <i style={{ background: mood.color }} />{mood.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn quiet" aria-pressed={draft.mood === OTHER_MOOD} onClick={() => setDraft((d) => toggleMood(d, OTHER_MOOD))}>{draft.mood === OTHER_MOOD ? "Something else, described below" : "Something else"}</button>
          <label className="field">
            {draft.mood === OTHER_MOOD ? "Describe it" : "A few words (optional)"}
            <input className="input" value={draft.note ?? ""} maxLength={MOOD_NOTE_LIMIT} onChange={(e) => set("note", e.target.value)} />
          </label>
        </fieldset>
      )}

      {type === "tulip" && (
        <>
          {spotify && <SpotifyPicker onChoose={(t) => setDraft((d) => ({ ...d, title: t.title, artist: t.artist, url: t.url }))} />}
          <label className="field">Song<input className="input" value={draft.title ?? ""} maxLength={SONG_FIELD_LIMIT} onChange={(e) => set("title", e.target.value)} /></label>
          <label className="field">Artist<input className="input" value={draft.artist ?? ""} maxLength={SONG_FIELD_LIMIT} onChange={(e) => set("artist", e.target.value)} /></label>
          <label className="field">Link<input className="input" type="url" inputMode="url" value={draft.url ?? ""} maxLength={512} placeholder="https://" onChange={(e) => set("url", e.target.value)} /></label>
        </>
      )}

      {type === "sunflower" && (entry ? <MediaView path={entry.payload.path!} kind="photo" alt={entry.payload.text} /> : (
        <div className="stack tight">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="photo" src={photo.url} alt="The photo you chose" />
          )}
          <label className={photo ? "btn quiet" : "drop"} style={{ cursor: "pointer" }}>
            <span className={photo ? "" : "btn"}>{photo ? "Choose another photo" : "Add a photo"}</span>
            {!photo && <span className="soft small">Location details are removed before it’s saved.</span>}
            <input className="sr" type="file" accept="image/*" onChange={(e) => { void choosePhoto(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>
      ))}

      {type === "bluebell" && (entry ? <MediaView path={entry.payload.path!} kind="voice" /> : (
        <div className="recorder">
          <p className="clock" aria-hidden={voice.phase === "recording"}>{voiceTime(voice.elapsedMs)}</p>
          <p className="soft small" role="status">{{ idle: "Up to five minutes", requesting: "Waiting for your microphone…", recording: "Recording", paused: "Paused", stopping: "Finishing…", review: "Listen back before you save" }[voice.phase]}</p>
          {voice.preview && <audio controls src={voice.preview} data-garden-voice />}
          <div className="row">
            {voice.phase === "idle" && <button type="button" className="btn" onClick={() => void voice.start()}>Record</button>}
            {voice.phase === "recording" && voice.canPause && <button type="button" className="btn quiet" onClick={voice.pause}>Pause</button>}
            {voice.phase === "paused" && <button type="button" className="btn quiet" onClick={voice.resume}>Resume</button>}
            {(voice.phase === "recording" || voice.phase === "paused") && <button type="button" className="btn" onClick={voice.stop}>Stop</button>}
            {voice.phase === "review" && <button type="button" className="btn quiet" onClick={voice.discard}>Record again</button>}
          </div>
          {voice.error && <p className="error" role="alert">{voice.error}</p>}
        </div>
      ))}

      {showText && (
        <label className="field">
          {media || type === "tulip" ? placeholder : ask}
          <textarea className="input" style={media || type === "tulip" ? { minHeight: "4.5rem" } : undefined} value={draft.text ?? ""} placeholder={media || type === "tulip" ? undefined : placeholder} onChange={(e) => set("text", e.target.value)} />
          {characters(draft.text) > ENTRY_TEXT_LIMIT - 500 && <span className="small soft">{(ENTRY_TEXT_LIMIT - characters(draft.text)).toLocaleString("en")} characters left</span>}
        </label>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        {!(type === "cactus" && entry) && <button className="btn" style={{ flex: 1 }} disabled={!ready || !!busy || closed}>{busy ?? (entry ? "Save changes" : type === "cactus" ? "I showed up" : "Save entry")}</button>}
        {onCancel && <button type="button" className="btn quiet" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
