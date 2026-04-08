const http = require("http");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const querystring = require("querystring");
const { getConfig } = require("./config/env");
const { query, closePool } = require("./db");
const userRepository = require("./db/repositories/users");
const reservationRepository = require("./db/repositories/reservations");

const config = getConfig();
const PUBLIC_DIR = path.join(__dirname, "public");

const sessions = new Map();
const metrics = {
  requestsTotal: 0,
  signupsTotal: 0,
  signinsTotal: 0,
  reservationsTotal: 0
};

const menuSections = [
  {
    title: "Starters",
    description: "Small plates built to open the table with bright flavors and warm spice.",
    items: [
      { name: "Fire-Roasted Pepper Soup", price: "$12", detail: "Smoked peppers, basil oil, garlic croutons." },
      { name: "Crisp Calamari", price: "$15", detail: "Lime aioli, pickled shallots, charred lemon." },
      { name: "Garden Burrata", price: "$14", detail: "Heirloom tomatoes, herb salt, grilled sourdough." }
    ]
  },
  {
    title: "Mains",
    description: "Signature dishes from the grill, oven, and chef's tasting station.",
    items: [
      { name: "Charcoal Sea Bass", price: "$28", detail: "Plantain puree, citrus greens, brown butter." },
      { name: "Braised Short Rib", price: "$32", detail: "Root vegetable mash, red wine glaze, crispy shallots." },
      { name: "Truffle Mushroom Pasta", price: "$24", detail: "Fresh tagliatelle, parmesan cream, black truffle." }
    ]
  },
  {
    title: "Desserts",
    description: "A polished finish for date nights, family dinners, and chef's table moments.",
    items: [
      { name: "Citrus Tart", price: "$11", detail: "Vanilla cream, orange zest, toasted almond crumb." },
      { name: "Dark Chocolate Dome", price: "$13", detail: "Molten center, cocoa nib crunch, berry gel." },
      { name: "Seasonal Sorbet Trio", price: "$9", detail: "Three rotating fruit sorbets with mint sugar." }
    ]
  }
];

