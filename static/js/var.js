let currentFPS = 180;
let isPlaying = false;
let statusInterval;

const video = document.getElementById('varVideo');
const btnStart = document.getElementById('btnStart');
const btnSave = document.getElementById('btnSave');
const btnPrevFrame = document.getElementById('btnPrevFrame');
const btnNextFrame = document.getElementById('btnNextFrame');
const btnPrev10 = document.getElementById('btnPrev10');
const btnNext10 = document.getElementById('btnNext10');
const btnPlayPause = document.getElementById('btnPlayPause');
const btnBack = document.getElementById('btnBack');
const liveFeed = document.getElementById('liveFeed');
const liveFPS = document.getElementById('liveFPS');
const liveView = document.getElementById('liveView');
const analysisView = document.getElementById('analysisView');
const timelineContainer = document.getElementById('timelineContainer');
const timelineSlider = document.getElementById('timelineSlider');
const currentTimeDisplay = document.getElementById('currentTime');
const frameCounter = document.getElementById('frameCounter');
const liveBadge = document.getElementById('liveBadge');

// --- Signal Controls ---

btnStart.addEventListener('click', async () => {
    const response = await fetch('/start');
    const data = await response.json();
    startStatusPolling();

    // Show Live Feed and Badge
    liveFeed.src = "/video_feed";
    liveBadge.classList.remove('hidden');
    btnStart.disabled = true;
    btnSave.disabled = false;
});

btnSave.addEventListener('click', async () => {
    btnSave.textContent = "PROCESANDO VAR...";
    const response = await fetch('/save_clip/10');
    const data = await response.json();

    if (data.url) {
        // Load clip and switch to Analysis screen
        video.src = data.url;
        currentFPS = data.fps;
        video.load();

        btnSave.textContent = "GENERAR REPETICIÓN (VAR)";
        switchView('analysis');
    }
});

btnBack.addEventListener('click', async () => {
    switchView('live');
    if (document.fullscreenElement) {
        document.exitFullscreen();
    }

    // Check if we are still recording and restore feed
    const response = await fetch('/status');
    const data = await response.json();
    if (data.running) {
        liveFeed.src = "/video_feed";
        liveBadge.classList.remove('hidden');
    } else {
        liveFeed.src = "";
        liveBadge.classList.add('hidden');
    }
});

function switchView(mode) {
    if (mode === 'analysis') {
        liveView.classList.add('hidden');
        analysisView.classList.remove('hidden');

        // Automatic full screen
        if (analysisView.requestFullscreen) {
            analysisView.requestFullscreen().catch(err => {
                console.warn("Fullscreen automatico bloqueado por el navegador:", err.message);
            });
        }
    } else {
        liveView.classList.remove('hidden');
        analysisView.classList.add('hidden');
        video.pause();
        btnPlayPause.textContent = "▶";
    }
}

function startStatusPolling() {
    if (statusInterval) clearInterval(statusInterval);
    statusInterval = setInterval(async () => {
        try {
            const response = await fetch('/status');
            const data = await response.json();
            liveFPS.textContent = `${Math.round(data.real_fps)} FPS`;

            // Sync UI state with server
            if (data.running) {
                btnStart.disabled = true;
                btnSave.disabled = false;

                const isLiveVisible = !liveView.classList.contains('hidden');
                const isFeedActive = liveFeed.src.includes('/video_feed');

                if (isLiveVisible && !isFeedActive) {
                    console.log("Resuming live feed...");
                    liveFeed.src = "/video_feed";
                    liveBadge.classList.remove('hidden');
                }
            }
        } catch (e) {
            console.error("Status polling failed", e);
        }
    }, 1000);
}

// Start polling immediately to catch existing state
startStatusPolling();

// --- Playback Logic ---

timelineSlider.addEventListener('input', () => {
    video.pause();
    const time = (timelineSlider.value / 100) * video.duration;
    video.currentTime = time;
    btnPlayPause.textContent = "▶";
    updateUIInfo();
});

btnPlayPause.addEventListener('click', () => {
    if (video.paused) {
        video.play();
        btnPlayPause.textContent = "⏸";
    } else {
        video.pause();
        btnPlayPause.textContent = "▶";
    }
});

btnNextFrame.addEventListener('click', () => {
    video.pause();
    video.currentTime += (1 / currentFPS);
    updateUIInfo();
});

btnNext10.addEventListener('click', () => {
    video.pause();
    video.currentTime += (10 / currentFPS);
    updateUIInfo();
});

btnPrevFrame.addEventListener('click', () => {
    video.pause();
    video.currentTime -= (1 / currentFPS);
    updateUIInfo();
});

btnPrev10.addEventListener('click', () => {
    video.pause();
    video.currentTime -= (10 / currentFPS);
    updateUIInfo();
});

document.querySelectorAll('.btn-speed').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const speed = parseFloat(e.target.dataset.speed);
        video.playbackRate = speed;

        document.querySelectorAll('.btn-speed').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
    });
});

video.addEventListener('timeupdate', () => {
    if (!video.paused) {
        const progress = (video.currentTime / video.duration) * 100;
        timelineSlider.value = progress;
    }
    updateUIInfo();
});

function updateUIInfo() {
    const time = video.currentTime;

    const absTime = Math.abs(time);
    const minutes = Math.floor(absTime / 60);
    const seconds = Math.floor(absTime % 60);
    const ms = Math.floor((absTime % 1) * 1000);

    currentTimeDisplay.textContent =
        `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;

    const currentFrame = Math.floor(time * currentFPS);
    frameCounter.textContent = `Frame: ${currentFrame}`;
}
