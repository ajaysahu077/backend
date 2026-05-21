import dotenv from "dotenv";
import http from "http";
import { app } from "./src/app.js";
import { connectDB } from "./src/config/db.js";
import { initializeSocket } from "./src/socket.js";

// Load environment variables before the database or server starts.
dotenv.config();

const PORT = process.env.PORT || 5000;

// Start the API only after MongoDB is connected so requests never hit
// controllers while the database connection is unavailable.
connectDB()
  .then(async () => {
    const server = http.createServer(app);
    await initializeSocket(server);

    server.listen(PORT, () => {
      console.log(`RentroMitra API running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Database connection failed:", error.message);
    process.exit(1);
  });