const server = http.createServer(async (req, res) => {
  metrics.requestsTotal += 1;

  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "GET" && url.pathname === "/health") {
      return handleHealth(res);
    }

    if (req.method === "GET" && url.pathname === "/metrics") {
      return handleMetrics(res);
    }

    if (req.method === "GET" && url.pathname.startsWith("/public/")) {
      return serveStatic(url.pathname, res);
    }

    const cookies = parseCookies(req.headers.cookie || "");
    const session = cookies[config.sessionCookieName] ? sessions.get(cookies[config.sessionCookieName]) : null;
    const currentUser = session ? await userRepository.findUserById(session.userId) : null;

    if (req.method === "GET" && url.pathname === "/") {
      return sendHtml(
        res,
        pageTemplate({
          title: config.appName,
          user: currentUser,
          content: homePage(currentUser)
        })
      );
    }

    if (req.method === "GET" && url.pathname === "/menu") {
      return sendHtml(
        res,
        pageTemplate({
          title: "Menu",
          user: currentUser,
          content: menuPage(currentUser)
        })
      );
    }

    if (req.method === "GET" && url.pathname === "/reservations") {
      if (!currentUser) {
        return redirect(res, "/signin?error=Please+sign+in+to+reserve+a+table");
      }

      const reservations = await reservationRepository.listReservationsByUserId(currentUser.id);

      return sendHtml(
        res,
        pageTemplate({
          title: "Reservations",
          user: currentUser,
          content: reservationsPage({
            user: currentUser,
            reservations,
            success: url.searchParams.get("success"),
            error: url.searchParams.get("error")
          })
        })
      );
    }

    if (req.method === "POST" && url.pathname === "/reservations") {
      if (!currentUser) {
        return redirect(res, "/signin?error=Please+sign+in+to+reserve+a+table");
      }

      const body = await readBody(req);
      return handleReservation(body, currentUser, res);
    }

    if (req.method === "GET" && url.pathname === "/signup") {
      return sendHtml(
        res,
        pageTemplate({
          title: "Sign Up",
          user: currentUser,
          content: authPage({
            mode: "signup",
            heading: "Create your dining account",
            subheading: "Join Savory Table to book a table, save favorites, and enjoy chef specials.",
            action: "/signup",
            buttonLabel: "Create account",
            alternateText: "Already have an account?",
            alternateLink: "/signin",
            alternateLabel: "Sign in",
            error: url.searchParams.get("error")
          })
        })
      );
    }

    if (req.method === "POST" && url.pathname === "/signup") {
      const body = await readBody(req);
      return handleSignup(body, res);
    }

    if (req.method === "GET" && url.pathname === "/signin") {
      return sendHtml(
        res,
        pageTemplate({
          title: "Sign In",
          user: currentUser,
          content: authPage({
            mode: "signin",
            heading: "Welcome back",
            subheading: "Sign in to manage reservations and see what is fresh from the kitchen tonight.",
            action: "/signin",
            buttonLabel: "Sign in",
            alternateText: "Need an account?",
            alternateLink: "/signup",
            alternateLabel: "Create one",
            error: url.searchParams.get("error")
          })
        })
      );
    }

    if (req.method === "POST" && url.pathname === "/signin") {
      const body = await readBody(req);
      return handleSignin(body, res);
    }

    if (req.method === "GET" && url.pathname === "/dashboard") {
      if (!currentUser) {
        return redirect(res, "/signin?error=Please+sign+in+to+continue");
      }

      const reservations = await reservationRepository.listReservationsByUserId(currentUser.id);

      return sendHtml(
        res,
        pageTemplate({
          title: "Dashboard",
          user: currentUser,
          content: dashboardPage(currentUser, reservations)
        })
      );
    }

    if (req.method === "POST" && url.pathname === "/signout") {
      if (cookies[config.sessionCookieName]) {
        sessions.delete(cookies[config.sessionCookieName]);
      }

      res.setHeader(
        "Set-Cookie",
        `${config.sessionCookieName}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`
      );
      return redirect(res, "/signin");
    }

    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    res.end(pageTemplate({ title: "Not Found", user: currentUser, content: notFoundPage() }));
  } catch (error) {
    console.error("Unhandled request error:", error);
    res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      pageTemplate({
        title: "Server Error",
        content: `<section class="panel"><h1>Something went wrong</h1><p>${escapeHtml(
          error.message
        )}</p></section>`
      })
    );
  }
});

server.listen(config.port, () => {
  console.log(`${config.appName} is running at http://localhost:${config.port}`);
});

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

async function shutdown() {
  await closePool();
  process.exit(0);
}

function serveStatic(requestPath, res) {
  const filePath = path.join(__dirname, requestPath);
  const extension = path.extname(filePath);
  const contentTypes = {
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml"
  };

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    res.writeHead(200, { "Content-Type": contentTypes[extension] || "application/octet-stream" });
    res.end(data);
  });
}

async function handleHealth(res) {
  try {
    await query("SELECT 1 AS ok");
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ status: "ok", database: "connected" }));
  } catch (error) {
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ status: "degraded", database: "disconnected", error: error.message }));
  }
}

function handleMetrics(res) {
  const body = [
    "# HELP app_requests_total Total HTTP requests processed",
    "# TYPE app_requests_total counter",
    `app_requests_total ${metrics.requestsTotal}`,
    "# HELP app_signups_total Total signups created",
    "# TYPE app_signups_total counter",
    `app_signups_total ${metrics.signupsTotal}`,
    "# HELP app_signins_total Total successful signins",
    "# TYPE app_signins_total counter",
    `app_signins_total ${metrics.signinsTotal}`,
    "# HELP app_reservations_total Total reservations created",
    "# TYPE app_reservations_total counter",
    `app_reservations_total ${metrics.reservationsTotal}`
  ].join("\n");

  res.writeHead(200, { "Content-Type": "text/plain; version=0.0.4; charset=utf-8" });
  res.end(`${body}\n`);
}

function parseCookies(cookieHeader) {
  return cookieHeader.split(";").reduce((cookies, part) => {
    const [key, ...rest] = part.trim().split("=");
    if (!key) {
      return cookies;
    }

    cookies[key] = decodeURIComponent(rest.join("="));
    return cookies;
  }, {});
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";

    req.on("data", (chunk) => {
      raw += chunk.toString();
      if (raw.length > 1e6) {
        req.socket.destroy();
        reject(new Error("Request body too large"));
      }
    });

    req.on("end", () => {
      resolve(querystring.parse(raw));
    });

    req.on("error", reject);
  });
}

