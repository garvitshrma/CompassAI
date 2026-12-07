import React from "react";
import { createRoot } from "react-dom/client";
import Account from "./Account";
import Dashboard from "./Dashboard";
import Landing from "./Landing";
import "./styles.css";

const route = window.location.pathname.replace(/\/$/, "");
const Page = route === "/account" ? Account : route === "/dashboard" ? Dashboard : Landing;
if (route === "/dashboard") document.title = "Compass Studio · Compass AI";
if (route === "/account") document.title = "Your account · Compass AI";

createRoot(document.getElementById("root")).render(<Page />);
