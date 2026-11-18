import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { applySavedBrandColor } from "./lib/colorTheme";

applySavedBrandColor();

createRoot(document.getElementById("root")!).render(<App />);

console.log('Build Refresh');