async function handleSignup(body, res) {
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!name || !email || !password) {
    return redirect(res, "/signup?error=Please+fill+in+all+fields");
  }

  const existingUser = await userRepository.findUserByEmail(email);

  if (existingUser) {
    return redirect(res, "/signup?error=An+account+with+that+email+already+exists");
  }

  const user = {
    id: crypto.randomUUID(),
    name,
    email,
    passwordHash: hashPassword(password)
  };

  await userRepository.createUser(user);
  metrics.signupsTotal += 1;

  createSession(res, user.id);
  return redirect(res, "/dashboard");
}

async function handleSignin(body, res) {
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!email || !password) {
    return redirect(res, "/signin?error=Please+enter+your+email+and+password");
  }

  const user = await userRepository.findUserByEmail(email);

  if (!user || user.passwordHash !== hashPassword(password)) {
    return redirect(res, "/signin?error=Invalid+email+or+password");
  }

  metrics.signinsTotal += 1;
  createSession(res, user.id);
  return redirect(res, "/dashboard");
}

async function handleReservation(body, user, res) {
  const reservationDate = String(body.reservationDate || "").trim();
  const reservationTime = String(body.reservationTime || "").trim();
  const guests = Number.parseInt(String(body.guests || "").trim(), 10);
  const occasion = String(body.occasion || "Dinner").trim();
  const notes = String(body.notes || "").trim();

  if (!reservationDate || !reservationTime || !Number.isInteger(guests)) {
    return redirect(res, "/reservations?error=Please+fill+in+the+date,+time,+and+guest+count");
  }

  if (guests < 1 || guests > 12) {
    return redirect(res, "/reservations?error=Guest+count+must+be+between+1+and+12");
  }

  await reservationRepository.createReservation({
    id: crypto.randomUUID(),
    userId: user.id,
    reservationDate,
    reservationTime,
    guests,
    occasion: occasion || "Dinner",
    notes
  });

  metrics.reservationsTotal += 1;
  return redirect(res, "/reservations?success=Your+table+has+been+reserved");
}

function createSession(res, userId) {
  const sessionId = crypto.randomUUID();
  sessions.set(sessionId, { userId, createdAt: Date.now() });
  res.setHeader(
    "Set-Cookie",
    `${config.sessionCookieName}=${sessionId}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${config.sessionTtlSeconds}`
  );
}

function hashPassword(password) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function sendHtml(res, html) {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
}

function pageTemplate({ title, content, user = null }) {
  return `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${escapeHtml(title)} | ${escapeHtml(config.appName)}</title>
      <link rel="stylesheet" href="/public/styles.css" />
    </head>
    <body>
      <div class="backdrop"></div>
      <header class="site-header">
        <a class="brand" href="/">
          <span class="brand-mark">ST</span>
          <span>
            <strong>${escapeHtml(config.appName)}</strong>
            <small>Restaurant Lounge</small>
          </span>
        </a>
        <nav class="nav-links">
          <a href="/">Home</a>
          <a href="/menu">Menu</a>
          ${
            user
              ? `<a href="/reservations">Reservations</a><a href="/dashboard">Dashboard</a>`
              : `<a href="/signup">Sign up</a><a href="/signin">Sign in</a>`
          }
        </nav>
      </header>
      <main class="page-shell">
        ${content}
      </main>
    </body>
  </html>`;
}

