const state = {
  route: getRoute(),
  menu: [],
  rewards: [],
  availableRedemptions: [],
  authUser: null,
  cart: loadCart(),
  category: "Todas"
};

const navItems = [
  { route: "home", label: "Inicio" },
  { route: "menu", label: "Menu" },
  { route: "delivery", label: "Pedidos" },
  { route: "reservations", label: "Reservas" },
  { route: "profile", label: "Perfil" }
];

window.addEventListener("hashchange", () => {
  state.route = getRoute();
  render();
});

function getRoute() {
  return window.location.hash.replace(/^#\//, "") || "home";
}

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem("cr_cart") || "[]");
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem("cr_cart", JSON.stringify(state.cart));
}

function money(cents) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0
  }).format(cents / 100);
}

function toast(title, message) {
  const stack = document.getElementById("toast-stack");
  const node = document.createElement("div");
  node.className = "toast";
  node.innerHTML = `<strong>${title}</strong><span>${message}</span>`;
  stack.appendChild(node);
  setTimeout(() => node.remove(), 3600);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
    ...options
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "No fue posible completar la operacion");
  }
  return payload;
}

function setRoute(route) {
  window.location.hash = `#/${route}`;
}

async function bootstrap() {
  try {
    const data = await api("/api/bootstrap");
    state.menu = data.menu;
    state.rewards = data.rewards;
    state.authUser = data.authUser;
    state.availableRedemptions = data.availableRedemptions || [];
    render();
  } catch (error) {
    toast("Error de inicio", error.message);
  }
}

function addToCart(menuItemId) {
  const existing = state.cart.find((item) => item.menuItemId === menuItemId);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({ menuItemId, quantity: 1 });
  }
  saveCart();
  render();
}

function updateCart(menuItemId, quantity) {
  state.cart = state.cart
    .map((item) => (item.menuItemId === menuItemId ? { ...item, quantity } : item))
    .filter((item) => item.quantity > 0);
  saveCart();
  render();
}

function getCartDetails() {
  return state.cart
    .map((item) => {
      const menuItem = state.menu.find((entry) => entry.id === item.menuItemId);
      return menuItem ? { ...item, ...menuItem, total: menuItem.price_cents * item.quantity } : null;
    })
    .filter(Boolean);
}

function orderPreview() {
  const items = getCartDetails();
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const deliveryFee = subtotal >= 20000000 ? 0 : 2400000;
  return { items, subtotal, deliveryFee, total: subtotal + deliveryFee };
}

function buildNav() {
  const nav = document.getElementById("main-nav");
  nav.innerHTML = navItems
    .map((item) => `<a class="nav-link ${state.route === item.route ? "active" : ""}" href="#/${item.route}">${item.label}</a>`)
    .join("");

  const actions = document.getElementById("topbar-actions");
  const cartCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  actions.innerHTML = state.authUser
    ? `<span class="badge">${state.authUser.name}</span><button class="ghost-button" data-action="logout">Salir</button><span class="badge">Carrito ${cartCount}</span>`
    : `<a class="secondary-button" href="#/login">Iniciar sesion</a><span class="badge">Carrito ${cartCount}</span>`;

  const logoutButton = actions.querySelector('[data-action="logout"]');
  if (logoutButton) {
    logoutButton.addEventListener("click", handleLogout);
  }
}

function render() {
  buildNav();
  const app = document.getElementById("app");

  if (state.route === "home") {
    app.innerHTML = homeView();
  } else if (state.route === "menu") {
    app.innerHTML = menuView();
    bindMenu();
  } else if (state.route === "delivery") {
    app.innerHTML = deliveryView();
    bindDelivery();
  } else if (state.route === "reservations") {
    app.innerHTML = reservationsView();
    bindReservations();
  } else if (state.route === "login") {
    app.innerHTML = loginView();
    bindLogin();
  } else if (state.route === "profile") {
    renderProfile(app);
  } else {
    app.innerHTML = notFoundView();
  }
}

function homeView() {
  return `
    <section class="page">
      <section class="hero">
        <div>
          <div class="eyebrow">Restaurante tematico | Delivery | Reservas</div>
          <h1>Donde cada plato cuenta una historia de amor perdido.</h1>
          <p class="lead">La nueva arquitectura conserva el concepto del legacy, pero convierte los mocks en logica real con API, sesion, pedidos y reservas persistidos.</p>
          <div class="actions-row">
            <a class="primary-button" href="#/menu">Explorar menu</a>
            <a class="secondary-button" href="#/reservations">Reservar mesa</a>
          </div>
        </div>
      </section>
      <section class="cards-grid">
        <article class="card"><div class="eyebrow">01</div><h3>Menu</h3><p class="muted">Categorias y platos servidos por API.</p></article>
        <article class="card"><div class="eyebrow">02</div><h3>Delivery</h3><p class="muted">Subtotal, domicilio, recompensas y factura persistidos.</p></article>
        <article class="card"><div class="eyebrow">03</div><h3>Perfiles</h3><p class="muted">Cliente y administrador con vistas separadas.</p></article>
      </section>
    </section>
  `;
}

