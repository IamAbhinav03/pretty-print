import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";

import { queryClient } from "@client/lib/data";
import { router } from "@client/router";

import { Notes } from "./components/toast";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <Notes>
          <RouterProvider router={router} />
        </Notes>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
