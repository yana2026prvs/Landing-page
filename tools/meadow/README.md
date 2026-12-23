# Meadow layers

`split.py` cuts `assets/img/meadow.webp` into the layers used by `js/meadow.js`: grass, clouds, a mask sheet
(top half: cloud opacity, bottom half: grass) and eight butterflies. It also prints the sky gradient
coefficients that are pasted into the shader.

    pip install opencv-python-headless numpy pillow
    python tools/meadow/split.py
