# Voice input — design note

**Verdict: design it now, do not ship the microphone until the audio path is decided.**

The microphone button is the easy part. Where the audio goes is the whole question, and it is
already answered by an invariant this system enforces.

---

## Why it fits

The paragraph is the entire input surface. Anything that produces a paragraph produces a valid
submission, so voice changes nothing downstream: the structuring, the validation, the record and
every gate stay exactly as they are.

**Voice is an input method, not a pipeline.**

Where it earns its place: the audience is not only the field. Leaders dictating between meetings,
sales people in a car, supervisors walking a location — all of them can speak a paragraph faster
than they can type one on a phone. **The value is highest where the keyboard is worst**, and that is
a question for the users rather than an assumption for the design.

---

## The constraint that decides everything

Invariant **I8**:

> Any flow of record content to a service outside the SLB estate (including a model endpoint)
> requires a recorded **egress assessment** and, where TCC applies, a classification that permits it.

**The obvious implementation is therefore excluded.** The browser's Web Speech API
(`webkitSpeechRecognition`) is one line of code and works today — and in Chrome it sends the audio
to Google. That is record content leaving the estate with no assessment, which is exactly what I8
forbids. It would be a violation built into the first commit.

So there are three honest paths, and only one of them is compatible with the architecture as it
stands:

| Path | Audio goes | Egress? | Verdict |
|---|---|---|---|
| Web Speech API in the browser | Google / Microsoft | **Yes, unassessed** | **No** |
| Server-side call to an approved STT | An approved service | Assessable, recordable | **Preferred** |
| On-device transcription (WASM Whisper) | Nowhere | **None** | Clean, but heavy |

**On-device is the only path that avoids the question entirely**, and it fights the architecture:
a Whisper model is tens of megabytes, and this project has no build step and no dependencies by
design. Worth keeping in mind as a fallback if no STT service can be approved.

---

## The seam

Transcription becomes a provider exactly like the structuring engine. Same shape, same fallback
discipline, same versioning.

```js
TRANSCRIBE = {
  provider: 'off'      // 'off' | 'internal' | 'onprem'   — never a browser speech API
  endpoint: '/api/v1/foundry/transcribe',
  max_seconds: 120,
  language: 'en-US'
};
```

**Default is `off`.** The microphone does not appear at all unless a deployment turns it on, so no
environment can accidentally send audio somewhere unassessed.

The seam contract:

```js
transcribe(audioBlob) → {
  text: "the paragraph",
  confidence: 0.0–1.0,        // if the provider gives one
  provider: "internal|onprem",
  duration_seconds: 34,
  egress_assessment_ref: "…"  // required when provider is not on-premises
}
```

The last field is the point. **A deployment cannot enable a remote transcriber without naming the
assessment that permits it.** That is I8 enforced in code rather than in a document.

---

## Behaviour

Non-destructive, and typing always works:

1. A microphone appears inside the textarea. Nothing is hidden behind a menu.
2. Press to record. A timer is visible, because people lose track of time when speaking.
3. Stop, or hit the two-minute cap. The recording is transcribed.
4. **The text is inserted at the cursor and left editable.** It is a draft of what they said, not a
   commitment. They can correct it before generating anything.
5. If transcription fails: a plain notice, the textarea is untouched, and they type as before.
   **A voice failure never loses work and never blocks the form.**

No live streaming transcription. A paragraph is thirty seconds; stream-as-you-speak adds state,
partial results and a cancellation problem for no benefit at this length.

**Audio is discarded after transcription by default.** Keeping it is a decision that needs a
reason, a retention period and an owner. If the connection is poor, keeping a local copy until
transcription succeeds is the one case worth designing later.

---

## What must be true before this ships

1. **An approved speech-to-text path.** Either an SLB-internal service, or an on-premises model.
   This is the same question shape as ACE, and it may be the same answer.
2. **An egress assessment** recorded against the deployment, if the service is outside the estate.
3. **A retention decision** — whether audio is kept at all, and by whom it may be deleted.
4. **A language decision.** The base is in Chengdu. If a visitor description is dictated in Chinese
   and the record is English, transcription has to handle the mix, or the feature serves only the
   people who type English anyway.

**Point 4 is not a detail.** It decides whether this feature helps the people it is aimed at.

---

## What can be built now, and what cannot

| Piece | Depends on | Effort |
|---|---|---|
| Microphone UI, states, timer, edit-in-place | nothing | half a day |
| The `transcribe()` seam with an `off` default | nothing | half a day |
| Server route `/api/v1/foundry/transcribe` | nothing (stub) | half a day |
| Actual transcription | **the four items above** | days, once approved |

So the visible feature can exist and be demonstrated with a stubbed transcriber, in the same way
the structuring engine runs on a deterministic engine while ACE decides. **That is the pattern this
project already uses, and it is the honest way to show it:** the button works, and the screen says
which transcriber produced the text.

---

## The question to ask

To whoever owns speech services internally, and possibly ACE, since it is the same class of ask:

> We need a transcription endpoint for a short recording of a staff member describing a work
> problem, thirty to sixty seconds, one speaker. Not real-time. It may be dictated in Chinese and
> needs to produce English, or it may be English throughout. Does an approved route exist internally,
> or should this be an on-premises model? And what would the egress assessment look like if the
> service is outside the estate?

**Ask it together with the ACE question.** Two endpoints, one conversation, one evaluation — and if
ACE already handles audio, both answers arrive at once.
