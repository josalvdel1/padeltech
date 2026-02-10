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
    const loaderOverlay = document.getElementById('loaderOverlay');
    const loaderStatus = document.getElementById('loaderStatus');
    const downloadInfo = document.getElementById('downloadInfo');
    const downloadProgress = document.getElementById('downloadProgress');
    const progressPercent = document.getElementById('progressPercent');
    const progressSize = document.getElementById('progressSize');

    // 1. Initial State: Processing on server
    loaderOverlay.classList.remove('hidden');
    loaderStatus.textContent = "PROCESANDO VIDEO...";
    downloadInfo.classList.add('hidden');
    btnSave.disabled = true;

    try {
        const response = await fetch('/save_clip/45');
        const data = await response.json();

        if (data.url) {
            // 2. Download phase: Track progress with XHR
            loaderStatus.textContent = "DESCARGANDO CLIP...";
            downloadInfo.classList.remove('hidden');

            const xhr = new XMLHttpRequest();
            xhr.open('GET', data.url, true);
            xhr.responseType = 'blob';

            xhr.onprogress = (event) => {
                if (event.lengthComputable) {
                    const percent = (event.loaded / event.total) * 100;
                    downloadProgress.value = percent;
                    progressPercent.textContent = `${Math.round(percent)}%`;

                    const loadedMB = (event.loaded / (1024 * 1024)).toFixed(1);
                    const totalMB = (event.total / (1024 * 1024)).toFixed(1);
                    progressSize.textContent = `${loadedMB}MB / ${totalMB}MB`;
                }
            };

            xhr.onload = () => {
                if (xhr.status === 200) {
                    const blob = xhr.response;
                    const url = URL.createObjectURL(blob);

                    video.src = url;
                    currentFPS = data.fps;
                    video.load();

                    loaderOverlay.classList.add('hidden');
                    switchView('analysis');
                }
            };

            xhr.send();
        } else {
            alert("Error al procesar el VAR: " + (data.error || "Desconocido"));
            loaderOverlay.classList.add('hidden');
            btnSave.disabled = false;
        }
    } catch (err) {
        console.error("VAR generation failed", err);
        loaderOverlay.classList.add('hidden');
        btnSave.disabled = false;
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

video.addEventListener('loadedmetadata', updateUIInfo);

video.addEventListener('timeupdate', () => {
    if (!video.paused) {
        const progress = (video.currentTime / video.duration) * 100;
        timelineSlider.value = progress;
    }
    updateUIInfo();
});

function formatTime(time) {
    const absTime = Math.abs(time);
    const minutes = Math.floor(absTime / 60);
    const seconds = Math.floor(absTime % 60);
    const ms = Math.floor((absTime % 1) * 1000);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
}

function updateUIInfo() {
    const time = video.currentTime;
    const duration = video.duration || 0;

    currentTimeDisplay.textContent = `${formatTime(time)} / ${formatTime(duration)}`;

    const currentFrame = Math.floor(time * currentFPS);
    const totalFrames = Math.floor(duration * currentFPS);
    frameCounter.textContent = `Frame: ${currentFrame} / ${totalFrames}`;
}
