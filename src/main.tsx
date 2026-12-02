import React from "react";
import { createRoot } from "react-dom/client";
import { InteractiveHoverLinks } from "../components/ui/interactive-hover-links";
import "./tailwind.css";

const subjectPoint = document.getElementById("interactiveSubjectsRoot");
if (subjectPoint) createRoot(subjectPoint).render(<InteractiveHoverLinks />);
