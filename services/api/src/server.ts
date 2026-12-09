import { createExpressApp } from "./app.js";

const PORT = Number(process.env.PORT || 4000);
const app = createExpressApp();

const server = app.listen(PORT, () => {
  console.log(JSON.stringify({ level: "info", msg: "PropertySphere Express API started", port: PORT }));
});

function shutdown(signal: string) {
  console.log(JSON.stringify({ level: "info", msg: "Graceful shutdown initiated", signal }));
  server.close(() => process.exit(0));
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