function homePage(user) {
  return `
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">Seasonal dishes. Warm hospitality.</p>
        <h1>Book your next favorite meal at ${escapeHtml(config.appName)}.</h1>
        <p class="lead">
          Explore the menu, create an account, and reserve a table for dinner, celebrations, and chef special nights.
        </p>
        <div class="hero-actions">
          <a class="button primary" href="${user ? "/reservations" : "/signup"}">${user ? "Reserve a table" : "Create account"}</a>
          <a class="button secondary" href="/menu">Browse menu</a>
        </div>
      </div>
      <div class="hero-card">
        <h2>Tonight's highlights</h2>
        <ul class="feature-list">
          <li>Fire-roasted pepper soup</li>
          <li>Charcoal grilled sea bass</li>
          <li>Citrus tart with vanilla cream</li>
        </ul>
      </div>
    </section>
    <section class="showcase-grid">
      <article class="panel">
        <p class="eyebrow">Chef's menu</p>
        <h2>Curated dishes with fresh seasonal ingredients.</h2>
        <p>Our menu balances comfort and occasion dining, from quick starters to polished mains and plated desserts.</p>
        <a class="text-link" href="/menu">See the full menu</a>
      </article>
      <article class="panel">
        <p class="eyebrow">Reservations</p>
        <h2>Book dinner in a few seconds.</h2>
        <p>Signed-in guests can reserve tables, leave occasion notes, and review upcoming bookings in one place.</p>
        <a class="text-link" href="${user ? "/reservations" : "/signin"}">${user ? "Open reservations" : "Sign in to reserve"}</a>
      </article>
    </section>
  `;
}

function menuPage(user) {
  return `
    <section class="page-intro panel">
      <p class="eyebrow">${escapeHtml(config.appName)} Menu</p>
      <h1>From opening bites to plated desserts.</h1>
      <p class="muted">
        Built for a modern restaurant site, this menu page showcases categories, pricing, and dish descriptions with a polished editorial layout.
      </p>
      <div class="hero-actions">
        <a class="button primary" href="${user ? "/reservations" : "/signup"}">${user ? "Reserve your table" : "Create account to reserve"}</a>
        <a class="button secondary" href="${user ? "/dashboard" : "/signin"}">${user ? "Open dashboard" : "Sign in"}</a>
      </div>
    </section>
    <section class="menu-grid">
      ${menuSections
        .map(
          (section) => `
            <article class="panel menu-section">
              <p class="eyebrow">${escapeHtml(section.title)}</p>
              <h2>${escapeHtml(section.description)}</h2>
              <div class="menu-items">
                ${section.items
                  .map(
                    (item) => `
                      <div class="menu-item">
                        <div class="menu-item-head">
                          <h3>${escapeHtml(item.name)}</h3>
                          <span>${escapeHtml(item.price)}</span>
                        </div>
                        <p>${escapeHtml(item.detail)}</p>
                      </div>
                    `
                  )
                  .join("")}
              </div>
            </article>
          `
        )
        .join("")}
    </section>
  `;
}

function authPage({
  mode,
  heading,
  subheading,
  action,
  buttonLabel,
  alternateText,
  alternateLink,
  alternateLabel,
  error
}) {
  return `
    <section class="auth-layout">
      <div class="panel auth-panel">
        <p class="eyebrow">${mode === "signup" ? "New guest" : "Returning guest"}</p>
        <h1>${heading}</h1>
        <p class="muted">${subheading}</p>
        ${error ? `<div class="alert">${escapeHtml(error)}</div>` : ""}
        <form class="auth-form" method="POST" action="${action}">
          ${
            mode === "signup"
              ? `<label>
                  <span>Full name</span>
                  <input type="text" name="name" placeholder="Ada Johnson" required />
                </label>`
              : ""
          }
          <label>
            <span>Email address</span>
            <input type="email" name="email" placeholder="guest@example.com" required />
          </label>
          <label>
            <span>Password</span>
            <input type="password" name="password" placeholder="Enter your password" required />
          </label>
          <button class="button primary submit" type="submit">${buttonLabel}</button>
        </form>
        <p class="switch-link">${alternateText} <a href="${alternateLink}">${alternateLabel}</a></p>
      </div>
      <aside class="panel auth-side">
        <h2>Why guests love ${escapeHtml(config.appName)}</h2>
        <div class="benefit">
          <strong>Reservations made simple</strong>
          <p>Keep everything close at hand with a clean restaurant account area.</p>
        </div>
        <div class="benefit">
          <strong>Personal dining profile</strong>
          <p>Welcome repeat guests with a ready-made starting point for future features.</p>
        </div>
        <div class="benefit">
          <strong>Cloud-ready backend</strong>
          <p>Prepared for EKS, RDS MySQL, ALB ingress, GitHub Actions, and production monitoring.</p>
        </div>
      </aside>
    </section>
  `;
}