function menuView() {
  const categories = ["Todas", ...new Set(state.menu.map((item) => item.category))];
  const filtered = state.category === "Todas" ? state.menu : state.menu.filter((item) => item.category === state.category);
  return `
    <section class="page">
      <section class="panel">
        <div class="eyebrow">Catalogo</div>
        <h2>Menu del Desamor</h2>
        <p class="lead">El menu del legacy ahora es catalogo persistible y administrable.</p>
        <div class="filter-row">
          ${categories
            .map((category) => `<button class="${state.category === category ? "primary-button" : "secondary-button"}" data-category="${category}">${category}</button>`)
            .join("")}
        </div>
      </section>
      <section class="menu-grid">
        ${filtered
          .map(
            (item) => `
              <article class="menu-card">
                <img src="${item.image_url}" alt="${item.name}" />
                <div class="menu-card-body">
                  <span class="badge">${item.category}</span>
                  <h3>${item.name}</h3>
                  <p class="muted">${item.description}</p>
                  <div class="inline-actions">
                    <span class="price">${money(item.price_cents)}</span>
                    <button class="primary-button" data-add="${item.id}">Agregar</button>
                  </div>
                </div>
              </article>
            `
          )
          .join("")}
      </section>
    </section>
  `;
}

function bindMenu() {
  document.querySelectorAll("[data-category]").forEach((button) => {
    button.addEventListener("click", () => {
      state.category = button.dataset.category;
      render();
    });
  });
  document.querySelectorAll("[data-add]").forEach((button) => {
    button.addEventListener("click", () => {
      addToCart(button.dataset.add);
      toast("Carrito actualizado", "El plato fue agregado al pedido.");
    });
  });
}

function deliveryView() {
  const preview = orderPreview();
  if (!preview.items.length) {
    return `<section class="page"><article class="empty-state center"><h2>Tu carrito esta vacio</h2><p class="lead">Agrega platos desde el menu para activar pedidos, puntos y factura.</p><a class="primary-button" href="#/menu">Ir al menu</a></article></section>`;
  }

  return `
    <section class="page">
      <div class="layout-2-1">
        <section class="panel stack">
          <div class="eyebrow">Carrito</div>
          <h2>Pedido a domicilio</h2>
          ${preview.items
            .map(
              (item) => `
                <div class="list-row">
                  <div>
                    <strong>${item.name}</strong>
                    <div class="meta">${item.category}</div>
                    <div class="meta">${money(item.price_cents)} x ${item.quantity}</div>
                  </div>
                  <div class="stack">
                    <strong>${money(item.total)}</strong>
                    <div class="inline-actions">
                      <button class="secondary-button" data-minus="${item.id}">-</button>
                      <button class="secondary-button" data-plus="${item.id}">+</button>
                    </div>
                  </div>
                </div>
              `
            )
            .join("")}
        </section>
        <aside class="panel stack">
          <h3>Resumen</h3>
          <div class="summary-row"><span>Subtotal</span><strong>${money(preview.subtotal)}</strong></div>
          <div class="summary-row"><span>Domicilio</span><strong>${money(preview.deliveryFee)}</strong></div>
          <div class="summary-row"><span>Total estimado</span><strong class="highlight">${money(preview.total)}</strong></div>
          <form class="form-grid" id="order-form">
            <label>Nombre completo<input name="customerName" required /></label>
            <label>Telefono<input name="phone" required /></label>
            <label>Direccion<textarea name="address" required></textarea></label>
            <label>Notas<textarea name="notes"></textarea></label>
            ${
              state.authUser?.role === "client" && state.availableRedemptions.length
                ? `<label>Recompensa disponible<select name="rewardRedemptionId"><option value="">Sin recompensa</option>${state.availableRedemptions
                    .map((item) => `<option value="${item.id}">${item.reward_name}</option>`)
                    .join("")}</select></label>`
                : ""
            }
            <button class="primary-button" type="submit">Confirmar pedido</button>
          </form>
        </aside>
      </div>
    </section>
  `;
}

