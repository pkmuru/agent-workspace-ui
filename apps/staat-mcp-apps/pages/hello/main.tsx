import { mountMcpApp } from "@/mountMcpApp";
import { HelloApp } from "./HelloApp";

mountMcpApp({
  name: "staat-hello",
  version: "0.1.0",
  Page: HelloApp,
  loadMock: () => import("./helloMock").then((m) => m.helloMock),
});