function dashboardPage(user, reservations) {
  const upcoming = reservations.slice(0, 3);

  return `
    <section class="dashboard-grid">
      <div class="panel">
        <p class="eyebrow">Guest dashboard</p>
        <h1>Hello, ${escapeHtml(user.name)}</h1>
        <p class="muted">You are signed in as ${escapeHtml(user.email)}.</p>
        <div class="stat-grid">
          <div class="stat-card">
            <strong>${reservations.length}</strong>
            <span>Reservations made</span>
          </div>
          <div class="stat-card">
            <strong>${menuSections.length}</strong>
            <span>Menu sections</span>
          </div>
        </div>
        <div class="hero-actions">
          <a class="button primary" href="/reservations">Reserve a table</a>
          <a class="button secondary" href="/menu">Browse menu</a>
        </div>
        <form method="POST" action="/signout">
          <button class="button secondary" type="submit">Sign out</button>
        </form>
      </div>
      <div class="panel">
        <h2>Upcoming reservations</h2>
        ${
          upcoming.length
            ? upcoming
                .map(
                  (reservation) => `
                    <div class="booking-card compact">
                      <strong>${escapeHtml(reservation.reservationDate)} at ${escapeHtml(reservation.reservationTime)}</strong>
                      <p>${reservation.guests} guest${reservation.guests === 1 ? "" : "s"} for ${escapeHtml(reservation.occasion)}</p>
                    </div>
                  `
                )
                .join("")
            : `<p class="muted">You have not reserved a table yet. Head to the reservations page to book one.</p>`
        }
      </div>
    </section>
  `;
}

function reservationsPage({ user, reservations, success, error }) {
  return `
    <section class="reservations-layout">
      <div class="panel">
        <p class="eyebrow">Reserve a table</p>
        <h1>Plan your next visit.</h1>
        <p class="muted">Your reservations are now designed for persistent storage in Amazon RDS for MySQL.</p>
        ${success ? `<div class="success">${escapeHtml(success)}</div>` : ""}
        ${error ? `<div class="alert">${escapeHtml(error)}</div>` : ""}
        <form class="auth-form reservation-form" method="POST" action="/reservations">
          <div class="split-fields">
            <label>
              <span>Date</span>
              <input type="date" name="reservationDate" required />
            </label>
            <label>
              <span>Time</span>
              <input type="time" name="reservationTime" required />
            </label>
          </div>
          <div class="split-fields">
            <label>
              <span>Guests</span>
              <input type="number" name="guests" min="1" max="12" placeholder="2" required />
            </label>
            <label>
              <span>Occasion</span>
              <select name="occasion">
                <option>Dinner</option>
                <option>Date Night</option>
                <option>Birthday</option>
                <option>Business Meal</option>
                <option>Chef's Table</option>
              </select>
            </label>
          </div>
          <label>
            <span>Special notes</span>
            <textarea name="notes" rows="4" placeholder="Window seat, allergy note, celebration detail, or anything helpful."></textarea>
          </label>
          <button class="button primary submit" type="submit">Confirm reservation</button>
        </form>
      </div>
      <aside class="panel">
        <p class="eyebrow">Guest details</p>
        <h2>${escapeHtml(user.name)}</h2>
        <p class="muted">${escapeHtml(user.email)}</p>
        <h2>Your reservations</h2>
        ${
          reservations.length
            ? reservations
                .map(
                  (reservation) => `
                    <div class="booking-card">
                      <strong>${escapeHtml(reservation.reservationDate)} at ${escapeHtml(reservation.reservationTime)}</strong>
                      <p>${reservation.guests} guest${reservation.guests === 1 ? "" : "s"} for ${escapeHtml(reservation.occasion)}</p>
                      ${reservation.notes ? `<small>${escapeHtml(reservation.notes)}</small>` : ""}
                    </div>
                  `
                )
                .join("")
            : `<p class="muted">No reservations yet. Your confirmed table requests will appear here.</p>`
        }
      </aside>
    </section>
  `;
}

function notFoundPage() {
  return `
    <section class="panel">
      <h1>Page not found</h1>
      <p>The page you requested does not exist.</p>
      <a class="button primary" href="/">Back home</a>
    </section>
  `;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
