from flask import Flask, render_template, jsonify, send_from_directory, Response
from capture import HFRCapture
import os
import time

app = Flask(__name__)
capture_engine = HFRCapture(device_id=0, buffer_seconds=45) # 45s sliding window

def gen_preview():
    while True:
        with capture_engine.lock:
            if capture_engine.frame_buffer:
                # Use the latest frame from the buffer for preview
                _, jpeg_frame = capture_engine.frame_buffer[-1]
                frame_bytes = jpeg_frame.tobytes()
                # print("Yielding preview frame") # Debugging
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
            else:
                # print("No frames in buffer for preview") # Debugging
                pass
        time.sleep(0.04) # ~25 FPS preview is enough

@app.route('/video_feed')
def video_feed():
    return Response(gen_preview(),
                    mimetype='multipart/x-mixed-replace; boundary=frame')

# Ensure static and clips directory exists
if not os.path.exists('static/clips'):
    os.makedirs('static/clips', exist_ok=True)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/start')
def start_capture():
    capture_engine.start()
    return jsonify({"status": "Capture started", "target_fps": capture_engine.fps})

@app.route('/stop')
def stop_capture():
    capture_engine.stop()
    return jsonify({"status": "Capture stopped"})

@app.route('/save_clip/<int:seconds>')
def save_clip(seconds):
    frames = capture_engine.get_clip(seconds)
    if not frames:
        return jsonify({"error": "No frames in buffer"}), 400
        
    filename = f"clip_{int(time.time())}.mp4"
    filepath = os.path.join('static/clips', filename)
    
    success = capture_engine.save_to_disk(filepath, frames)
    
    if success:
        # Calculate real FPS for the client
        start_ts = frames[0][0]
        end_ts = frames[-1][0]
        duration_s = (end_ts - start_ts) / 1e9
        fps = len(frames) / duration_s if duration_s > 0 else capture_engine.fps
        
        return jsonify({
            "url": f"/static/clips/{filename}",
            "fps": fps,
            "frames": len(frames)
        })
    else:
        return jsonify({"error": "Failed to save clip"}), 500

@app.route('/status')
def status():
    return jsonify({
        "running": capture_engine.running,
        "real_fps": round(capture_engine.real_fps, 2),
        "buffer_frames": len(capture_engine.frame_buffer)
    })

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5001, debug=True)
