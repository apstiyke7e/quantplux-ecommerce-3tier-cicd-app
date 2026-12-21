import { app } from "./app.js";
import { initializeDatabase, pool } from "./db.js";

const port = Number(process.env.API_PORT) || 3000;

initializeDatabase()
  .then(() => {
    app.listen(port, "0.0.0.0", () => console.log(`Quantplux API listening on port ${port}`));
  })
  .catch(async (error) => {
    console.error("Could not initialize the database:", error);
    await pool.end();
    process.exit(1);
  });