function bindDelivery() {
  document.querySelectorAll("[data-minus]").forEach((button) => {
    button.addEventListener("click", () => {
      const current = state.cart.find((item) => item.menuItemId === button.dataset.minus);
      updateCart(button.dataset.minus, (current?.quantity || 1) - 1);
    });
  });
  document.querySelectorAll("[data-plus]").forEach((button) => {
    button.addEventListener("click", () => {
      const current = state.cart.find((item) => item.menuItemId === button.dataset.plus);
      updateCart(button.dataset.plus, (current?.quantity || 0) + 1);
    });
  });
  const form = document.getElementById("order-form");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    try {
      const order = await api("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName: formData.get("customerName"),
          phone: formData.get("phone"),
          address: formData.get("address"),
          notes: formData.get("notes"),
          rewardRedemptionId: formData.get("rewardRedemptionId") || null,
          items: state.cart
        })
      });
      state.cart = [];
      saveCart();
      toast("Pedido creado", `Factura ${order.invoiceNumber} por ${money(order.totalCents)}.`);
      await bootstrap();
      setRoute("profile");
    } catch (error) {
      toast("Pedido no creado", error.message);
    }
  });
}

function reservationsView() {
  return `
    <section class="page">
      <div class="grid-2">
        <section class="panel">
          <div class="eyebrow">Reservas</div>
          <h2>Reserva tu mesa</h2>
          <p class="lead">Las reservas ya no son solo una pantalla de confirmacion: quedan registradas y visibles en perfil y admin.</p>
          <form class="form-grid" id="reservation-form">
            <label>Nombre completo<input name="name" required /></label>
            <div class="form-grid two">
              <label>Telefono<input name="phone" required /></label>
              <label>Email<input name="email" type="email" required /></label>
            </div>
            <div class="form-grid two">
              <label>Fecha<input name="date" type="date" required /></label>
              <label>Hora<input name="time" type="time" required /></label>
            </div>
            <label>Numero de personas<select name="guests"><option value="1">1</option><option value="2" selected>2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label>
            <label>Notas<textarea name="notes"></textarea></label>
            <button class="primary-button" type="submit">Confirmar reserva</button>
          </form>
        </section>
        <section class="panel stack">
          <div class="card"><strong>Concepto preservado</strong><p class="muted">Mantuvimos el tono emocional, pero ahora con operacion real.</p></div>
          <div class="card"><strong>Operacion lista para nube</strong><p class="muted">Cloud Run sirve frontend y backend; PostgreSQL puede ir en Cloud SQL.</p></div>
        </section>
      </div>
    </section>
  `;
}

function bindReservations() {
  document.getElementById("reservation-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const result = await api("/api/reservations", {
        method: "POST",
        body: JSON.stringify({
          name: formData.get("name"),
          phone: formData.get("phone"),
          email: formData.get("email"),
          date: formData.get("date"),
          time: formData.get("time"),
          guests: formData.get("guests"),
          notes: formData.get("notes")
        })
      });
      event.currentTarget.reset();
      toast("Reserva confirmada", `Codigo ${result.reservationNumber}`);
      if (state.authUser) {
        setRoute("profile");
      }
    } catch (error) {
      toast("Reserva no creada", error.message);
    }
  });
}

function loginView() {
  return `
    <section class="page">
      <div class="grid-2">
        <article class="panel">
          <div class="eyebrow">Acceso</div>
          <h2>Iniciar sesion</h2>
          <form class="form-grid" id="login-form">
            <label>Email<input name="email" type="email" required /></label>
            <label>Contrasena<input name="password" type="password" required /></label>
            <button class="primary-button" type="submit">Entrar</button>
          </form>
        </article>
        <article class="panel stack">
          <div class="card"><strong>Demo admin</strong><p class="muted">admin@corazonroto.com / admin123</p></div>
          <div class="card"><strong>Demo cliente</strong><p class="muted">cliente@demo.com / cliente123</p></div>
        </article>
      </div>
    </section>
  `;
}

function bindLogin() {
  document.getElementById("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const result = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password")
        })
      });
      state.authUser = result.user;
      await bootstrap();
      setRoute("profile");
    } catch (error) {
      toast("Login fallido", error.message);
    }
  });
}

