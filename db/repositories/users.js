const { query } = require("../index");

async function findUserById(id) {
  const rows = await query(
    `
      SELECT
        id,
        name,
        email,
        password_hash AS passwordHash,
        created_at AS createdAt
      FROM users
      WHERE id = ?
      LIMIT 1
    `,
    [id]
  );

  return rows[0] || null;
}

async function findUserByEmail(email) {
  const rows = await query(
    `
      SELECT
        id,
        name,
        email,
        password_hash AS passwordHash,
        created_at AS createdAt
      FROM users
      WHERE email = ?
      LIMIT 1
    `,
    [email]
  );

  return rows[0] || null;
}

async function createUser(user) {
  await query(
    `
      INSERT INTO users (
        id,
        name,
        email,
        password_hash
      ) VALUES (?, ?, ?, ?)
    `,
    [user.id, user.name, user.email, user.passwordHash]
  );
}

module.exports = {
  findUserById,
  findUserByEmail,
  createUser
};
