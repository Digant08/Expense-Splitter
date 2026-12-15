import "dotenv/config";
import app from "./app.js";

const PORT = Number(process.env.PORT);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("Invalid PORT configuration. Please check your .env file.");
}

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
