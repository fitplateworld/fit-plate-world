// ==========================================
// 1. SUPABASE CONNECTION (FIT PLATE WORLD)
// ==========================================
const SUPABASE_URL = "https://" + "urgyzktvmoupulcmivt.supabase.co";
const SUPABASE_KEY = "sb_publishable_TPCzfuxo0TewlKrVB3Isyg_65Vbjp59";

let db = null;
const VIP_ACCESS_CODE = "FITPLATE2026";
const PAGE_SIZE = 20;

let recipePage = 0;
let foodPage = 0;

function getDb() {
  if (!db && window.supabase) {
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  return db;
}

function showTab(tabName) {
  document.querySelectorAll('.tab-section').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');
}

function isPremiumUser() {
  return localStorage.getItem('isPremium') === 'true';
}

function unlockPremium() {
  const code = document.getElementById('unlock-code').value.trim();
  if (code === VIP_ACCESS_CODE) {
    localStorage.setItem('isPremium', 'true');
    alert("Welcome to Fit Plate World Premium! All recipes and gym workouts are now unlocked.");
    fetchRecipes(recipePage);
    searchAllFoods(foodPage);
    fetchWorkouts();
  } else {
    alert("Invalid VIP code. Complete checkout on any plan below to receive your access code.");
  }
}

// ==========================================
// 2. HEIGHT, WEIGHT & GOAL CALCULATOR
// ==========================================
function saveProfile() {
  const sex = document.getElementById('user-sex').value;
  const age = parseFloat(document.getElementById('user-age').value) || 25;
  const height = parseFloat(document.getElementById('user-height').value) || 170;
  const weight = parseFloat(document.getElementById('user-weight').value) || 70;
  const activity = parseFloat(document.getElementById('user-activity').value) || 1.55;
  const goal = document.getElementById('user-goal').value;

  let bmr = (10 * weight) + (6.25 * height) - (5 * age) + (sex === 'male' ? 5 : -161);
  let tdee = Math.round(bmr * activity);
  let targetCalories = tdee;

  if (goal === 'loss') targetCalories = Math.max(1200, tdee - 500);
  if (goal === 'gain') targetCalories = tdee + 400;

  const profile = { sex, age, height, weight, activity, goal, targetCalories };
  localStorage.setItem('userProfile', JSON.stringify(profile));
  displayProfileSummary();
  fetchRecipes(recipePage);
  fetchWorkouts();
}

function displayProfileSummary() {
  const saved = JSON.parse(localStorage.getItem('userProfile'));
  if (!saved) return;
  document.getElementById('user-sex').value = saved.sex;
  document.getElementById('user-age').value = saved.age;
  document.getElementById('user-height').value = saved.height;
  document.getElementById('user-weight').value = saved.weight;
  document.getElementById('user-activity').value = saved.activity;
  document.getElementById('user-goal').value = saved.goal;

  const goalLabel = saved.goal === 'gain' ? 'Weight Gain' : saved.goal === 'loss' ? 'Weight Loss' : 'Maintenance';
  document.getElementById('target-summary').innerHTML = `
    Goal: <strong>${goalLabel}</strong> | Daily Target: <strong>${saved.targetCalories} kcal</strong> 
    (Based on ${saved.height} cm, ${saved.weight} kg). All recipes now show your exact ${goalLabel} portion!
  `;
}

function addFoodLog() {
  const name = document.getElementById('log-food-name').value.trim();
  const kcal = parseFloat(document.getElementById('log-food-kcal').value);
  if (!name || !kcal) return;
  const logs = JSON.parse(localStorage.getItem('foodLogs') || '[]');
  logs.push({ name, kcal });
  localStorage.setItem('foodLogs', JSON.stringify(logs));
  document.getElementById('log-food-name').value = '';
  document.getElementById('log-food-kcal').value = '';
  renderFoodLogs();
}

function renderFoodLogs() {
  const logs = JSON.parse(localStorage.getItem('foodLogs') || '[]');
  const list = document.getElementById('food-log-list');
  let total = 0;
  list.innerHTML = logs.map(item => {
    total += item.kcal;
    return `<li>${item.name} — <strong>${item.kcal} kcal</strong></li>`;
  }).join('') + `<li><strong>Total Consumed Today: ${total} kcal</strong></li>`;
}

function clearTodayLog() {
  localStorage.removeItem('foodLogs');
  renderFoodLogs();
}

// ==========================================
// 3. FETCH RECIPES FROM SUPABASE (20 PER PAGE)
// ==========================================
async function fetchRecipes(page = 0) {
  const client = getDb();
  if (!client) return;
  recipePage = Math.max(0, page);
  const container = document.getElementById('recipes-grid');
  container.innerHTML = "<div class='card'>Loading global recipes...</div>";

  const search = document.getElementById('recipe-search').value.trim();
  const continent = document.getElementById('recipe-continent').value;
  const from = recipePage * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = client.from('recipes').select('*').range(from, to);
  if (continent) query = query.ilike('Continent', continent);
  if (search) query = query.or(`Food_Name.ilike.%${search}%,Country.ilike.%${search}%`);

  const { data, error } = await query;
  document.getElementById('recipe-page-label').innerText = `Page ${recipePage + 1}`;

  if (error || !data || !data.length) {
    container.innerHTML = "<div class='card'>No recipes found yet. Add or upload rows into your Supabase 'recipes' table!</div>";
    return;
  }

  const profile = JSON.parse(localStorage.getItem('userProfile')) || { goal: 'maintain' };
  const unlocked = isPremiumUser();

  container.innerHTML = data.map(r => {
    const isLocked = (r.Access_Level || '').toLowerCase() === 'premium' && !unlocked;
    let portion = r.Maintenance_Portion_g;
    if (profile.goal === 'gain') portion = r.Weight_Gain_Portion_g;
    if (profile.goal === 'loss') portion = r.Weight_Loss_Portion_g;

    return `
      <div class="card">
        <span class="badge ${isLocked ? 'badge-premium' : 'badge-free'}">${r.Access_Level || 'Free'}</span>
        <span class="badge">${r.Continent || ''} • ${r.Country || ''}</span>
        <span class="badge">${r.Meal_Type || ''}</span>
        <h3>${r.Food_Name || 'Untitled Recipe'}</h3>
        <p><strong>Your Recommended Portion:</strong> ${portion || 'Standard'}g</p>
        <p><strong>Per 100g:</strong> ${r.Calories_100g || 0} kcal | P: ${r.Protein_100g || 0}g | C: ${r.Carbs_100g || 0}g | F: ${r.Fats_100g || 0}g | Fiber: ${r.Fiber_100g || 0}g</p>
        ${isLocked ? `
          <div class="locked-overlay">
            <strong>Premium Global Recipe</strong> — Upgrade to unlock ingredients, steps & storage lifespan.
            <br><button onclick="showTab('pricing')" class="btn-primary" style="margin-top:0.5rem;">View Plans</button>
          </div>
        ` : `
          <p><strong>Ingredients:</strong> ${r.Ingredients || ''}</p>
          <p><strong>Instructions:</strong> ${r.Recipe || ''}</p>
          <p><small><strong>Expiry:</strong> Fridge ${r.Fridge_Expiry || '-'} | Freezer ${r.Freezer_Expiry || '-'} | Cabinet ${r.Cabinet_Expiry || '-'}</small></p>
          <p><small><strong>Storage & Tips:</strong> ${r.Storage_Tips || ''} ${r.Extra_Tips || ''}</small></p>
          ${r.YouTube_Video_URL ? `<a href="${r.YouTube_Video_URL}" target="_blank" class="btn-secondary">Watch Video</a> ` : ''}
          ${r.Affiliate_Product_Links ? `<a href="${r.Affiliate_Product_Links}" target="_blank" class="btn-affiliate">Buy ${r.Affiliate_Product || 'Recommended Gear'}</a>` : ''}
        `}
      </div>
    `;
  }).join('');
}

function changeRecipePage(delta) {
  fetchRecipes(recipePage + delta);
}

// ==========================================
// 4. FOOD DATABASE + 3M+ OPEN FOOD FACTS API
// ==========================================
async function searchAllFoods(page = 0) {
  const client = getDb();
  if (!client) return;
  foodPage = Math.max(0, page);
  const container = document.getElementById('foods-grid');
  container.innerHTML = "<div class='card'>Searching Fit Plate World database...</div>";

  const q = document.getElementById('food-search').value.trim();
  const from = foodPage * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = client.from('food_database').select('*').range(from, to);
  if (q) query = query.ilike('Food_Name', `%${q}%`);

  const { data } = await query;
  document.getElementById('food-page-label').innerText = `Page ${foodPage + 1}`;
  const unlocked = isPremiumUser();

  if (data && data.length > 0) {
    container.innerHTML = data.map(f => {
      const isLocked = (f.Access_Level || '').toLowerCase() === 'premium' && !unlocked;
      return `
        <div class="card">
          <span class="badge ${isLocked ? 'badge-premium' : 'badge-free'}">${f.Access_Level || 'Free'}</span>
          <span class="badge">${f.Category || ''} • ${f.Country || ''}</span>
          <h3>${f.Food_Name || ''}</h3>
          <p><strong>Raw (100g):</strong> ${f.Raw_Calories_100g || 0} kcal | P: ${f.Raw_Protein_100g || 0}g | C: ${f.Raw_carbs_100g || 0}g | F: ${f.Raw_Fats_100g || 0}g | Fiber: ${f.Raw_Fiber_100g || 0}g</p>
          <p><strong>Cooked (100g):</strong> ${f.Cooked_Calories_100g || 0} kcal | P: ${f.Cooked_Protein_100g || 0}g | C: ${f.Cooked_Carbs_100g || 0}g | F: ${f.Cooked_Fats_100g || 0}g | Fiber: ${f.Cooked_Fiber_100g || 0}g</p>
          ${isLocked ? `<div class="locked-overlay">Upgrade to view raw/cooked storage days & sun-drying tips.</div>` : `
            <p><small><strong>Raw Expiry (Days):</strong> Fridge ${f.Raw_Fridge_Days || '-'} | Freezer ${f.Raw_Freezer_Days || '-'} | Cabinet ${f.Raw_Cabinet_Days || '-'}</small></p>
            <p><small><strong>Cooked Expiry (Days):</strong> Fridge ${f.Cooked_Fridge_Days || '-'} | Freezer ${f.Cooked_Freezer_Days || '-'} | Cabinet ${f.Cooked_Cabinet_Days || '-'}</small></p>
            <p><small><strong>Sun Drying:</strong> ${f.Sun_Drying || 'N/A'} | ${f.Storage_Tips || ''} ${f.Extra_Tips || ''}</small></p>
            ${f.Affiliate_Links ? `<a href="${f.Affiliate_Links}" target="_blank" class="btn-affiliate">Buy ${f.Affiliate_Products || 'Item'}</a>` : ''}
          `}
        </div>
      `;
    }).join('');
    return;
  }

  if (q) {
    container.innerHTML = "<div class='card'>Searching 3 million+ global food items...</div>";
    try {
      const apiUrl = "https://" + "world.openfoodfacts.org/cgi/search.pl?search_terms=" + encodeURIComponent(q) + "&search_simple=1&action=process&json=1&page_size=12";
      const res = await fetch(apiUrl);
      const ext = await res.json();
      if (ext.products && ext.products.length > 0) {
        container.innerHTML = ext.products.map(p => {
          const n = p.nutriments || {};
          return `
            <div class="card">
              <span class="badge badge-free">Global 3M+ Food API</span>
              <h3>${p.product_name || 'Global Food Item'}</h3>
              <p><strong>Per 100g:</strong> ${Math.round(n['energy-kcal_100g'] || 0)} kcal | Protein: ${n.proteins_100g || 0}g | Carbs: ${n.carbohydrates_100g || 0}g | Fats: ${n.fat_100g || 0}g</p>
              <button onclick="quickLog('${(p.product_name || 'Food').replace(/'/g, '')}', ${Math.round(n['energy-kcal_100g'] || 0)})" class="btn-primary">+ Log 100g</button>
            </div>
          `;
        }).join('');
        return;
      }
    } catch (e) {}
  }

  container.innerHTML = "<div class='card'>No food items found yet. Add rows to your Supabase 'food_database' table or search any global food name!</div>";
}

function changeFoodPage(delta) {
  searchAllFoods(foodPage + delta);
}

function quickLog(name, kcal) {
  const logs = JSON.parse(localStorage.getItem('foodLogs') || '[]');
  logs.push({ name, kcal });
  localStorage.setItem('foodLogs', JSON.stringify(logs));
  renderFoodLogs();
  alert(`Added ${name} (${kcal} kcal) to Today's Log!`);
}

// ==========================================
// 5. GYM WORKOUTS & MEAL SCHEDULES
// ==========================================
async function fetchWorkouts() {
  const client = getDb();
  if (!client) return;
  const container = document.getElementById('workouts-grid');
  const { data, error } = await client.from('gym_workouts').select('*').limit(50);

  if (error || !data || !data.length) {
    container.innerHTML = "<div class='card'>No gym workouts found yet. Add rows to your Supabase 'gym_workouts' table!</div>";
    return;
  }

  const profile = JSON.parse(localStorage.getItem('userProfile')) || { goal: 'maintain' };
  const unlocked = isPremiumUser();

  container.innerHTML = data.map(w => {
    const isLocked = (w.Access_Level || '').toLowerCase() === 'premium' && !unlocked;
    let meal = w.Maintenance_Meal;
    let video = w['Maintenance_Youtube URL'];
    if (profile.goal === 'gain') { meal = w.Weight_Gain_Meal; video = w['Weight_Gain_YouTube URL']; }
    if (profile.goal === 'loss') { meal = w.Weight_Loss_Meal; video = w['Weight_loss_YouTube URL']; }

    return `
      <div class="card">
        <span class="badge ${isLocked ? 'badge-premium' : 'badge-free'}">${w.Access_Level || 'Free'}</span>
        <h3>Workout Day ${w.Day_Number || ''}</h3>
        ${isLocked ? `
          <div class="locked-overlay">
            <strong>Premium Gym Workout</strong> — Upgrade to unlock this workout and meal plan.
            <br><button onclick="showTab('pricing')" class="btn-primary" style="margin-top:0.5rem;">Unlock Now</button>
          </div>
        ` : `
          <p><strong>Goal Meal Plan:</strong> ${meal || ''}</p>
          <p><strong>Gym Workout Details:</strong> ${w.Workout_Details || ''}</p>
          ${video ? `<a href="${video}" target="_blank" class="btn-secondary">Watch Workout Video</a> ` : ''}
          ${w.Affiliate_Link ? `<a href="${w.Affiliate_Link}" target="_blank" class="btn-affiliate">Get ${w.Affiliate_Product || 'Workout Gear'}</a>` : ''}
        `}
      </div>
    `;
  }).join('');
}

// ==========================================
// 6. EXPIRY TRACKER (LOCALSTORAGE)
// ==========================================
function addExpiryItem() {
  const item = document.getElementById('exp-item').value.trim();
  const zone = document.getElementById('exp-zone').value;
  const days = parseInt(document.getElementById('exp-days').value);
  if (!item || isNaN(days)) return;

  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + days);

  const list = JSON.parse(localStorage.getItem('expiryItems') || '[]');
  list.push({ item, zone, expiresOn: expiryDate.toDateString() });
  localStorage.setItem('expiryItems', JSON.stringify(list));
  document.getElementById('exp-item').value = '';
  document.getElementById('exp-days').value = '';
  renderExpiryList();
}

