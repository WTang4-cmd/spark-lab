# Voice input — design note

**Verdict: design it now, and the microphone may be shippable sooner than I first said — but only in
its on-device mode.** That qualifier is the whole document.

---

## Why it fits

The paragraph is the entire input surface. Anything that produces a paragraph produces a valid
submission, so voice changes nothing downstream: the structuring, the validation, the record and
every gate stay exactly as they are.

**Voice is an input method, not a pipeline.**

Where it earns its place: the audience is not only the field. Leaders dictating between meetings,
sales people in a car, supervisors walking a location — all of them can speak a paragraph faster
than they can type one on a phone.

---

## The constraint that decides everything

Invariant **I8**:

> Any flow of record content to a service outside the SLB estate (including a model endpoint)
> requires a recorded **egress assessment** and, where TCC applies, a classification that permits it.

**The browser API has two modes, and this is the part I had wrong at first.**

From [MDN, Using the Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API):

> By default, using speech recognition on a web page involves a **server-based** recognition engine.
> Your audio is sent to a web service for recognition processing, so it won't work offline.

> To improve privacy and performance, you can specify that speech recognition be performed **on the
> device**. This ensures that neither the audio nor the transcribed speech are sent to a third-party
> service for processing.

So:

| Mode | Audio goes | Egress? | Verdict |
|---|---|---|---|
| Web Speech, **default** | Google, Apple or Microsoft, depending on the browser | **Yes, unassessed** | **No** |
| Web Speech, **on-device** | Nowhere — stays on the machine | **None** | **Preferred, if supported** |
| Approved server-side STT | An approved service | Assessable and recordable | Fallback |
| WASM Whisper in the page | Nowhere | None | Heavy: tens of MB, fights the no-build rule |

**On-device is the best option on paper**: no egress, no server route, no dependency, and I8 is
satisfied without an assessment. Which is exactly why it has to be tested rather than assumed.

---

## ACE is not what decides where the audio goes

This is the easiest thing to get backwards, so it is stated plainly: **the destination is decided by
where transcription happens, not by whether ACE supports audio.**

| Approach | Audio ends up | Under our control | ACE involved |
|---|---|---|---|
| Web Speech, default mode | Google, Apple or Microsoft | **No** | No |
| Web Speech, on-device mode | never leaves the device | Yes | No |
| `MediaRecorder` → our server → ACE | ACE | Yes | **Only here** |
| `MediaRecorder` → our server → another STT | that service | Yes | No |
| WASM model in the page | never leaves the device | Yes | No |

**And the default browser mode bypasses our server entirely.** With `SpeechRecognition` in its
default mode the browser talks to the vendor directly: the audio never passes through our code, so
"we will route it through ACE" is not an option on that path. ACE cannot be the destination of
something we never receive.

That leaves one real decision:

**Do we need to control where the audio goes?**

- **Yes** → use `MediaRecorder`, keep the audio blob ourselves, and choose the destination. Cost: a
  little more code and a server route.
- **No** → use `SpeechRecognition`. Cost: the destination is chosen by the user's browser, which is
  the position this system exists to avoid.

**Recommendation: `MediaRecorder`.** Control is the property this project keeps choosing — the
structuring engine has a provider seam for exactly this reason, and audio deserves the same one.

### Two capabilities, not one

| Capability | Direction | Status |
|---|---|---|
| Structuring | text → JSON | already with ACE, the thirteen fields |
| Transcription | audio → text | **separate; ACE may not offer it at all** |

They are independent. If ACE has no audio, ACE can still do the structuring and the device can do
the transcription, with each link going where it should.

## The browser question, including Safari

For a fleet that is largely Apple, this is the part that matters. **The destination depends on which
browser the user opens, and on whether that browser supports on-device recognition at all.**

| Browser | Default behaviour | On-device available? |
|---|---|---|
| Chrome | Sends audio to Google | Reported in recent versions — **verify** |
| Safari / iOS | Sends audio to Apple | **Unverified** — test per OS version |
| Edge | Uses Microsoft's service | Reported — **verify** |

**I will not claim Safari's behaviour from documentation.** It depends on the iOS or macOS version,
the installed language packs, and whether the OS speech model is present. The only honest answer is
a test, and the test is five lines:

```js
const R = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!R) return console.log('no speech API in this browser');
if (R.available) {
  R.available({ langs: ['en-US', 'zh-CN'], processLocally: true })
   .then(a => console.log(a));   // 'available' | 'downloadable' | 'unavailable'
} else {
  console.log('no availability check — this browser cannot promise local processing');
}
```

Run it on a company iPhone, a company MacBook and a Windows laptop. **Three answers, and the design
follows from them — including whether the microphone appears on an iPhone at all.**

---

## The seam

Transcription becomes a provider exactly like the structuring engine. Same shape, same fallback
discipline, same versioning.

```js
TRANSCRIBE = {
  provider: 'off',       // 'off' | 'device' | 'internal' | 'onprem'
  endpoint: '/api/v1/foundry/transcribe',
  max_seconds: 120,
  language: 'en-US',
  require_local: true    // refuse to run if there is any chance the audio leaves the device
};
```

**Default is `off`.** The microphone does not appear unless a deployment turns it on, so no
environment can send audio somewhere unassessed by accident.

**`provider: 'device'` is the zero-infrastructure option, and `require_local: true` is what makes it
safe:** if the device reports that local processing is unavailable, the microphone is not offered at
all rather than quietly falling back to the vendor's servers.

The seam contract:

```js
transcribe(audioBlob) → {
  text: "the paragraph",
  confidence: 0.0–1.0,        // if the provider gives one
  provider: "device|internal|onprem",
  duration_seconds: 34,
  egress_assessment_ref: "…"  // required unless provider is 'device' or 'onprem'
}
```

**A deployment cannot enable a remote transcriber without naming the assessment that permits it.**
That is I8 enforced in code rather than in a document.

### The header that makes on-device real

The page must send:

```
Permissions-Policy: on-device-speech-recognition=(self)
```

Without it, "on-device" is a **request** rather than a guarantee, and a request that silently changes
destination is exactly the failure this design exists to prevent. **That one header is the difference
between a feature that respects I8 and one that only appears to.**

---

## Behaviour

Non-destructive, and typing always works:

1. A microphone appears inside the textarea. Nothing hidden behind a menu.
2. Press to record. A timer is visible, because people lose track of time while speaking.
3. Stop, or hit the two-minute cap. Transcription runs.
4. **The text is inserted at the cursor and left editable.** It is a draft of what they said, not a
   commitment.
5. If transcription fails: a plain notice, the textarea untouched, and they type as before. **A voice
   failure never loses work and never blocks the form.**

No live streaming transcription. A paragraph is thirty seconds; stream-as-you-speak adds state,
partial results and a cancellation problem for no benefit at this length.

**Audio is discarded after transcription.** Keeping it needs a reason, a retention period and an
owner. The one case worth designing later is a poor connection: keep a local copy until
transcription succeeds.

---

## What must be true before this ships

1. **The three device tests above**, so the microphone appears only where local processing exists.
2. **A language decision.** The base is in Chengdu. If a description is dictated in Chinese and the
   record is English, transcription has to handle the mix — or the feature serves only the people who
   already type English, who do not need it.
3. **A retention decision** if any path keeps audio.
4. **A recorded egress assessment** — only if a remote path is enabled for devices without local
   processing.

**Point 2 is not a detail.** It decides whether this helps the people it is aimed at.

---

## What can be built now, and what cannot

| Piece | Depends on | Effort |
|---|---|---|
| Microphone UI, states, timer, edit-in-place | nothing | half a day |
| The `transcribe()` seam, `provider: 'off'` default | nothing | half a day |
| On-device path with `available()` gating | the three device tests | half a day |
| Server route `/api/v1/foundry/transcribe` | nothing (stub) | half a day |
| Remote transcription | egress assessment + approved service | days, once approved |

The visible feature can exist and be demonstrated against a stubbed transcriber now — the same
pattern the structuring engine uses while ACE decides.

---

## The question to ask

To whoever owns speech services internally, possibly in the same conversation as ACE:

> We need transcription for a short recording of a staff member describing a work problem, thirty to
> sixty seconds, one speaker, not real-time. It may be dictated in Chinese and needs to produce
> English. Does an approved internal route exist, or should this be an on-premises model? And if a
> device cannot process speech locally, what would the egress assessment require?

**Ask it with the ACE question.** Two endpoints, one conversation, one evaluation.