async function renderProfile(app) {
  if (!state.authUser) {
    app.innerHTML = `<section class="page"><article class="empty-state center"><h2>Debes iniciar sesion</h2><p class="lead">El perfil replica la separacion cliente/admin del legacy, ahora respaldada por backend.</p><a class="primary-button" href="#/login">Ir a login</a></article></section>`;
    return;
  }

  if (state.authUser.role === "admin") {
    const dashboard = await api("/api/admin/dashboard");
    app.innerHTML = `
      <section class="page">
        <section class="panel"><div class="eyebrow">Administrador</div><h2>Panel de operacion</h2></section>
        <section class="stats-grid">
          <article class="stat"><div class="meta">Ventas hoy</div><h3>${money(dashboard.metrics.salesTodayCents)}</h3></article>
          <article class="stat"><div class="meta">Pedidos hoy</div><h3>${dashboard.metrics.ordersToday}</h3></article>
          <article class="stat"><div class="meta">Reservas hoy</div><h3>${dashboard.metrics.reservationsToday}</h3></article>
          <article class="stat"><div class="meta">Clientes</div><h3>${dashboard.metrics.clients}</h3></article>
        </section>
        <div class="grid-2">
          <section class="table-wrap">
            <h3>Pedidos recientes</h3>
            <table><thead><tr><th>Pedido</th><th>Cliente</th><th>Estado</th><th>Total</th></tr></thead><tbody>${dashboard.recentOrders
              .map((order) => `<tr><td>${order.order_number}</td><td>${order.customer_name}</td><td>${order.status}</td><td>${money(order.total_cents)}</td></tr>`)
              .join("")}</tbody></table>
          </section>
          <section class="table-wrap">
            <h3>Reservas proximas</h3>
            <table><thead><tr><th>Codigo</th><th>Cliente</th><th>Fecha</th><th>Personas</th></tr></thead><tbody>${dashboard.upcomingReservations
              .map((reservation) => `<tr><td>${reservation.reservation_number}</td><td>${reservation.full_name}</td><td>${reservation.reservation_date} ${reservation.reservation_time}</td><td>${reservation.guest_count}</td></tr>`)
              .join("")}</tbody></table>
          </section>
        </div>
      </section>
    `;
    return;
  }

  const profile = await api("/api/profile/client");
  state.availableRedemptions = profile.availableRedemptions;
  const totalSpent = profile.orders.reduce((sum, item) => sum + item.total_cents, 0);
  app.innerHTML = `
    <section class="page">
      <section class="panel"><div class="eyebrow">Cliente</div><h2>${profile.user.name}</h2><p class="lead">${profile.user.email} | ${profile.user.phone}</p></section>
      <section class="stats-grid">
        <article class="stat"><div class="meta">Puntos</div><h3>${profile.user.points_balance}</h3></article>
        <article class="stat"><div class="meta">Pedidos</div><h3>${profile.orders.length}</h3></article>
        <article class="stat"><div class="meta">Reservas</div><h3>${profile.reservations.length}</h3></article>
        <article class="stat"><div class="meta">Gastado</div><h3>${money(totalSpent)}</h3></article>
      </section>
      <div class="grid-2">
        <section class="panel">
          <h3>Canjear puntos</h3>
          ${profile.rewards
            .map(
              (reward) => `<div class="reward-row"><div><strong>${reward.name}</strong><div class="meta">${reward.description}</div><div class="meta">${reward.points_cost} puntos</div></div><button class="primary-button" data-redeem="${reward.id}">Canjear</button></div>`
            )
            .join("")}
        </section>
        <section class="panel">
          <h3>Pedidos recientes</h3>
          ${profile.orders.length
            ? profile.orders
                .map(
                  (order) => `<div class="history-row"><div><strong>${order.order_number}</strong><div class="meta">${new Date(order.created_at).toLocaleString("es-CO")}</div></div><div class="stack"><span class="status ${order.status === "Pendiente" ? "warn" : "ok"}">${order.status}</span><strong>${money(order.total_cents)}</strong></div></div>`
                )
                .join("")
            : `<div class="empty-state center"><p class="muted">Aun no hay pedidos.</p></div>`}
        </section>
      </div>
      <section class="panel">
        <h3>Reservas recientes</h3>
        ${profile.reservations.length
          ? profile.reservations
              .map(
                (reservation) => `<div class="reservation-row"><div><strong>${reservation.reservation_number}</strong><div class="meta">${reservation.reservation_date} ${reservation.reservation_time}</div></div><div class="stack"><span>${reservation.guest_count} personas</span><span class="status ok">${reservation.status}</span></div></div>`
              )
              .join("")
          : `<div class="empty-state center"><p class="muted">Aun no hay reservas.</p></div>`}
      </section>
    </section>
  `;

  document.querySelectorAll("[data-redeem]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api("/api/rewards/redeem", {
          method: "POST",
          body: JSON.stringify({ rewardId: button.dataset.redeem })
        });
        toast("Recompensa canjeada", "Quedo disponible para tu proximo pedido.");
        await bootstrap();
        setRoute("profile");
      } catch (error) {
        toast("No fue posible canjear", error.message);
      }
    });
  });
}

function notFoundView() {
  return `<section class="page"><article class="empty-state center"><h2>Ruta no encontrada</h2><a class="primary-button" href="#/home">Volver al inicio</a></article></section>`;
}

async function handleLogout() {
  await api("/api/auth/logout", { method: "POST" });
  state.authUser = null;
  state.availableRedemptions = [];
  toast("Sesion cerrada", "Hasta la proxima.");
  setRoute("home");
  render();
}

bootstrap();
