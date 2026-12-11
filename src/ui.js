import { HOTBAR_ITEMS, COMPONENT_ITEMS, INFINITE_ITEMS, ITEM_COLORS, ITEM_NAMES } from './blocks.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export class UI {
  constructor(handlers) {
    this.selected = 0;
    this.hotbar = document.getElementById('hotbar');
    this.compRow = document.getElementById('components-row');
    this.toastEl = document.getElementById('toast');
    this.toastTimer = null;
    this.dropdown = document.getElementById('dropdown');
    this.handlers = handlers;
    this.slots = [];
    this.compSlots = [];
    this.buildHotbar();
    this.bindButtons();
    this.flying = false;
    this.musicOn = true;
    this.thirdPerson = true;
  }

  buildHotbar() {
    HOTBAR_ITEMS.forEach((item, i) => {
      const slot = this.makeSlot(item);
      slot.addEventListener('click', () => {
        this.selected = i;
        this.compSlots.forEach(s => s.el.classList.remove('selected'));
        this.refreshSelection();
      });
      this.hotbar.appendChild(slot);
      this.slots.push({ el: slot, item });
    });
    COMPONENT_ITEMS.forEach((item) => {
      const slot = this.makeSlot(item);
      slot.addEventListener('click', () => {
        this.compSlots.forEach(s => s.el.classList.remove('selected'));
        slot.classList.add('selected');
        this.slots.forEach(s => s.el.classList.remove('selected'));
        this.handlers.onSelectComponent(item);
      });
      this.compRow.appendChild(slot);
      this.compSlots.push({ el: slot, item });
    });
    this.refreshSelection();
  }

  makeSlot(item) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const sw = document.createElement('div');
    sw.className = 'swatch';
    sw.style.background = hex(ITEM_COLORS[item] || 0xffffff);
    const label = document.createElement('span');
    label.textContent = ITEM_NAMES[item];
    const count = document.createElement('span');
    count.className = 'count';
    slot.appendChild(sw);
    slot.appendChild(label);
    slot.appendChild(count);
    slot.dataset.item = item;
    return slot;
  }

  refreshSelection() {
    this.slots.forEach((s, i) => s.el.classList.toggle('selected', i === this.selected));
    this.handlers.onSelectHotbar(HOTBAR_ITEMS[this.selected]);
  }

  refreshInventory(inv, unlimited) {
    const un = unlimited || new Set(INFINITE_ITEMS);
    for (const s of this.slots) {
      const c = s.el.querySelector('.count');
      c.textContent = un.has(s.item) ? '∞' : (inv[s.item] > 0 ? inv[s.item] : '');
    }
    for (const s of this.compSlots) {
      const c = s.el.querySelector('.count');
      c.textContent = un.has(s.item) ? '∞' : (inv[s.item] > 0 ? inv[s.item] : '');
    }
  }

  bindButtons() {
    const jump = document.getElementById('btn-jump');
    const descend = document.getElementById('btn-descend');
    const menuBtn = document.getElementById('btn-menu');
    jump.addEventListener('touchstart', (e) => { e.preventDefault(); this.handlers.onJump(true); }, { passive: false });
    jump.addEventListener('touchend', (e) => { e.preventDefault(); this.handlers.onJump(false); }, { passive: false });
    jump.addEventListener('mousedown', () => this.handlers.onJump(true));
    window.addEventListener('mouseup', () => this.handlers.onJump(false));
    descend.addEventListener('touchstart', (e) => { e.preventDefault(); this.handlers.onDescend(true); }, { passive: false });
    descend.addEventListener('touchend', (e) => { e.preventDefault(); this.handlers.onDescend(false); }, { passive: false });
    descend.addEventListener('mousedown', () => this.handlers.onDescend(true));
    window.addEventListener('mouseup', () => this.handlers.onDescend(false));
    menuBtn.addEventListener('click', () => {
      this.handlers.onMenuClick();
      this.dropdown.classList.toggle('hidden');
    });
    document.getElementById('menu-materials').addEventListener('click', () => this.handlers.onMaterials());
    document.getElementById('menu-camera').addEventListener('click', () => this.handlers.onToggleCamera());
    document.getElementById('menu-fly').addEventListener('click', () => this.handlers.onToggleFly());
    document.getElementById('menu-music').addEventListener('click', () => this.handlers.onToggleMusic());
    document.getElementById('menu-craft').addEventListener('click', () => this.handlers.onCraft());
    document.getElementById('menu-spawn').addEventListener('click', () => this.handlers.onSpawn());
    document.getElementById('menu-close').addEventListener('click', () => this.dropdown.classList.add('hidden'));
  }

  closeMenu() {
    this.dropdown.classList.add('hidden');
  }

  setFlyVisible(on) {
    document.getElementById('btn-descend').classList.toggle('hidden', !on);
    document.getElementById('menu-fly').textContent = 'Vuelo: ' + (on ? 'ON' : 'OFF');
    this.flying = on;
  }

  setCameraLabel(third) {
    document.getElementById('menu-camera').textContent = 'Cámara: ' + (third ? '3ª persona' : '1ª persona');
    this.thirdPerson = third;
  }

  setMusicLabel(on) {
    document.getElementById('menu-music').textContent = 'Música: ' + (on ? 'ON' : 'OFF');
    this.musicOn = on;
  }

  toast(msg) {
    this.toastEl.textContent = msg;
    this.toastEl.style.opacity = '1';
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toastEl.style.opacity = '0'; }, 1600);
  }

  itemNameOf(itemId) {
    return ITEM_NAMES[itemId] || itemId;
  }
}
