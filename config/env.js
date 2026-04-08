require("dotenv").config();

const DEFAULT_PORT = 3000;

function getConfig() {
  return {
    nodeEnv: process.env.NODE_ENV || "development",
    port: Number.parseInt(process.env.PORT || `${DEFAULT_PORT}`, 10),
    appName: process.env.APP_NAME || "Savory Table",
    sessionCookieName: process.env.SESSION_COOKIE_NAME || "sid",
    sessionTtlSeconds: Number.parseInt(process.env.SESSION_TTL_SECONDS || "86400", 10),
    db: {
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number.parseInt(process.env.DB_PORT || "3306", 10),
      user: process.env.DB_USER || "restaurant_user",
      password: process.env.DB_PASSWORD || "restaurant_password",
      name: process.env.DB_NAME || "restaurant_app",
      connectionLimit: Number.parseInt(process.env.DB_CONNECTION_LIMIT || "10", 10)
    }
  };
}

module.exports = { getConfig };
