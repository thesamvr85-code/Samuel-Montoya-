export class Input {
  constructor(opts) {
    this.onLook = opts.onLook;
    this.onAction = opts.onAction;
    this.onMove = opts.onMove;
    this.onSelect = opts.onSelect;
    this.keys = {};
    this.touchMoving = false;
    this.bindJoystick();
    this.bindLook();
    this.bindKeyboard();
  }

  bindJoystick() {
    const base = document.getElementById('joystick');
    const knob = document.getElementById('joystick-knob');
    let activeId = null;
    const radius = 44;
    const handle = (e) => {
      for (const t of e.touches) {
        if (activeId !== null && t.identifier !== activeId) continue;
        const rect = base.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = t.clientX - cx;
        let dy = t.clientY - cy;
        const d = Math.hypot(dx, dy);
        if (d > radius) {
          dx = (dx / d) * radius;
          dy = (dy / d) * radius;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.touchMoving = true;
        this.onMove(dx / radius, -dy / radius);
      }
    };
    base.addEventListener('touchstart', (e) => {
      if (activeId === null) activeId = e.changedTouches[0].identifier;
      handle(e);
      e.preventDefault();
    }, { passive: false });
    base.addEventListener('touchmove', (e) => {
      handle(e);
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === activeId) {
          activeId = null;
          knob.style.transform = '';
          this.touchMoving = false;
          this.onMove(0, 0);
        }
      }
    };
    base.addEventListener('touchend', end);
    base.addEventListener('touchcancel', end);
  }

  bindLook() {
    const zone = document.getElementById('look-zone');
    let id = null;
    let lastX = 0;
    let lastY = 0;
    let startX = 0;
    let startY = 0;
    let moved = 0;
    let holdTimer = null;
    let breaking = false;
    let repeatTimer = null;

    const clearTimers = () => {
      if (holdTimer) clearTimeout(holdTimer);
      if (repeatTimer) clearInterval(repeatTimer);
      holdTimer = null;
      repeatTimer = null;
    };

    zone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      if (id !== null) return;
      id = t.identifier;
      lastX = startX = t.clientX;
      lastY = startY = t.clientY;
      moved = 0;
      breaking = false;
      holdTimer = setTimeout(() => {
        breaking = true;
        this.onAction('break');
        repeatTimer = setInterval(() => this.onAction('break'), 300);
      }, 380);
      e.preventDefault();
    }, { passive: false });

    zone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== id) continue;
        const dx = t.clientX - lastX;
        const dy = t.clientY - lastY;
        lastX = t.clientX;
        lastY = t.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        this.onLook(dx, dy);
        if (moved > 14 && !breaking) {
          clearTimers();
        }
      }
      e.preventDefault();
    }, { passive: false });

    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== id) continue;
        id = null;
        clearTimers();
        if (!breaking && moved <= 14) {
          this.onAction('place');
        }
        breaking = false;
      }
    };
    zone.addEventListener('touchend', end);
    zone.addEventListener('touchcancel', end);

    let mouseDown = false;
    let mouseButton = 0;
    const mouseOk = (e) => {
      const t = e.target;
      return t && (t.tagName === 'CANVAS' || t.id === 'look-zone');
    };
    document.addEventListener('mousedown', (e) => {
      if (!mouseOk(e)) return;
      mouseDown = true;
      mouseButton = e.button;
      lastX = e.clientX;
      lastY = e.clientY;
      if (e.button === 2) {
        this.onAction('break');
        holdTimer = setInterval(() => this.onAction('break'), 300);
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (!mouseDown) return;
      this.onLook(e.clientX - lastX, e.clientY - lastY);
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('mouseup', () => {
      if (!mouseDown) return;
      mouseDown = false;
      clearTimers();
      if (mouseButton === 0) this.onAction('place');
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space') this.onAction('jump-press');
      if (e.code === 'KeyF') this.onAction('toggle-fly');
      if (e.code === 'KeyE') this.onAction('craft');
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5));
        if (n >= 1 && n <= 9) this.onSelect(n - 1);
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'Space') this.onAction('jump-release');
    });
  }

  keyboardMove() {
    let x = 0;
    let y = 0;
    if (this.keys['KeyW']) y += 1;
    if (this.keys['KeyS']) y -= 1;
    if (this.keys['KeyA']) x -= 1;
    if (this.keys['KeyD']) x += 1;
    return { x, y };
  }

  keyboardJump() {
    return !!this.keys['Space'] || !!this.keys['ShiftLeft'];
  }
}
