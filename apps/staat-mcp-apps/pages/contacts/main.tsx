import { mountMcpApp } from "@/mountMcpApp";
import { ContactsApp } from "./ContactsApp";

mountMcpApp({
  name: "staat-contacts",
  version: "0.1.0",
  Page: ContactsApp,
  loadMock: () => import("./contactsMock").then((m) => m.contactsMock),
});
