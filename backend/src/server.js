import dotenv from "dotenv";
import http from "http";
import { app } from "./app.js";
import { connectDB } from "./config/db.js";
import { initializeSocket } from "./socket.js";

// Secondary entry point kept for tools that run from inside the src directory.
dotenv.config();

const PORT = process.env.PORT || 5000;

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
