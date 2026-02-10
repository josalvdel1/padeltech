import cv2

def list_cameras(max_tested=10):
    for i in range(max_tested):
        cap = cv2.VideoCapture(i)
        if cap.isOpened():
            # Try to get some properties
            width = cap.get(cv2.CAP_PROP_FRAME_WIDTH)
            height = cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
            fps = cap.get(cv2.CAP_PROP_FPS)
            backend = cap.getBackendName()
            
            print(f"Index {i}: {width}x{height} @ {fps} FPS (Backend: {backend})")
            
            # Try to set MJPG and see if it reports high FPS
            cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*'MJPG'))
            cap.set(cv2.CAP_PROP_FPS, 120)
            new_fps = cap.get(cv2.CAP_PROP_FPS)
            print(f"  - Configured for HFR Test: {new_fps} FPS reported")
            
            cap.release()
        else:
            print(f"Index {i}: Not available")

if __name__ == "__main__":
    list_cameras()
