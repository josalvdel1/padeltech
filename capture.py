import cv2
import threading
import time
from collections import deque
import numpy as np
import subprocess

class HFRCapture:
    def __init__(self, device_id=0, buffer_seconds=45, fps=180):
        self.device_id = device_id
        self.fps = fps
        self.buffer_size = buffer_seconds * fps
        self.frame_buffer = deque(maxlen=self.buffer_size)
        self.lock = threading.Lock()
        self.running = False
        
        # Initialize camera
        self.cap = cv2.VideoCapture(device_id)
        self.cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*'MJPG'))
        self.cap.set(cv2.CAP_PROP_FPS, fps)
        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
        
        # Use default camera settings for maximum purity
        self.real_fps = 0
        self.capture_thread = None

    def start(self):
        if not self.running:
            # Re-verify/Open camera to be sure
            if not self.cap.isOpened():
                print(f"Opening camera {self.device_id}...")
                self.cap.open(self.device_id)
                self.cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*'MJPG'))
                self.cap.set(cv2.CAP_PROP_FPS, self.fps)
                self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
                self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
            
            self.running = True
            self.capture_thread = threading.Thread(target=self._capture_loop, daemon=True)
            self.capture_thread.start()
            print(f"Capture thread started at {self.fps} FPS target.")

    def stop(self):
        self.running = False
        if self.capture_thread:
            self.capture_thread.join()
        self.cap.release()

    def _capture_loop(self):
        frame_count = 0
        start_time = time.perf_counter()
        
        while self.running:
            frame = None
            if self.cap.isOpened():
                # Low-latency grab
                grabbed = self.cap.grab()
                if grabbed:
                    ret, frame = self.cap.retrieve()
            else:
                # Mock mode: Generate a frame with a counter
                frame = np.zeros((480, 640, 3), dtype=np.uint8)
                cv2.putText(frame, f"MOCK HFR - Frame {frame_count}", (50, 240), 
                            cv2.FONT_HERSHEY_SIMPLEX, 1, (201, 255, 0), 2)
                cv2.putText(frame, f"Time: {time.time():.4f}", (50, 280), 
                            cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 1)
                time.sleep(1/self.fps) # Simulate HFR delay
                
            if frame is not None:
                timestamp = time.perf_counter_ns()
                
                # Compress to JPEG to save RAM (High quality 95)
                _, jpeg_frame = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 95])
                
                with self.lock:
                    self.frame_buffer.append((timestamp, jpeg_frame))
                
                frame_count += 1
                
                # Update real FPS every 100 frames
                if frame_count % 100 == 0:
                    elapsed = time.perf_counter() - start_time
                    self.real_fps = frame_count / elapsed

    def get_clip(self, seconds=5):
        num_frames = int(seconds * self.fps)
        with self.lock:
            # Get last N frames
            buffer_copy = list(self.frame_buffer)
            clip_frames = buffer_copy[-num_frames:] if len(buffer_copy) > num_frames else buffer_copy
            
        return clip_frames

    def save_to_disk(self, filename, frames):
        if not frames:
            return False
            
        # Calculate real FPS from timestamps for accuracy
        start_ts = frames[0][0]
        end_ts = frames[-1][0]
        duration_s = (end_ts - start_ts) / 1e9
        fps = len(frames) / duration_s if duration_s > 0 else self.fps
        
        # Use FFmpeg with hardware acceleration (VideoToolbox on Mac)
        # We use a high bitrate to ensure quality is maintained
        cmd = [
            'ffmpeg',
            '-y',                              # Overwrite output
            '-f', 'image2pipe',                # Input format
            '-vcodec', 'mjpeg',                # Input codec
            '-r', str(fps),                    # Input frame rate
            '-i', '-',                         # Read from stdin
            '-vcodec', 'h264_videotoolbox',    # Mac hardware encoder
            '-b:v', '50.0M',                   # Very high bitrate for maximum quality
            '-pix_fmt', 'yuv420p',             # Compatible pixel format
            filename
        ]
        
        try:
            process = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
            for _, jpeg_data in frames:
                process.stdin.write(jpeg_data.tobytes())
            process.stdin.close()
            process.wait()
            print(f"Clip processed instantly using FFmpeg: {filename}")
            return True
        except Exception as e:
            print(f"FFmpeg encoding failed: {e}")
            return False
