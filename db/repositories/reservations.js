const { query } = require("../index");

async function listReservationsByUserId(userId) {
  return query(
    `
      SELECT
        id,
        user_id AS userId,
        reservation_date AS reservationDate,
        TIME_FORMAT(reservation_time, '%H:%i') AS reservationTime,
        guests,
        occasion,
        notes,
        created_at AS createdAt
      FROM reservations
      WHERE user_id = ?
      ORDER BY reservation_date ASC, reservation_time ASC
    `,
    [userId]
  );
}

async function createReservation(reservation) {
  await query(
    `
      INSERT INTO reservations (
        id,
        user_id,
        reservation_date,
        reservation_time,
        guests,
        occasion,
        notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [
      reservation.id,
      reservation.userId,
      reservation.reservationDate,
      reservation.reservationTime,
      reservation.guests,
      reservation.occasion,
      reservation.notes || null
    ]
  );
}

module.exports = {
  listReservationsByUserId,
  createReservation
};
