import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApp } from "../src/server/app.ts";
import type { World } from "../src/server/world.ts";

export async function listen(): Promise<{ server: Server; base: string; world: World; close: () => Promise<void> }> {
  const { app, world } = createApp({ enableClient: false });
  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  const address = server.address() as AddressInfo;
  return {
    server,
    world,
    base: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
