// ============================================
// Main Application Entry Point
// ============================================

(function() {
    'use strict';

    // Shorthand references to namespace modules
    var Color = window.ColorApp.Color;
    var Wheel = window.ColorApp.Wheel;
    var Cube = window.ColorApp.Cube;
    var Cylinder = window.ColorApp.Cylinder;

    // ============================================
    // DOM Elements
    // ============================================

    var rgbCanvas = document.getElementById('rgbCanvas');
    var hsvCanvas = document.getElementById('hsvCanvas');
    var cubeCanvas = document.getElementById('cubeCanvas');
    var cylinderCanvas = document.getElementById('cylinderCanvas');

    var tSlider = document.getElementById('tSlider');
    var tValueDisplay = document.getElementById('tValue');

    var swatchA = document.getElementById('swatchA');
    var swatchB = document.getElementById('swatchB');
    var rgbADisplay = document.getElementById('rgbA');
    var rgbBDisplay = document.getElementById('rgbB');
    var hsvADisplay = document.getElementById('hsvA');
    var hsvBDisplay = document.getElementById('hsvB');

    var valueBarTrackA = document.getElementById('valueBarTrackA');
    var valueBarTrackB = document.getElementById('valueBarTrackB');
    var valueBarGradientA = document.getElementById('valueBarGradientA');
    var valueBarGradientB = document.getElementById('valueBarGradientB');
    var valueBarThumbA = document.getElementById('valueBarThumbA');
    var valueBarThumbB = document.getElementById('valueBarThumbB');

    var rgbBlendSwatch = document.getElementById('rgbBlendSwatch');
    var hsvBlendSwatch = document.getElementById('hsvBlendSwatch');
    var rgbBlendRgb = document.getElementById('rgbBlendRgb');
    var rgbBlendHsv = document.getElementById('rgbBlendHsv');
    var hsvBlendRgb = document.getElementById('hsvBlendRgb');
    var hsvBlendHsv = document.getElementById('hsvBlendHsv');

    // ============================================
    // Application State
    // ============================================

    var colorA = [255, 0, 0];
    var colorB = [0, 255, 255];
    var t = parseFloat(tSlider.value);

    // Shadow HSV state — preserves hue/sat when V=0 (where rgb2hsv loses info)
    var stateA = { h: 0, s: 1, v: 1 };
    var stateB = { h: 0.5, s: 1, v: 1 };

    var hueDirection = 'shortest';
    var spiralRevolutions = 1;

    var draggingDot = null;
    var activeCanvas = null;
    var draggingValueBar = null;

    // Cube state
    var cubeRotationX = 2.66;
    var cubeRotationY = -3.14;
    var cubeRotationZ = 0;
    var cubeZoom = 2.33;
    var ZOOM_MIN = 2.0;
    var ZOOM_MAX = 8.0;
    var isDraggingCube = false;
    var lastCubeMouseX, lastCubeMouseY;
    var lastPinchDistance = 0;

    // Cylinder state
    var cylinderRotationX = 0.618;
    var cylinderRotationY = 0;
    var cylinderRotationZ = 0;
    var cylinderZoom = 2.1;
    var isDraggingCylinder = false;
    var lastCylinderMouseX, lastCylinderMouseY;
    var lastCylinderPinchDistance = 0;

    // ============================================
    // Initialize WebGL Contexts
    // ============================================

    var rgbCtx = Wheel.createWheelContext(rgbCanvas, 0);
    var hsvCtx = Wheel.createWheelContext(hsvCanvas, 1);
    Cube.initCube(cubeCanvas);
    Cylinder.initCylinder(cylinderCanvas);

    // ============================================
    // Update Function
    // ============================================

    function update() {
        Wheel.renderWheel(rgbCtx, colorA, colorB, t, hueDirection, spiralRevolutions);
        Wheel.renderWheel(hsvCtx, colorA, colorB, t, hueDirection, spiralRevolutions);

        var rgbResult = Color.lerpRGB(colorA, colorB, t);
        var hsvResult = Color.lerpHSV(colorA, colorB, t, hueDirection, spiralRevolutions);

        rgbBlendSwatch.style.backgroundColor = Color.rgbToCss(rgbResult);
        hsvBlendSwatch.style.backgroundColor = Color.rgbToCss(hsvResult);
        rgbBlendRgb.textContent = Color.rgbToCss(rgbResult);
        rgbBlendHsv.textContent = Color.hsvToCss(rgbResult);
        hsvBlendRgb.textContent = Color.rgbToCss(hsvResult);
        hsvBlendHsv.textContent = Color.hsvToCss(hsvResult);

        swatchA.style.backgroundColor = Color.rgbToCss(colorA);
        swatchB.style.backgroundColor = Color.rgbToCss(colorB);
        rgbADisplay.textContent = Color.rgbToCss(colorA);
        rgbBDisplay.textContent = Color.rgbToCss(colorB);
        hsvADisplay.textContent = Color.hsvToCss(colorA);
        hsvBDisplay.textContent = Color.hsvToCss(colorB);

        tValueDisplay.textContent = t.toFixed(2);

        Cube.renderCube(cubeCanvas, rgbCanvas, colorA, colorB, t, cubeRotationX, cubeRotationY, cubeRotationZ, cubeZoom);
        Cylinder.renderCylinder(cylinderCanvas, rgbCanvas, colorA, colorB, t, hueDirection, spiralRevolutions, cylinderRotationX, cylinderRotationY, cylinderRotationZ, cylinderZoom);

        updateValueBars();
    }

    // ============================================
    // Interaction Helpers
    // ============================================

    function getClientCoords(event) {
        if (event.touches && event.touches.length > 0) {
            return { clientX: event.touches[0].clientX, clientY: event.touches[0].clientY };
        }
        return { clientX: event.clientX, clientY: event.clientY };
    }

    function getColorFromCanvas(canvas, event, dot) {
        var coords = getClientCoords(event);
        var rect = canvas.getBoundingClientRect();
        var x = ((coords.clientX - rect.left) / rect.width) * 2 - 1;
        var y = -(((coords.clientY - rect.top) / rect.height) * 2 - 1);

        var dist = Math.sqrt(x * x + y * y);
        if (dist > Wheel.WHEEL_SCALE) return null;

        var hue = 0.25 - Math.atan2(y, x) / (2 * Math.PI);
        if (hue < 0) hue += 1;
        if (hue >= 1) hue -= 1;
        var sat = Math.min(dist / Wheel.WHEEL_SCALE, 1);

        var state = (dot === 'A') ? stateA : stateB;
        state.h = hue;
        state.s = sat;

        return Color.hsv2rgb(hue, sat, state.v);
    }

    function getDotPositions(mode) {
        var hA = stateA.h, sA = stateA.s;
        var hB = stateB.h, sB = stateB.s;

        var angleA = (0.25 - hA) * 2 * Math.PI;
        var posA = {
            x: Math.cos(angleA) * sA * Wheel.WHEEL_SCALE,
            y: Math.sin(angleA) * sA * Wheel.WHEEL_SCALE
        };

        var angleB = (0.25 - hB) * 2 * Math.PI;
        var posB = {
            x: Math.cos(angleB) * sB * Wheel.WHEEL_SCALE,
            y: Math.sin(angleB) * sB * Wheel.WHEEL_SCALE
        };

        var posT;
        if (mode === 0) {
            posT = {
                x: posA.x + (posB.x - posA.x) * t,
                y: posA.y + (posB.y - posA.y) * t
            };
        } else {
            var hueA = hA;
            var hueB = hB;

            if (hueDirection === 'shortest') {
                var hueDiff = hueB - hueA;
                if (hueDiff > 0.5) hueA += 1;
                else if (hueDiff < -0.5) hueB += 1;
            } else if (hueDirection === 'clockwise') {
                if (hueB <= hueA) hueB += 1;
            } else if (hueDirection === 'counter') {
                if (hueB >= hueA) hueA += 1;
            } else if (hueDirection === 'spiralCW') {
                if (hueB <= hueA) hueB += 1;
                hueB += spiralRevolutions;
            } else if (hueDirection === 'spiralCCW') {
                if (hueB >= hueA) hueA += 1;
                hueA += spiralRevolutions;
            }

            var h = ((hueA + (hueB - hueA) * t) % 1 + 1) % 1;
            var s = sA + (sB - sA) * t;
            var angleT = (0.25 - h) * 2 * Math.PI;
            posT = {
                x: Math.cos(angleT) * s * Wheel.WHEEL_SCALE,
                y: Math.sin(angleT) * s * Wheel.WHEEL_SCALE
            };
        }

        return { posA: posA, posB: posB, posT: posT, hA: hA, sA: sA, hB: hB, sB: sB };
    }

    function checkDotClick(canvas, event) {
        var coords = getClientCoords(event);
        var rect = canvas.getBoundingClientRect();
        var x = ((coords.clientX - rect.left) / rect.width) * 2 - 1;
        var y = -(((coords.clientY - rect.top) / rect.height) * 2 - 1);

        var mode = canvas === rgbCanvas ? 0 : 1;
        var positions = getDotPositions(mode);

        var distA = Math.sqrt(Math.pow(x - positions.posA.x, 2) + Math.pow(y - positions.posA.y, 2));
        var distB = Math.sqrt(Math.pow(x - positions.posB.x, 2) + Math.pow(y - positions.posB.y, 2));
        var distT = Math.sqrt(Math.pow(x - positions.posT.x, 2) + Math.pow(y - positions.posT.y, 2));

        var dotRadius = 0.18;
        var dotRadiusT = 0.19;

        if (distT <= dotRadiusT) {
            return 'T';
        } else if (distA <= dotRadius && distA <= distB) {
            return 'A';
        } else if (distB <= dotRadius) {
            return 'B';
        }

        return null;
    }

    function getTFromPosition(canvas, event) {
        var coords = getClientCoords(event);
        var rect = canvas.getBoundingClientRect();
        var x = ((coords.clientX - rect.left) / rect.width) * 2 - 1;
        var y = -(((coords.clientY - rect.top) / rect.height) * 2 - 1);

        var mode = canvas === rgbCanvas ? 0 : 1;
        var positions = getDotPositions(mode);

        if (mode === 0) {
            var abX = positions.posB.x - positions.posA.x;
            var abY = positions.posB.y - positions.posA.y;
            var len = Math.sqrt(abX * abX + abY * abY);
            if (len === 0) return t;

            var apX = x - positions.posA.x;
            var apY = y - positions.posA.y;
            var proj = (apX * abX + apY * abY) / (len * len);
            return Math.max(0, Math.min(1, proj));
        } else {
            var hueA = positions.hA;
            var hueB = positions.hB;

            if (hueDirection === 'shortest') {
                var hueDiff = hueB - hueA;
                if (hueDiff > 0.5) hueA += 1;
                else if (hueDiff < -0.5) hueB += 1;
            } else if (hueDirection === 'clockwise') {
                if (hueB <= hueA) hueB += 1;
            } else if (hueDirection === 'counter') {
                if (hueB >= hueA) hueA += 1;
            } else if (hueDirection === 'spiralCW') {
                if (hueB <= hueA) hueB += 1;
                hueB += spiralRevolutions;
            } else if (hueDirection === 'spiralCCW') {
                if (hueB >= hueA) hueA += 1;
                hueA += spiralRevolutions;
            }

            var pointHue = 0.25 - Math.atan2(y, x) / (2 * Math.PI);
            if (pointHue < 0) pointHue += 1;
            if (pointHue >= 1) pointHue -= 1;

            var hueRange = hueB - hueA;

            // Handle case where hueRange is zero (same hue)
            if (Math.abs(hueRange) < 0.0001) return t;

            // Find the T value closest to current T among all valid wraps
            var bestT = null;
            var bestDist = Infinity;
            var totalRevs = Math.ceil(Math.abs(hueRange)) + 1;

            for (var wrap = -1; wrap <= totalRevs; wrap++) {
                var testHue = pointHue + wrap;
                // Calculate what T would give us testHue: h = hueA + hueRange * t => t = (h - hueA) / hueRange
                var candidateT = (testHue - hueA) / hueRange;
                if (candidateT >= 0 && candidateT <= 1) {
                    var dist = Math.abs(candidateT - t);
                    if (dist < bestDist) {
                        bestDist = dist;
                        bestT = candidateT;
                    }
                }
            }

            if (bestT === null) return t;
            return Math.max(0, Math.min(1, bestT));
        }
    }

    // ============================================
    // Color Wheel Event Handlers
    // ============================================

    function handleDragStart(canvas, e) {
        var clicked = checkDotClick(canvas, e);

        if (clicked) {
            draggingDot = clicked;
            activeCanvas = canvas;
            canvas.style.cursor = 'grabbing';

            if (draggingDot === 'T') {
                t = getTFromPosition(canvas, e);
                tSlider.value = t;
                update();
            } else {
                var newColor = getColorFromCanvas(canvas, e, draggingDot);
                if (newColor) {
                    if (draggingDot === 'A') {
                        colorA = newColor;
                    } else {
                        colorB = newColor;
                    }
                    update();
                }
            }
        }
    }

    function handleDragMove(e) {
        if (draggingDot && activeCanvas) {
            if (draggingDot === 'T') {
                t = getTFromPosition(activeCanvas, e);
                tSlider.value = t;
                update();
            } else {
                var newColor = getColorFromCanvas(activeCanvas, e, draggingDot);
                if (newColor) {
                    if (draggingDot === 'A') {
                        colorA = newColor;
                    } else {
                        colorB = newColor;
                    }
                    update();
                }
            }
        }
    }

    function handleDragEnd() {
        if (draggingDot) {
            draggingDot = null;
            activeCanvas = null;
            rgbCanvas.style.cursor = 'default';
            hsvCanvas.style.cursor = 'default';
        }
    }

    function setupCanvasInteraction(canvas) {
        canvas.addEventListener('mousedown', function(e) { if (e.button === 0) handleDragStart(canvas, e); });

        canvas.addEventListener('mousemove', function(e) {
            if (!draggingDot) {
                var hovering = checkDotClick(canvas, e);
                canvas.style.cursor = hovering ? 'grab' : 'default';
            }
        });

        canvas.addEventListener('touchstart', function(e) {
            handleDragStart(canvas, e);
            if (draggingDot) {
                e.preventDefault();
            }
        }, { passive: false });
    }

    setupCanvasInteraction(rgbCanvas);
    setupCanvasInteraction(hsvCanvas);

    // Right-click to copy color values
    var copyToast = document.getElementById('copyToast');
    var toastTimer = null;

    function showToast(text) {
        copyToast.textContent = text;
        copyToast.classList.add('visible');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function() {
            copyToast.classList.remove('visible');
        }, 1500);
    }

    function getColorForDot(dot, canvas) {
        if (dot === 'A') return colorA;
        if (dot === 'B') return colorB;
        if (canvas === rgbCanvas) {
            return Color.lerpRGB(colorA, colorB, t);
        } else {
            return Color.lerpHSV(colorA, colorB, t, hueDirection, spiralRevolutions);
        }
    }

    function formatHsvDegrees(rgb) {
        var hsv = Color.rgb2hsv(rgb[0], rgb[1], rgb[2]);
        return Math.round(hsv[0] * 360) + ', ' + Math.round(hsv[1] * 100) + ', ' + Math.round(hsv[2] * 100);
    }

    function handleContextMenu(canvas, e) {
        var dot = checkDotClick(canvas, e);
        if (!dot) return;

        e.preventDefault();
        var rgb = getColorForDot(dot, canvas);
        var copyText, displayText;
        var label = dot === 'T' ? 't' : dot;

        if (canvas === rgbCanvas) {
            copyText = Color.rgbToHex(rgb);
            displayText = 'Copied ' + label + '  ' + copyText;
        } else {
            copyText = formatHsvDegrees(rgb);
            displayText = 'Copied ' + label + '  hsv(' + copyText + ')';
        }

        navigator.clipboard.writeText(copyText).then(function() {
            showToast(displayText);
        });
    }

    rgbCanvas.addEventListener('contextmenu', function(e) { handleContextMenu(rgbCanvas, e); });
    hsvCanvas.addEventListener('contextmenu', function(e) { handleContextMenu(hsvCanvas, e); });

    hsvCanvas.addEventListener('wheel', function(e) {
        if (hueDirection === 'spiralCW' || hueDirection === 'spiralCCW') {
            e.preventDefault();
            var delta = e.deltaY > 0 ? -1 : 1;
            spiralRevolutions = Math.max(0, Math.min(3, spiralRevolutions + delta));
            // Update slider to match
            document.getElementById('spiralRevsSlider').value = spiralRevolutions;
            document.getElementById('spiralRevsValue').textContent = spiralRevolutions;
            update();
        }
    }, { passive: false });

    document.addEventListener('mousemove', handleDragMove);
    document.addEventListener('mouseup', handleDragEnd);

    document.addEventListener('touchmove', function(e) {
        if (draggingDot) {
            e.preventDefault();
            handleDragMove(e);
        }
    }, { passive: false });

    document.addEventListener('touchend', handleDragEnd);
    document.addEventListener('touchcancel', handleDragEnd);

    // ============================================
    // Cube Event Handlers
    // ============================================

    function getPinchDistance(touches) {
        var dx = touches[0].clientX - touches[1].clientX;
        var dy = touches[0].clientY - touches[1].clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }

    cubeCanvas.addEventListener('mousedown', function(e) {
        isDraggingCube = true;
        lastCubeMouseX = e.clientX;
        lastCubeMouseY = e.clientY;
        cubeCanvas.style.cursor = 'grabbing';
    });

    document.addEventListener('mousemove', function(e) {
        if (isDraggingCube) {
            var dx = e.clientX - lastCubeMouseX;
            var dy = e.clientY - lastCubeMouseY;
            cubeRotationY += dx * 0.01;
            cubeRotationX += dy * 0.01;
            lastCubeMouseX = e.clientX;
            lastCubeMouseY = e.clientY;
            document.getElementById('cubeRotX').value = cubeRotationX;
            document.getElementById('cubeRotY').value = cubeRotationY;
            Cube.renderCube(cubeCanvas, rgbCanvas, colorA, colorB, t, cubeRotationX, cubeRotationY, cubeRotationZ, cubeZoom);
        }
    });

    document.addEventListener('mouseup', function() {
        isDraggingCube = false;
        cubeCanvas.style.cursor = 'grab';
    });

    cubeCanvas.addEventListener('wheel', function(e) {
        e.preventDefault();
        var zoomSpeed = 0.001;
        cubeZoom += e.deltaY * zoomSpeed * cubeZoom;
        cubeZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cubeZoom));
        Cube.renderCube(cubeCanvas, rgbCanvas, colorA, colorB, t, cubeRotationX, cubeRotationY, cubeRotationZ, cubeZoom);
    }, { passive: false });

    cubeCanvas.addEventListener('touchstart', function(e) {
        if (e.touches.length === 1) {
            isDraggingCube = true;
            lastCubeMouseX = e.touches[0].clientX;
            lastCubeMouseY = e.touches[0].clientY;
            e.preventDefault();
        } else if (e.touches.length === 2) {
            isDraggingCube = false;
            lastPinchDistance = getPinchDistance(e.touches);
            e.preventDefault();
        }
    }, { passive: false });

    document.addEventListener('touchmove', function(e) {
        if (e.touches.length === 1 && isDraggingCube) {
            var dx = e.touches[0].clientX - lastCubeMouseX;
            var dy = e.touches[0].clientY - lastCubeMouseY;
            cubeRotationY += dx * 0.01;
            cubeRotationX += dy * 0.01;
            lastCubeMouseX = e.touches[0].clientX;
            lastCubeMouseY = e.touches[0].clientY;
            document.getElementById('cubeRotX').value = cubeRotationX;
            document.getElementById('cubeRotY').value = cubeRotationY;
            Cube.renderCube(cubeCanvas, rgbCanvas, colorA, colorB, t, cubeRotationX, cubeRotationY, cubeRotationZ, cubeZoom);
        } else if (e.touches.length === 2 && lastPinchDistance > 0) {
            var currentDistance = getPinchDistance(e.touches);
            var delta = lastPinchDistance - currentDistance;
            var zoomSpeed = 0.02;
            cubeZoom += delta * zoomSpeed;
            cubeZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cubeZoom));
            lastPinchDistance = currentDistance;
            Cube.renderCube(cubeCanvas, rgbCanvas, colorA, colorB, t, cubeRotationX, cubeRotationY, cubeRotationZ, cubeZoom);
        }
    }, { passive: false });

    document.addEventListener('touchend', function(e) {
        if (e.touches.length < 2) {
            lastPinchDistance = 0;
        }
        if (e.touches.length === 0) {
            isDraggingCube = false;
        }
    });

    // ============================================
    // Cylinder Event Handlers
    // ============================================

    cylinderCanvas.addEventListener('mousedown', function(e) {
        isDraggingCylinder = true;
        lastCylinderMouseX = e.clientX;
        lastCylinderMouseY = e.clientY;
        cylinderCanvas.style.cursor = 'grabbing';
    });

    document.addEventListener('mousemove', function(e) {
        if (isDraggingCylinder) {
            var dx = e.clientX - lastCylinderMouseX;
            var dy = e.clientY - lastCylinderMouseY;
            cylinderRotationY += dx * 0.01;
            cylinderRotationX += dy * 0.01;
            lastCylinderMouseX = e.clientX;
            lastCylinderMouseY = e.clientY;
            document.getElementById('cylinderRotX').value = cylinderRotationX;
            document.getElementById('cylinderRotY').value = cylinderRotationY;
            Cylinder.renderCylinder(cylinderCanvas, rgbCanvas, colorA, colorB, t, hueDirection, spiralRevolutions, cylinderRotationX, cylinderRotationY, cylinderRotationZ, cylinderZoom);
        }
    });

    document.addEventListener('mouseup', function() {
        if (isDraggingCylinder) {
            isDraggingCylinder = false;
            cylinderCanvas.style.cursor = 'grab';
        }
    });

    cylinderCanvas.addEventListener('wheel', function(e) {
        e.preventDefault();
        var zoomSpeed = 0.001;
        cylinderZoom += e.deltaY * zoomSpeed * cylinderZoom;
        cylinderZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cylinderZoom));
        Cylinder.renderCylinder(cylinderCanvas, rgbCanvas, colorA, colorB, t, hueDirection, spiralRevolutions, cylinderRotationX, cylinderRotationY, cylinderRotationZ, cylinderZoom);
    }, { passive: false });

    cylinderCanvas.addEventListener('touchstart', function(e) {
        if (e.touches.length === 1) {
            isDraggingCylinder = true;
            lastCylinderMouseX = e.touches[0].clientX;
            lastCylinderMouseY = e.touches[0].clientY;
            e.preventDefault();
        } else if (e.touches.length === 2) {
            isDraggingCylinder = false;
            lastCylinderPinchDistance = getPinchDistance(e.touches);
            e.preventDefault();
        }
    }, { passive: false });

    document.addEventListener('touchmove', function(e) {
        if (e.touches.length === 1 && isDraggingCylinder) {
            var dx = e.touches[0].clientX - lastCylinderMouseX;
            var dy = e.touches[0].clientY - lastCylinderMouseY;
            cylinderRotationY += dx * 0.01;
            cylinderRotationX += dy * 0.01;
            lastCylinderMouseX = e.touches[0].clientX;
            lastCylinderMouseY = e.touches[0].clientY;
            document.getElementById('cylinderRotX').value = cylinderRotationX;
            document.getElementById('cylinderRotY').value = cylinderRotationY;
            Cylinder.renderCylinder(cylinderCanvas, rgbCanvas, colorA, colorB, t, hueDirection, spiralRevolutions, cylinderRotationX, cylinderRotationY, cylinderRotationZ, cylinderZoom);
        } else if (e.touches.length === 2 && lastCylinderPinchDistance > 0) {
            var currentDistance = getPinchDistance(e.touches);
            var delta = lastCylinderPinchDistance - currentDistance;
            var zoomSpeed = 0.02;
            cylinderZoom += delta * zoomSpeed;
            cylinderZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cylinderZoom));
            lastCylinderPinchDistance = currentDistance;
            Cylinder.renderCylinder(cylinderCanvas, rgbCanvas, colorA, colorB, t, hueDirection, spiralRevolutions, cylinderRotationX, cylinderRotationY, cylinderRotationZ, cylinderZoom);
        }
    }, { passive: false });

    document.addEventListener('touchend', function(e) {
        if (e.touches.length < 2) {
            lastCylinderPinchDistance = 0;
        }
        if (e.touches.length === 0) {
            isDraggingCylinder = false;
        }
    });

    // ============================================
    // Value Bar Functions
    // ============================================

    function updateValueBars() {
        var fullA = Color.hsv2rgb(stateA.h, stateA.s, 1.0);
        var fullB = Color.hsv2rgb(stateB.h, stateB.s, 1.0);

        var cssA = 'rgb(' + fullA[0] + ',' + fullA[1] + ',' + fullA[2] + ')';
        var cssB = 'rgb(' + fullB[0] + ',' + fullB[1] + ',' + fullB[2] + ')';

        valueBarGradientA.style.background = 'linear-gradient(to top, #000, ' + cssA + ')';
        valueBarGradientB.style.background = 'linear-gradient(to top, #000, ' + cssB + ')';

        var thumbTopA = (1 - stateA.v) * 100;
        var thumbTopB = (1 - stateB.v) * 100;
        valueBarThumbA.style.top = thumbTopA + '%';
        valueBarThumbB.style.top = thumbTopB + '%';

        var actualA = Color.hsv2rgb(stateA.h, stateA.s, stateA.v);
        var actualB = Color.hsv2rgb(stateB.h, stateB.s, stateB.v);
        valueBarThumbA.style.backgroundColor = 'rgb(' + actualA[0] + ',' + actualA[1] + ',' + actualA[2] + ')';
        valueBarThumbB.style.backgroundColor = 'rgb(' + actualB[0] + ',' + actualB[1] + ',' + actualB[2] + ')';
    }

    function getValueFromBarPosition(track, event) {
        var coords = getClientCoords(event);
        var rect = track.getBoundingClientRect();
        var y = coords.clientY - rect.top;
        var ratio = y / rect.height;
        return Math.max(0, Math.min(1, 1 - ratio));
    }

    function applyValueToColor(barId, newValue) {
        if (barId === 'A') {
            stateA.v = newValue;
            colorA = Color.hsv2rgb(stateA.h, stateA.s, stateA.v);
        } else {
            stateB.v = newValue;
            colorB = Color.hsv2rgb(stateB.h, stateB.s, stateB.v);
        }
        update();
    }

    function alignValueBars() {
        var wheelCardA = document.querySelector('.wheel-card:first-child');
        var canvasContainerA = wheelCardA ? wheelCardA.querySelector('.canvas-container') : null;
        var barA = document.getElementById('valueBarA');
        var barB = document.getElementById('valueBarB');

        if (!canvasContainerA || !barA || !barB) return;

        var cardRect = wheelCardA.getBoundingClientRect();
        var canvasRect = canvasContainerA.getBoundingClientRect();
        var topPad = canvasRect.top - cardRect.top;
        var bottomPad = cardRect.bottom - canvasRect.bottom;

        barA.style.paddingTop = topPad + 'px';
        barA.style.paddingBottom = bottomPad + 'px';
        barB.style.paddingTop = topPad + 'px';
        barB.style.paddingBottom = bottomPad + 'px';
    }

    // Value bar event handlers
    function handleValueBarStart(barId, track, e) {
        e.preventDefault();
        draggingValueBar = barId;
        var newValue = getValueFromBarPosition(track, e);
        applyValueToColor(barId, newValue);
    }

    valueBarTrackA.addEventListener('mousedown', function(e) {
        handleValueBarStart('A', valueBarTrackA, e);
    });
    valueBarTrackB.addEventListener('mousedown', function(e) {
        handleValueBarStart('B', valueBarTrackB, e);
    });

    valueBarTrackA.addEventListener('touchstart', function(e) {
        handleValueBarStart('A', valueBarTrackA, e);
    }, { passive: false });
    valueBarTrackB.addEventListener('touchstart', function(e) {
        handleValueBarStart('B', valueBarTrackB, e);
    }, { passive: false });

    document.addEventListener('mousemove', function(e) {
        if (draggingValueBar) {
            var track = draggingValueBar === 'A' ? valueBarTrackA : valueBarTrackB;
            var newValue = getValueFromBarPosition(track, e);
            applyValueToColor(draggingValueBar, newValue);
        }
    });

    document.addEventListener('touchmove', function(e) {
        if (draggingValueBar) {
            e.preventDefault();
            var track = draggingValueBar === 'A' ? valueBarTrackA : valueBarTrackB;
            var newValue = getValueFromBarPosition(track, e);
            applyValueToColor(draggingValueBar, newValue);
        }
    }, { passive: false });

    document.addEventListener('mouseup', function() {
        draggingValueBar = null;
    });

    document.addEventListener('touchend', function() {
        draggingValueBar = null;
    });

    // ============================================
    // UI Control Event Handlers
    // ============================================

    tSlider.addEventListener('input', function(e) {
        t = parseFloat(e.target.value);
        update();
    });

    // Spiral revolutions controls
    var spiralControls = document.getElementById('spiralControls');
    var spiralRevsSlider = document.getElementById('spiralRevsSlider');
    var spiralRevsValue = document.getElementById('spiralRevsValue');

    function updateSpiralControlsVisibility() {
        if (hueDirection === 'spiralCW' || hueDirection === 'spiralCCW') {
            spiralControls.classList.add('visible');
        } else {
            spiralControls.classList.remove('visible');
        }
    }

    function updateSpiralSlider() {
        spiralRevsSlider.value = spiralRevolutions;
        spiralRevsValue.textContent = spiralRevolutions;
    }

    spiralRevsSlider.addEventListener('input', function(e) {
        spiralRevolutions = parseInt(e.target.value);
        spiralRevsValue.textContent = spiralRevolutions;
        update();
    });

    document.querySelectorAll('input[name="hueDirection"]').forEach(function(radio) {
        radio.addEventListener('change', function(e) {
            hueDirection = e.target.value;
            updateSpiralControlsVisibility();
            update();
        });
    });

    var hueSettingsBtn = document.getElementById('hueSettingsBtn');
    var hueSettingsMenu = document.getElementById('hueSettingsMenu');
    var settingsOverlay = document.getElementById('settingsOverlay');
    var sliderFooter = document.querySelector('.slider-footer');

    function isMobile() {
        return window.innerWidth <= 800;
    }

    function openSettingsMenu() {
        hueSettingsMenu.classList.add('open');
        hueSettingsBtn.classList.add('active');
        settingsOverlay.classList.add('open');
        if (isMobile()) {
            sliderFooter.classList.add('hidden');
        }
    }

    function closeSettingsMenu() {
        hueSettingsMenu.classList.remove('open');
        hueSettingsBtn.classList.remove('active');
        settingsOverlay.classList.remove('open');
        sliderFooter.classList.remove('hidden');
    }

    hueSettingsBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        if (hueSettingsMenu.classList.contains('open')) {
            closeSettingsMenu();
        } else {
            openSettingsMenu();
        }
    });

    settingsOverlay.addEventListener('click', function() {
        closeSettingsMenu();
    });

    document.addEventListener('click', function(e) {
        if (!hueSettingsMenu.contains(e.target) && !hueSettingsBtn.contains(e.target)) {
            closeSettingsMenu();
        }
    });

    window.addEventListener('resize', function() {
        alignValueBars();
        update();
    });

    function updateHeader() {
        var header = document.querySelector('.header');
        var isScrolled = document.body.scrollTop > 50 || document.documentElement.scrollTop > 50;
        header.classList.toggle('scrolled', isScrolled);
    }

    window.addEventListener('scroll', updateHeader);

    document.getElementById('cubeRotX').addEventListener('input', function(e) {
        cubeRotationX = parseFloat(e.target.value);
        Cube.renderCube(cubeCanvas, rgbCanvas, colorA, colorB, t, cubeRotationX, cubeRotationY, cubeRotationZ, cubeZoom);
    });
    document.getElementById('cubeRotY').addEventListener('input', function(e) {
        cubeRotationY = parseFloat(e.target.value);
        Cube.renderCube(cubeCanvas, rgbCanvas, colorA, colorB, t, cubeRotationX, cubeRotationY, cubeRotationZ, cubeZoom);
    });
    document.getElementById('cubeRotZ').addEventListener('input', function(e) {
        cubeRotationZ = parseFloat(e.target.value);
        Cube.renderCube(cubeCanvas, rgbCanvas, colorA, colorB, t, cubeRotationX, cubeRotationY, cubeRotationZ, cubeZoom);
    });

    document.getElementById('cylinderRotX').addEventListener('input', function(e) {
        cylinderRotationX = parseFloat(e.target.value);
        Cylinder.renderCylinder(cylinderCanvas, rgbCanvas, colorA, colorB, t, hueDirection, spiralRevolutions, cylinderRotationX, cylinderRotationY, cylinderRotationZ, cylinderZoom);
    });
    document.getElementById('cylinderRotY').addEventListener('input', function(e) {
        cylinderRotationY = parseFloat(e.target.value);
        Cylinder.renderCylinder(cylinderCanvas, rgbCanvas, colorA, colorB, t, hueDirection, spiralRevolutions, cylinderRotationX, cylinderRotationY, cylinderRotationZ, cylinderZoom);
    });
    document.getElementById('cylinderRotZ').addEventListener('input', function(e) {
        cylinderRotationZ = parseFloat(e.target.value);
        Cylinder.renderCylinder(cylinderCanvas, rgbCanvas, colorA, colorB, t, hueDirection, spiralRevolutions, cylinderRotationX, cylinderRotationY, cylinderRotationZ, cylinderZoom);
    });

    // ============================================
    // Initial Render
    // ============================================

    alignValueBars();
    update();
    updateHeader();
    updateSpiralControlsVisibility();

})();
