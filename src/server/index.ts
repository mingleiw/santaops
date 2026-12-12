import path from "node:path";
import { createApp } from "./app.js";

async function main(): Promise<void> {
  const { app } = createApp();
  if (process.env.NODE_ENV !== "production") {
    const { createServer } = await import("vite");
    const vite = await createServer({
      configFile: path.resolve(process.cwd(), "vite.config.ts"),
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`SantaOps listening on http://localhost:${port}`);
  });
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("index.ts") || entry.endsWith("index.js")) {
  void main();
}