function renderExpiryList() {
  const list = JSON.parse(localStorage.getItem('expiryItems') || '[]');
  document.getElementById('expiry-list').innerHTML = list.map((x, idx) => `
    <div class="card">
      <span class="badge">${x.zone}</span>
      <h3>${x.item}</h3>
      <p>Use before: <strong>${x.expiresOn}</strong></p>
      <button onclick="removeExpiry(${idx})" class="btn-secondary">Remove</button>
    </div>
  `).join('');
}

function removeExpiry(idx) {
  const list = JSON.parse(localStorage.getItem('expiryItems') || '[]');
  list.splice(idx, 1);
  localStorage.setItem('expiryItems', JSON.stringify(list));
  renderExpiryList();
}

// ==========================================
// 7. REGIONAL PRICING & CHECKOUT
// ==========================================
async function fetchPricing() {
  const client = getDb();
  if (!client) return;
  const container = document.getElementById('pricing-grid');
  const region = document.getElementById('pricing-continent').value;

  let query = client.from('pricing').select('*');
  if (region) query = query.ilike('Continent', region);

  const { data, error } = await query;
  if (error || !data || !data.length) {
    container.innerHTML = "<div class='card'>No pricing plans found yet. Add rows to your Supabase 'pricing' table!</div>";
    return;
  }

  container.innerHTML = data.map(p => `
    <div class="card">
      <span class="badge badge-premium">${p.Continent || 'Global'} • ${p.Category || 'All Access'}</span>
      <h3>Premium Access (${p.Currency || 'USD'})</h3>
      <ul>
        ${p.Price_60_Days ? `<li>60 Days: <strong>${p.Currency} ${p.Price_60_Days}</strong></li>` : ''}
        ${p.Price_90_Days ? `<li>90 Days: <strong>${p.Currency} ${p.Price_90_Days}</strong></li>` : ''}
        ${p.Price_180_Days ? `<li>180 Days: <strong>${p.Currency} ${p.Price_180_Days}</strong></li>` : ''}
        ${p.Price_365_Days ? `<li>365 Days: <strong>${p.Currency} ${p.Price_365_Days}</strong></li>` : ''}
        ${p.Price_One_Time ? `<li>One-Time Lifetime: <strong>${p.Currency} ${p.Price_One_Time}</strong></li>` : ''}
      </ul>
      ${p.Checkout_URL ? `<a href="${p.Checkout_URL}" target="_blank" class="btn-primary" style="display:inline-block;text-decoration:none;">Subscribe / Buy Now</a>` : ''}
    </div>
  `).join('');
}

function initApp() {
  displayProfileSummary();
  renderFoodLogs();
  renderExpiryList();
  fetchRecipes(0);
  searchAllFoods(0);
  fetchWorkouts();
  fetchPricing();
}

window.onload = function() {
  displayProfileSummary();
  renderFoodLogs();
  renderExpiryList();
  if (window.supabase) initApp();
};
