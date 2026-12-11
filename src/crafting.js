import { RECIPES, ITEM_NAMES, ITEM_COLORS } from './blocks.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export class Crafting {
  constructor(inv, toast) {
    this.inv = inv;
    this.toast = toast;
    this.panel = document.getElementById('craft-panel');
    this.list = document.getElementById('craft-list');
    this.invEl = document.getElementById('craft-inventory');
    this.tab = 'crisol';
    this.bindTabs();
    document.getElementById('btn-craft-close').addEventListener('click', () => this.toggle(false));
    this.render();
  }

  bindTabs() {
    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.tab = btn.dataset.tab;
        this.render();
      });
    });
  }

  toggle(open) {
    const show = open === undefined ? this.panel.classList.contains('hidden') : open;
    this.panel.classList.toggle('hidden', !show);
    if (show) this.render();
    return show;
  }

  isOpen() {
    return !this.panel.classList.contains('hidden');
  }

  canCraft(recipe) {
    for (const item of Object.keys(recipe.in)) {
      if ((this.inv[item] || 0) < recipe.in[item]) return false;
    }
    return true;
  }

  craft(recipe) {
    if (!this.canCraft(recipe)) {
      this.toast('Faltan materiales');
      return;
    }
    for (const item of Object.keys(recipe.in)) {
      this.inv[item] -= recipe.in[item];
    }
    this.inv[recipe.out] = (this.inv[recipe.out] || 0) + recipe.n;
    this.toast(`+${recipe.n} ${ITEM_NAMES[recipe.out]}`);
    this.render();
  }

  render() {
    this.list.innerHTML = '';
    for (const recipe of RECIPES[this.tab]) {
      const row = document.createElement('div');
      row.className = 'recipe';
      const req = document.createElement('div');
      req.className = 'req';
      const parts = Object.keys(recipe.in).map(k => `${recipe.in[k]}× ${ITEM_NAMES[k]}`);
      req.innerHTML = `<span style="color:${hex(ITEM_COLORS[recipe.out] || 0xffffff)};font-weight:bold">${ITEM_NAMES[recipe.out]} ×${recipe.n}</span><br>${parts.join(' + ')}`;
      const btn = document.createElement('button');
      btn.textContent = 'Crear';
      btn.disabled = !this.canCraft(recipe);
      btn.addEventListener('click', () => this.craft(recipe));
      row.appendChild(req);
      row.appendChild(btn);
      this.list.appendChild(row);
    }
    const lines = Object.keys(this.inv)
      .filter(k => this.inv[k] > 0)
      .map(k => `${ITEM_NAMES[k]}: ${this.inv[k]}`);
    this.invEl.innerHTML = '<b>Inventario</b><br>' + (lines.join(' · ') || 'Vacío');
  }
}
