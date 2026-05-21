import mongoose from "mongoose";

export async function connectDB() {
  const mongoUri = process.env.MONGO_URI;

  // Fail fast when environment configuration is incomplete.
  if (!mongoUri) {
    throw new Error("MONGO_URI is missing");
  }

  // Mongoose maintains the connection pool internally after this resolves.
  mongoose.set("strictQuery", true);
  await mongoose.connect(mongoUri);
  console.log("MongoDB connected");
}
