import React from "react";
import { createRoot } from "react-dom/client";
import "pure-swipe";
import App from "./App";
import registerServiceWorker from "./registerServiceWorker";
import { applySavedTheme } from "./style/themes";
import { BrowserRouter as Router } from "react-router-dom";

import "./index.scss";

applySavedTheme();

const root = createRoot(document.getElementById("root")!);
root.render(
  <Router basename={import.meta.env.BASE_URL}>
    <App />
  </Router>
);
registerServiceWorker();
