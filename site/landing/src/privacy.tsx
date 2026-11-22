import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import PrivacyPage from "./PrivacyPage.tsx"
import { boot } from "@site-boot"

boot()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PrivacyPage />
  </StrictMode>
)
