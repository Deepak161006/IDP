const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const pitchDisplay = document.getElementById("pitch");
const energyDisplay = document.getElementById("energy");
const emotionDisplay = document.getElementById("emotion");
const canvas = document.getElementById("waveform");
const ctx = canvas.getContext("2d");
canvas.width = canvas.offsetWidth;
canvas.height = canvas.offsetHeight;

const suggestionList = document.getElementById("suggestionList");

let audioCtx, analyser, source, dataArray, stream;
let animationId1, animationId2;

// ---- Pitch Detection ----
function autoCorrelate(buffer, sampleRate) {
  let SIZE = buffer.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.01) return -1;

  let r1 = 0, r2 = SIZE - 1, thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) if (Math.abs(buffer[i]) < thres) { r1 = i; break; }
  for (let i = 1; i < SIZE / 2; i++) if (Math.abs(buffer[SIZE - i]) < thres) { r2 = SIZE - i; break; }

  buffer = buffer.slice(r1, r2);
  SIZE = buffer.length;

  let c = new Array(SIZE).fill(0);
  for (let i = 0; i < SIZE; i++)
    for (let j = 0; j < SIZE - i; j++)
      c[i] = c[i] + buffer[j] * buffer[j + i];

  let d = 0; while (c[d] > c[d + 1]) d++;
  let maxval = -1, maxpos = -1;
  for (let i = d; i < SIZE; i++) {
    if (c[i] > maxval) { maxval = c[i]; maxpos = i; }
  }
  let T0 = maxpos;
  return sampleRate / T0;
}

// ---- Emotion Heuristic (Improved) ----
function detectEmotion(pitch, energy) {
  // Normalize pitch + energy
  if (pitch === -1) return "Neutral"; // silence

  // Emotions based on pitch (Hz) and energy (0–1)
  if (pitch < 150 && energy < 0.05) return "Sad";       // low pitch + low energy
  if (pitch < 150 && energy >= 0.05) return "Calm";     // low pitch + steady energy
  if (pitch >= 150 && pitch < 250 && energy >= 0.08) return "Happy";  // mid pitch + higher energy
  if (pitch >= 250 && energy >= 0.12) return "Angry";   // high pitch + strong energy
  return "Neutral"; // fallback
}

function getSuggestions(emotion) {
  const suggestions = {
    "Sad": [
      { text: "Uplifting Songs", url: "https://www.youtube.com/results?search_query=uplifting+songs" },
      { text: "Comedy Clips", url: "https://www.youtube.com/results?search_query=standup+comedy" }
    ],
    "Happy": [
      { text: "Party Songs", url: "https://www.youtube.com/results?search_query=party+songs" },
      { text: "Adventure Movies", url: "https://www.youtube.com/results?search_query=adventure+movies" }
    ],
    "Angry": [
      { text: "Calm Music", url: "https://www.youtube.com/results?search_query=calm+music" },
      { text: "Motivational Talks", url: "https://www.youtube.com/results?search_query=motivational+talks" }
    ],
    "Calm": [
      { text: "Relaxing Nature Sounds", url: "https://www.youtube.com/results?search_query=relaxing+nature+sounds" },
      { text: "Meditation Music", url: "https://www.youtube.com/results?search_query=meditation+music" }
    ],
    "Neutral": [
      { text: "Popular Movies", url: "https://www.youtube.com/results?search_query=popular+movies" },
      { text: "Trending Songs", url: "https://www.youtube.com/results?search_query=trending+songs" }
    ]
  };
  return suggestions[emotion] || [];
}

// ---- Waveform Drawing ----
function drawWaveform() {
  animationId1 = requestAnimationFrame(drawWaveform);
  const buffer = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(buffer);

  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "lime";
  ctx.beginPath();

  let sliceWidth = canvas.width / buffer.length;
  let x = 0;
  for (let i = 0; i < buffer.length; i++) {
    let v = buffer[i] / 128.0;
    let y = (v * canvas.height) / 2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    x += sliceWidth;
  }
  ctx.lineTo(canvas.width, canvas.height / 2);
  ctx.stroke();
}

// ---- Updates ----


// ---- Start ----
async function startListening() {
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  source = audioCtx.createMediaStreamSource(stream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  dataArray = new Float32Array(analyser.fftSize);

  update();
  drawWaveform();

  startBtn.disabled = true;
  stopBtn.disabled = false;
}

// ---- Stop ----
function stopListening() {
  if (animationId1) cancelAnimationFrame(animationId1);
  if (animationId2) cancelAnimationFrame(animationId2);

  if (source) source.disconnect();
  if (analyser) analyser.disconnect();
  if (audioCtx) audioCtx.close();

  if (stream) {
    stream.getTracks().forEach(track => track.stop());
  }

  // ✅ Keep last detected values & waveform frozen
  startBtn.disabled = false;
  stopBtn.disabled = true;
}

startBtn.addEventListener("click", startListening);
stopBtn.addEventListener("click", stopListening);


const emotionColors = {
    "Sad": "#3498db",    
    "Calm": "#2ecc71",  
    "Happy": "#f1c40f",  
    "Angry": "#e74c3c", 
    "Neutral": "#95a5a6" 
};

function update() {
  animationId2 = requestAnimationFrame(update);
  analyser.getFloatTimeDomainData(dataArray);

  let pitch = autoCorrelate(dataArray, audioCtx.sampleRate);
  let rms = Math.sqrt(dataArray.reduce((s, v) => s + v * v, 0) / dataArray.length);

  pitchDisplay.textContent = pitch !== -1 ? pitch.toFixed(2) : "--";
  energyDisplay.textContent = rms.toFixed(3);

  let emotion = detectEmotion(pitch, rms);
  emotionDisplay.textContent = emotion;

  suggestionList.innerHTML = "";
  getSuggestions(emotion).forEach(item => {
    let li = document.createElement("li");
    let a = document.createElement("a");
    a.href = item.url;
    a.target = "_blank";
    a.textContent = item.text;
    li.appendChild(a);
    suggestionList.appendChild(li);
  });
  emotionDisplay.textContent = emotion;

  document.body.style.background = emotionColors[emotion] || "#3498db";
}