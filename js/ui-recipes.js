// Handload recipes: a reloader's own notes (bullet, powder, charge, primer,
// brass, lengths, and what the chronograph and target said). Loads in a
// rifle can point at the recipe they were loaded from. The app never
// suggests or checks a charge: that comes from a current load manual.

import * as store from './store.js';
import { cartridgeFor, sameCartridge } from './cartridges.js';
import { state, ui, esc, fmt, fmtLen, ufield, num } from './ui-core.js';
import { field } from './ui-rifles.js';
import { backupBanner } from './ui-shoot.js';

const NUM = 'inputmode="decimal"';

export const SAFETY =
  'Your own notes. The app does not check charges against published data. Always start from a current load manual, work up from the start charge, and watch for pressure signs.';

/** Loads (in any rifle) loaded from this recipe. */
export function recipeUses(r) {
  const out = [];
  for (const g of state.guns) for (const l of g.loads) if (l.recipeId === r.id) out.push({ gun: g, load: l });
  return out;
}

function summary(r) {
  return [
    r.charge !== '' && r.powder ? `${fmt(num(r.charge), 1)} gr ${r.powder}` : r.powder,
    r.primer,
    r.brass ? `${r.brass}${num(r.firings) > 0 ? ` (${num(r.firings)}×)` : ''}` : '',
    num(r.coal) > 0 ? `COAL ${fmtLen(num(r.coal), 3)}` : '',
    num(r.cbto) > 0 ? `CBTO ${fmtLen(num(r.cbto), 3)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function results(r) {
  return [
    num(r.velocity) > 0 ? `${fmt(num(r.velocity), 0)} fps` : '',
    num(r.sd) > 0 ? `SD ${fmt(num(r.sd), 1)}` : '',
    num(r.es) > 0 ? `ES ${fmt(num(r.es), 0)}` : '',
    num(r.group) > 0 ? `${fmt(num(r.group), 2)} MOA` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function viewRecipes() {
  const list = [...(state.recipes || [])].sort(
    (a, b) => String(a.cartridge).localeCompare(String(b.cartridge)) || String(a.name).localeCompare(String(b.name)),
  );
  const groups = new Map();
  for (const r of list) {
    const k = cartridgeFor(r.cartridge)?.name || r.cartridge || 'Other';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const html = [...groups.entries()]
    .map(
      ([cart, rs]) =>
        `<div class="card"><h2>${esc(cart)}</h2><ul class="load-list">${rs
          .map(
            (
              r,
            ) => `<li><a class="recipe-link" href="#recipe/${r.id}"><b>${esc(store.recipeLabel(r))}</b>${r.status === 'proven' ? ' <span class="tag">proven</span>' : r.status === 'testing' ? ' <span class="tag">testing</span>' : ''}
            <div class="muted small">${esc(summary(r)) || 'No components yet'}</div>
            ${results(r) ? `<div class="small">${esc(results(r))}</div>` : ''}</a></li>`,
          )
          .join('')}</ul></div>`,
    )
    .join('');
  return `${backupBanner()}
    <div class="card">
      <h2>Handload recipes</h2>
      <p class="muted">Bullet, powder, charge, primer, brass and lengths for each load you build, with what the chronograph and target said. A load in a rifle can be linked to the recipe it came from.</p>
      <p class="warn-text small">${esc(SAFETY)}</p>
      <a class="btn primary" href="#recipe/new">Add a recipe</a>
    </div>
    ${html || '<div class="card muted">No recipes yet.</div>'}`;
}

export function viewRecipeForm(id) {
  const existing = id !== 'new' ? (state.recipes || []).find((r) => r.id === id) : null;
  if (id !== 'new' && !existing) return '<div class="card">Recipe not found.</div>';
  const r = existing || { ...store.newRecipe(), ...(ui.recipeDraft || {}) };
  if (!existing) ui.recipeDraft = null;
  const uses = existing ? recipeUses(existing) : [];
  const fitting = existing ? state.guns.filter((g) => !r.cartridge || !cartridgeFor(r.cartridge) || sameCartridge(cartridgeFor(r.cartridge), g.caliber)) : [];
  const opt = (v, t, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(t)}</option>`;
  return `<form class="card" data-form="recipe" data-id="${esc(id)}">
    <h2>${existing ? 'Edit recipe' : 'New recipe'}</h2>
    <p class="warn-text small">${esc(SAFETY)}</p>
    <div class="grid">
      ${field('Name', 'name', r.name, 'placeholder="e.g. 140 ELD-M over H4350"')}
      ${field('Cartridge', 'cartridge', r.cartridge, 'required placeholder="e.g. 6.5 Creedmoor"')}
      ${field('Bullet', 'bullet', r.bullet, 'placeholder="e.g. Hornady 140 ELD-M"')}
      ${field('Bullet weight (gr)', 'weight', r.weight, NUM)}
      ${field('Powder', 'powder', r.powder, 'placeholder="e.g. Hodgdon H4350"')}
      ${field('Charge (gr)', 'charge', r.charge, NUM)}
      ${field('Primer', 'primer', r.primer, 'placeholder="e.g. CCI BR-2"')}
      ${field('Brass', 'brass', r.brass, 'placeholder="e.g. Lapua small primer"')}
      ${field('Times fired', 'firings', r.firings, NUM)}
      ${ufield('Trim length', 'len', 'trim', r.trim, NUM)}
      ${ufield('Overall length (COAL)', 'len', 'coal', r.coal, NUM)}
      ${ufield('Base to ogive (CBTO)', 'len', 'cbto', r.cbto, NUM, 'Optional')}
      <label>Worked up in<select name="gunId">${opt('', 'Not set', r.gunId)}${state.guns.map((g) => opt(g.id, store.gunLabel(g), r.gunId)).join('')}</select></label>
      <label>Status<select name="status">${opt('testing', 'Testing', r.status)}${opt('proven', 'Proven', r.status)}${opt('retired', 'Retired', r.status)}</select></label>
    </div>
    <h3>Results</h3>
    <div class="grid">
      ${field('Average velocity (fps)', 'velocity', r.velocity, NUM)}
      ${field('SD (fps)', 'sd', r.sd, NUM)}
      ${field('ES (fps)', 'es', r.es, NUM)}
      ${field('Group (MOA)', 'group', r.group, NUM)}
      <label>Date<input name="date" type="date" value="${esc(r.date || new Date().toISOString().slice(0, 10))}"></label>
    </div>
    <label class="full">Notes<textarea name="notes" rows="3" placeholder="Seating depth / jump, crimp, annealing, temperature, pressure signs…">${esc(r.notes || '')}</textarea></label>
    <div class="row">
      <button class="btn primary" type="submit">Save</button>
      ${existing ? `<button class="btn" type="button" data-action="recipe-copy" data-id="${r.id}">Copy as a new test</button><button class="btn danger" type="button" data-action="recipe-delete" data-id="${r.id}">Delete</button>` : ''}
    </div>
  </form>
  ${
    existing
      ? `<div class="card">
    <h2>Loads from this recipe</h2>
    ${
      uses.length
        ? `<ul class="load-list">${uses.map((u) => `<li><a href="#load/${u.gun.id}/${u.load.id}">${esc(store.gunLabel(u.gun))} · ${esc(store.loadLabel(u.load))}</a></li>`).join('')}</ul>`
        : '<p class="muted">None yet. Make a load to get holds and DOPE for it in a rifle.</p>'
    }
    ${
      fitting.length
        ? `<div class="row"><select data-recipe-gun aria-label="Rifle">${fitting.map((g) => opt(g.id, store.gunLabel(g), r.gunId || fitting[0].id)).join('')}</select>
           <button class="btn" type="button" data-action="recipe-load" data-id="${r.id}">Make a load from it</button></div>
           <p class="hint">Fills in the name, bullet, weight and your average velocity. Pick the bullet in the library there for its BC.</p>`
        : '<p class="hint">Add a rifle in this caliber to make a load from it.</p>'
    }
  </div>`
      : ''
  }`;
}

/** Fields for a new load from a recipe, in the given rifle. */
export function loadFromRecipe(r, gun) {
  const v = num(r.velocity);
  return {
    name: r.name || store.recipeLabel(r),
    bullet: r.bullet || '',
    weight: num(r.weight) > 0 ? num(r.weight) : '',
    diameter: cartridgeFor(gun?.caliber)?.diameter || cartridgeFor(r.cartridge)?.diameter || '',
    muzzleVelocity: v > 0 ? v : '',
    mvSource: v > 0 ? 'chrono' : '',
    recipeId: r.id,
  };
}

/** The "Handload recipe" picker on a load form. */
export function recipePicker(gun, l) {
  const cart = cartridgeFor(gun.caliber);
  const rs = (state.recipes || []).filter((r) => r.id === l.recipeId || !cart || !cartridgeFor(r.cartridge) || sameCartridge(cart, r.cartridge));
  if (!rs.length && !l.recipeId) return '';
  return `<label>Handload recipe<select name="recipeId"><option value="">None (factory or not recorded)</option>${rs
    .map((r) => `<option value="${esc(r.id)}" ${l.recipeId === r.id ? 'selected' : ''}>${esc(store.recipeLabel(r))}</option>`)
    .join(
      '',
    )}</select>${l.recipeId && rs.some((r) => r.id === l.recipeId) ? `<small><a href="#recipe/${esc(l.recipeId)}">Open the recipe</a></small>` : ''}</label>`;
}
