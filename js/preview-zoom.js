/* ==========================================================================
   notemin — Document-Only Pinch / Trackpad / Double-Tap Zoom for Preview
   Scales ONLY the rendered document inside #preview while keeping app chrome
   (topbar, sidebar, format bar, statusbar, modals) fixed at 1×.
   ========================================================================== */

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 1.8;
const DOUBLE_TAP_MS = 280;
const DOUBLE_TAP_MAX_DIST = 28;
const SNAP_THRESHOLD = 1.03;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function touchDistance(t1, t2) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function touchMidpoint(t1, t2, rect) {
  return {
    x: (t1.clientX + t2.clientX) / 2 - rect.left,
    y: (t1.clientY + t2.clientY) / 2 - rect.top
  };
}

export class PreviewZoomController {
  constructor(previewEl, sizerEl, contentEl, badgeEl) {
    this.preview = previewEl;
    this.sizer = sizerEl;
    this.content = contentEl;
    this.badge = badgeEl;

    this.scale = 1;
    this.baseWidth = 0;
    this.baseHeight = 0;

    // Active pinch gesture state
    this.pinching = false;
    this.pinchStartDist = 0;
    this.pinchStartScale = 1;
    this.anchorDocX = 0;
    this.anchorDocY = 0;

    // Double-tap tracking
    this.lastTapTime = 0;
    this.lastTapX = 0;
    this.lastTapY = 0;

    // Track viewport width to reset gracefully on rotation/freeform resize
    this.lastClientWidth = 0;

    this.bindEvents();
  }

