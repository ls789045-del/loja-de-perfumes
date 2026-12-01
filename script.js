// ====== CONFIG ======
const SUPABASE_URL = "https://otydgazgwfnnponbkxgz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_oQI9fjRD02P2bExq87ySLw_JZJ6cVIh";
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ====== ESTADO ======
let products = [];
let cart = JSON.parse(localStorage.getItem("cart") || "[]"); // [{id, qty}]
let activeCategory = "Todos";
let searchTerm = "";

// ====== HELPERS ======
const $ = (s) => document.querySelector(s);
const money = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const saveCart = () => localStorage.setItem("cart", JSON.stringify(cart));

// Frasco ilustrado (usado quando o produto não tem image_url)
function bottleImg(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},40%,94%)"/><stop offset="1" stop-color="hsl(${h},45%,82%)"/></linearGradient>
      <linearGradient id="liq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${h},65%,55%)"/><stop offset="1" stop-color="hsl(${h},70%,35%)"/></linearGradient>
    </defs>
    <rect width="300" height="300" fill="url(#bg)"/>
    <ellipse cx="150" cy="262" rx="70" ry="8" fill="rgba(0,0,0,.12)"/>
    <rect x="132" y="38" width="36" height="34" rx="4" fill="#c9a45c"/>
    <rect x="140" y="70" width="20" height="16" fill="#e8e8e8"/>
    <rect x="85" y="84" width="130" height="172" rx="22" fill="rgba(255,255,255,.55)" stroke="#fff" stroke-width="3"/>
    <rect x="95" y="130" width="110" height="116" rx="14" fill="url(#liq)"/>
    <rect x="110" y="160" width="80" height="50" rx="6" fill="rgba(255,255,255,.85)"/>
    <text x="150" y="190" font-family="Georgia,serif" font-size="14" text-anchor="middle" fill="#333">${name.slice(0, 14).replace(/[<&>]/g, "")}</text>
    <rect x="104" y="96" width="10" height="130" rx="5" fill="rgba(255,255,255,.5)"/>
  </svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}
const imgOf = (p) => p.image_url || bottleImg(p.name);

// ====== PRODUTOS (READ) ======
async function loadProducts() {
  const { data, error } = await db.from("products").select("*").order("id");
  if (error) { $("#grid").innerHTML = `<p class="empty">Erro ao carregar: ${esc(error.message)}</p>`; return; }
  products = data;
  renderFilters();
  renderGrid();
  renderCart();
  if (!$("#adminArea").hidden) renderAdminList();
}

function renderFilters() {
  const cats = ["Todos", ...new Set(products.map((p) => p.category).filter(Boolean))];
  $("#filters").innerHTML = cats
    .map((c) => `<button class="chip ${c === activeCategory ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`)
    .join("");
}

function renderGrid() {
  const list = products.filter((p) =>
    (activeCategory === "Todos" || p.category === activeCategory) &&
    p.name.toLowerCase().includes(searchTerm.toLowerCase()));
  $("#grid").innerHTML = list.length
    ? list.map((p) => `
      <article class="card">
        <img src="${imgOf(p)}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src=bottleImg(this.alt)">
        <div class="card-body">
          <span class="tag">${esc(p.category || "Perfume")}</span>
          <h3>${esc(p.name)}</h3>
          <p>${esc(p.description || "")}</p>
          <div class="price">${money(p.price)}</div>
          <button class="btn-add" data-add="${p.id}">Adicionar ao carrinho</button>
        </div>
      </article>`).join("")
    : `<p class="empty">Nenhum perfume encontrado.</p>`;
}

