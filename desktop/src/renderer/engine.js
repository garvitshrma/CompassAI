// Runs in a hidden window. Records the microphone while push-to-talk is held
// and speaks replies with the voices installed in Windows (free, offline).

let stream = null;
let recorder = null;
let chunks = [];
let startedAt = 0;
let cancelled = false;
let meterTimer = 0;
let audioContext = null;
let stopRequested = null; // set if push-to-talk ends before the mic is open

async function startRecording() {
  cancelled = false;
  stopRequested = null;
  chunks = [];
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    });
  } catch (error) {
    window.engine.send("record:error", `Couldn't use the microphone: ${error.message}`);
    return;
  }
  const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
  recorder = new MediaRecorder(stream, { mimeType: mime });
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  recorder.onstop = async () => {
    stopMeter();
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    if (cancelled) return;
    const blob = new Blob(chunks, { type: "audio/webm" });
    const buffer = await blob.arrayBuffer();
    window.engine.send("record:done", { audio: buffer, durationMs: Date.now() - startedAt });
  };
  startedAt = Date.now();
  recorder.start(250);
  startMeter(stream);
  if (stopRequested !== null) stopRecording(stopRequested);
}

function stopRecording(cancel = false) {
  if (!recorder) {
    stopRequested = cancel; // the mic is still opening; stop as soon as it does
    return;
  }
  cancelled = cancel;
  stopRequested = null;
  if (recorder.state !== "inactive") recorder.stop();
  recorder = null;
}

// Live loudness for the waveform next to the cursor.
function startMeter(source) {
  audioContext = new AudioContext();
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  audioContext.createMediaStreamSource(source).connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);
  meterTimer = setInterval(() => {
    analyser.getByteTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
    const level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
    window.engine.send("level", level);
  }, 50);
}

function stopMeter() {
  clearInterval(meterTimer);
  meterTimer = 0;
  audioContext?.close().catch(() => {});
  audioContext = null;
}

// ---- speech ------------------------------------------------------------
function voiceList() {
  return speechSynthesis.getVoices().map((voice) => ({ name: voice.name, lang: voice.lang, local: voice.localService }));
}

function pickVoice(name) {
  const voices = speechSynthesis.getVoices();
  return voices.find((voice) => voice.name === name)
    || voices.find((voice) => /natural/i.test(voice.name) && /^en/i.test(voice.lang))
    || voices.find((voice) => /^en/i.test(voice.lang))
    || voices[0];
}

function speak({ text, voiceName }) {
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(voiceName);
  if (voice) utterance.voice = voice;
  utterance.rate = 1.05;
  utterance.onstart = () => window.engine.send("speak:start");
  utterance.onend = () => window.engine.send("speak:end");
  utterance.onerror = () => window.engine.send("speak:end");
  speechSynthesis.speak(utterance);
}

window.engine.on("record:start", startRecording);
window.engine.on("record:stop", () => stopRecording(false));
window.engine.on("record:cancel", () => stopRecording(true));
window.engine.on("speak", speak);
window.engine.on("speak:stop", () => speechSynthesis.cancel());
window.engine.on("voices:get", () => window.engine.send("voices", voiceList()));
speechSynthesis.onvoiceschanged = () => window.engine.send("voices", voiceList());