  bindEvents() {
    if (!this.preview || !this.sizer || !this.content) return;

    this.preview.addEventListener('touchstart', e => {
      if (e.touches.length === 2) {
        this.startPinch(e.touches[0], e.touches[1]);
        e.preventDefault();
      } else if (e.touches.length === 1 && this.pinching) {
        this.endPinch();
      }
    }, { passive: false });

    this.preview.addEventListener('touchmove', e => {
      if (e.touches.length === 2 && this.pinching) {
        e.preventDefault();
        this.updatePinch(e.touches[0], e.touches[1]);
      }
    }, { passive: false });

    this.preview.addEventListener('touchend', e => {
      if (this.pinching && e.touches.length < 2) {
        this.endPinch();
        return;
      }
      if (e.touches.length === 0 && e.changedTouches.length === 1) {
        this.handleSingleTap(e.changedTouches[0], e.target);
      }
    }, { passive: true });

    this.preview.addEventListener('touchcancel', () => {
      if (this.pinching) this.endPinch();
    }, { passive: true });

    // Trackpad / Ctrl+wheel zoom inside preview (tablets w/ keyboards & desktop)
    this.preview.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = this.preview.getBoundingClientRect();
      const focalX = e.clientX - rect.left;
      const focalY = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * 0.008);
      this.zoomTo(this.scale * factor, focalX, focalY);
    }, { passive: false });

    // Badge button resets back to 100%
    if (this.badge) {
      this.badge.addEventListener('click', e => {
        e.stopPropagation();
        this.reset();
      });
    }

    // Reset if freeform window or tablet rotation changes preview width significantly while zoomed
    window.addEventListener('resize', () => {
      if (this.scale <= 1) return;
      const currentW = this.preview.clientWidth;
      if (currentW > 0 && Math.abs(currentW - this.lastClientWidth) > 24) {
        this.reset();
      }
    });
  }

  captureBaseMetrics() {
    if (this.scale === 1) {
      this.baseWidth = this.preview.clientWidth || 1;
      this.lastClientWidth = this.baseWidth;
    }
    this.baseHeight = Math.max(this.content.scrollHeight, this.preview.clientHeight || 1);
  }

  startPinch(t1, t2) {
    this.captureBaseMetrics();
    const rect = this.preview.getBoundingClientRect();
    const mid = touchMidpoint(t1, t2, rect);
    this.pinching = true;
    this.pinchStartDist = Math.max(10, touchDistance(t1, t2));
    this.pinchStartScale = this.scale;
    this.anchorDocX = (this.preview.scrollLeft + mid.x) / this.scale;
    this.anchorDocY = (this.preview.scrollTop + mid.y) / this.scale;
    this.preview.classList.add('is-zooming');
  }

  updatePinch(t1, t2) {
    const rect = this.preview.getBoundingClientRect();
    const mid = touchMidpoint(t1, t2, rect);
    const ratio = touchDistance(t1, t2) / this.pinchStartDist;
    const nextScale = clamp(this.pinchStartScale * ratio, MIN_SCALE, MAX_SCALE);
    this.applyScale(nextScale, this.anchorDocX, this.anchorDocY, mid.x, mid.y);
  }

  endPinch() {
    this.pinching = false;
    this.preview.classList.remove('is-zooming');
    if (this.scale < SNAP_THRESHOLD) {
      this.reset();
    } else {
      this.syncHeight();
    }
  }

  handleSingleTap(touch, target) {
    if (target && target.closest && target.closest('a, button, input, .task-item, img, .code-copy-btn')) {
      this.lastTapTime = 0;
      return;
    }
    const now = Date.now();
    const dt = now - this.lastTapTime;
    const dist = Math.hypot(touch.clientX - this.lastTapX, touch.clientY - this.lastTapY);

    if (dt > 0 && dt < DOUBLE_TAP_MS && dist < DOUBLE_TAP_MAX_DIST) {
      this.lastTapTime = 0;
      if (this.scale > SNAP_THRESHOLD) {
        this.reset();
      } else {
        const rect = this.preview.getBoundingClientRect();
        this.zoomTo(DOUBLE_TAP_SCALE, touch.clientX - rect.left, touch.clientY - rect.top);
      }
      return;
    }

    this.lastTapTime = now;
    this.lastTapX = touch.clientX;
    this.lastTapY = touch.clientY;
  }

  zoomTo(targetScale, focalX, focalY) {
    const nextScale = clamp(targetScale, MIN_SCALE, MAX_SCALE);
    if (nextScale < SNAP_THRESHOLD) {
      this.reset();
      return;
    }
    this.captureBaseMetrics();
    const docX = (this.preview.scrollLeft + focalX) / this.scale;
    const docY = (this.preview.scrollTop + focalY) / this.scale;
    this.applyScale(nextScale, docX, docY, focalX, focalY);
  }

  applyScale(nextScale, docX, docY, viewX, viewY) {
    this.scale = nextScale;
    this.sizer.style.width = `${Math.ceil(this.baseWidth * nextScale)}px`;
    this.sizer.style.height = `${Math.ceil(this.baseHeight * nextScale)}px`;
    this.content.style.width = `${this.baseWidth}px`;
    this.content.style.transform = `scale(${nextScale})`;

    this.preview.scrollLeft = Math.max(0, docX * nextScale - viewX);
    this.preview.scrollTop = Math.max(0, docY * nextScale - viewY);

    this.preview.classList.add('is-zoomed');
    this.updateBadge();
  }

  syncHeight() {
    if (this.scale <= 1) return;
    this.baseHeight = Math.max(this.content.scrollHeight, this.preview.clientHeight || 1);
    this.sizer.style.height = `${Math.ceil(this.baseHeight * this.scale)}px`;
  }

  reset() {
    this.pinching = false;
    this.scale = 1;
    this.baseWidth = 0;
    this.baseHeight = 0;
    this.sizer.style.width = '';
    this.sizer.style.height = '';
    this.content.style.width = '';
    this.content.style.transform = '';
    this.preview.classList.remove('is-zoomed', 'is-zooming');
    this.updateBadge();
  }

  updateBadge() {
    if (!this.badge) return;
    if (this.scale > SNAP_THRESHOLD) {
      this.badge.textContent = `${Math.round(this.scale * 100)}%`;
      this.badge.hidden = false;
    } else {
      this.badge.hidden = true;
    }
  }
}