// ====== CARRINHO ======
function addToCart(id) {
  const item = cart.find((i) => i.id === id);
  item ? item.qty++ : cart.push({ id, qty: 1 });
  saveCart(); renderCart(); openPanel("cartDrawer");
}
function changeQty(id, delta) {
  const item = cart.find((i) => i.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter((i) => i.id !== id);
  saveCart(); renderCart();
}
function removeFromCart(id) { cart = cart.filter((i) => i.id !== id); saveCart(); renderCart(); }

function cartDetailed() {
  return cart.map((i) => ({ ...i, p: products.find((p) => p.id === i.id) })).filter((i) => i.p);
}
function cartTotal() { return cartDetailed().reduce((s, i) => s + i.p.price * i.qty, 0); }

function renderCart() {
  const items = cartDetailed();
  $("#cartCount").textContent = items.reduce((s, i) => s + i.qty, 0);
  $("#cartTotal").textContent = money(cartTotal());
  $("#cartItems").innerHTML = items.length
    ? items.map(({ p, qty }) => `
      <div class="cart-item">
        <img src="${imgOf(p)}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src=bottleImg(this.alt)">
        <div>
          <strong>${esc(p.name)}</strong><br><small>${money(p.price)}</small>
          <div class="qty">
            <button data-dec="${p.id}">−</button><span>${qty}</span><button data-inc="${p.id}">+</button>
          </div>
        </div>
        <button class="rm" data-rm="${p.id}">remover</button>
      </div>`).join("")
    : `<p class="empty">Seu carrinho está vazio 🛍️</p>`;
}

// ====== CHECKOUT (cria pedido no Supabase) ======
async function submitOrder(e) {
  e.preventDefault();
  const msg = $("#checkoutMsg");
  const items = cartDetailed();
  if (!items.length) { msg.className = "msg err"; msg.textContent = "Carrinho vazio."; return; }

  const f = new FormData(e.target);
  const order = {
    customer_name: f.get("customer_name").trim(),
    phone: f.get("phone").trim(),
    address: f.get("address").trim(),
    total: cartTotal(),
    items: items.map((i) => ({ id: i.p.id, name: i.p.name, price: i.p.price, qty: i.qty })),
  };
  const { error } = await db.from("orders").insert(order);
  if (error) { msg.className = "msg err"; msg.textContent = "Erro: " + error.message; return; }

  msg.className = "msg ok";
  msg.textContent = "✅ Pedido realizado! Entraremos em contato pelo WhatsApp.";
  cart = []; saveCart(); renderCart(); e.target.reset();
  setTimeout(closeAll, 2500);
}

// ====== UI: painéis ======
function openPanel(id) { $("#" + id).classList.add("open"); $("#overlay").classList.add("show"); }
function closeAll() {
  document.querySelectorAll(".drawer.open, .modal.open").forEach((el) => el.classList.remove("open"));
  $("#overlay").classList.remove("show");
}

// ====== ADMIN (CREATE / UPDATE / DELETE) ======
async function checkSession() {
  const { data } = await db.auth.getSession();
  const logged = !!data.session;
  $("#loginForm").hidden = logged;
  $("#adminArea").hidden = !logged;
  if (logged) { $("#adminUser").textContent = data.session.user.email; renderAdminList(); }
}

function renderAdminList() {
  $("#adminList").innerHTML = products.map((p) => `
    <div class="admin-item">
      <img src="${imgOf(p)}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src=bottleImg(this.alt)">
      <div><strong>${esc(p.name)}</strong><br><small>${money(p.price)} • ${esc(p.category || "-")}</small></div>
      <button class="btn-edit" data-edit="${p.id}">Editar</button>
      <button class="btn-del" data-del="${p.id}">Excluir</button>
    </div>`).join("");
}

async function saveProduct(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const id = f.get("id");
  const payload = {
    name: f.get("name").trim(),
    price: parseFloat(f.get("price")),
    category: f.get("category").trim() || null,
    image_url: f.get("image_url").trim() || null,
    description: f.get("description").trim() || null,
  };
  const { error } = id
    ? await db.from("products").update(payload).eq("id", id)   // UPDATE
    : await db.from("products").insert(payload);               // CREATE
  const msg = $("#adminMsg");
  if (error) { msg.className = "msg err"; msg.textContent = "Erro: " + error.message; return; }
  msg.className = "msg ok"; msg.textContent = id ? "Produto atualizado!" : "Produto criado!";
  e.target.reset(); e.target.elements.id.value = "";
  loadProducts();
}

async function deleteProduct(id) {
  if (!confirm("Excluir este produto?")) return;
  const { error } = await db.from("products").delete().eq("id", id); // DELETE
  if (error) { $("#adminMsg").className = "msg err"; $("#adminMsg").textContent = error.message; return; }
  cart = cart.filter((i) => i.id !== Number(id)); saveCart();
  loadProducts();
}

function editProduct(id) {
  const p = products.find((x) => x.id === Number(id));
  const form = $("#productForm");
  form.elements.id.value = p.id;
  form.elements.name.value = p.name;
  form.elements.price.value = p.price;
  form.elements.category.value = p.category || "";
  form.elements.image_url.value = p.image_url || "";
  form.elements.description.value = p.description || "";
  form.scrollIntoView({ behavior: "smooth" });
}

// ====== EVENTOS ======
document.addEventListener("click", (e) => {
  const t = e.target.closest("button, #overlay");
  if (!t) return;
  const d = t.dataset;
  if (d.add) addToCart(Number(d.add));
  else if (d.inc) changeQty(Number(d.inc), 1);
  else if (d.dec) changeQty(Number(d.dec), -1);
  else if (d.rm) removeFromCart(Number(d.rm));
  else if (d.cat) { activeCategory = d.cat; renderFilters(); renderGrid(); }
  else if (d.edit) editProduct(d.edit);
  else if (d.del) deleteProduct(d.del);
  else if (d.close || t.id === "overlay") closeAll();
});

$("#search").addEventListener("input", (e) => { searchTerm = e.target.value; renderGrid(); });
$("#btnCart").addEventListener("click", () => openPanel("cartDrawer"));
$("#btnCheckout").addEventListener("click", () => {
  if (!cart.length) return alert("Seu carrinho está vazio.");
  $("#checkoutTotal").textContent = money(cartTotal());
  $("#checkoutMsg").textContent = "";
  closeAll(); openPanel("checkoutModal");
});
$("#checkoutForm").addEventListener("submit", submitOrder);

$("#btnAdmin").addEventListener("click", () => { openPanel("adminModal"); checkSession(); });
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const { error } = await db.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
  $("#adminMsg").className = "msg err";
  $("#adminMsg").textContent = error ? "Login inválido." : "";
  if (!error) checkSession();
});
$("#btnLogout").addEventListener("click", async () => { await db.auth.signOut(); checkSession(); });
$("#productForm").addEventListener("submit", saveProduct);
$("#btnCancel").addEventListener("click", () => { $("#productForm").reset(); $("#productForm").elements.id.value = ""; });

// ====== INICIAR ======
loadProducts();
